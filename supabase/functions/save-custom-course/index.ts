// Kodumi backend - Edge Function: save-custom-course
//
// Trusted persistence for Game Master custom JSON learning content. The web
// dashboard's custom course builder calls this endpoint; clients NEVER write
// custom_courses rows directly (RLS grants read-only access), so every piece
// of learning material is validated on the server before it is stored.
//
// verify_jwt = true (the caller must carry their own Supabase session JWT).
//
// Endpoints (POST with an action field):
//   { action: 'create', game_id?: string|null, content: <document> }
//     -> validates the document, inserts custom_courses (owner = caller),
//        and when game_id is present attaches it to that Game (the caller
//        must own the Game).
//   { action: 'update', id: string, content: <document> }
//     -> validates the document, updates the row (caller must own it).
//   { action: 'delete', id: string }
//     -> refused while any Game Assignment or Player lesson/exam attempt
//        references the course (course_has_assignments or
//        course_has_player_progress); otherwise deletes the row.
//
// Responses:
//   200 { ok: true, id?, updated_at? }
//   4xx/5xx { error: code, errors?: string[] }
//     codes: not_authenticated | forbidden_role | missing_fields |
//            invalid_json | validation_failed | game_not_found |
//            not_owner | course_has_assignments |
//            course_has_player_progress | server_error
//
// Deploy:
//   supabase functions deploy save-custom-course
// Config (supabase/config.toml): [functions.save-custom-course] verify_jwt = true

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { validateCustomCourseDocument } from './validator.ts';

function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', ...cors },
    status,
  });
}


function corsHeaders(req: Request): Record<string, string> {
  const configured = (Deno.env.get('GM_WEB_ORIGINS') ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  const origin = req.headers.get('Origin') ?? '';
  const allow = configured.length === 0 || configured.includes(origin) ? origin : '';

  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}


/** Resolves the server-only secret key from the current Supabase key maps. */
function resolveSecretKey(): string | null {
  const mapRaw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (mapRaw) {
    try {
      const map = JSON.parse(mapRaw) as Record<string, string>;
      const value = map.default ?? Object.values(map)[0];
      if (value) return value;
    } catch {
      // fall through to legacy variables
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SERVICE_ROLE_KEY') ?? null;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: cors, status: 204 });
  }
  if (req.method !== 'POST') {
    return json({ error: 'missing_fields' }, 405, cors);
  }

  const serverUrl = Deno.env.get('SUPABASE_URL');
  const secretKey = resolveSecretKey();
  if (!serverUrl || !secretKey) {
    return json({ error: 'server_error' }, 500, cors);
  }
  const admin = createClient(serverUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // ---- caller identity (from their own session JWT, re-fetched fresh) ----
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return json({ error: 'not_authenticated' }, 401, cors);
  }
  const { data: fetched, error: userError } = await admin.auth.getUser(token);
  if (userError || !fetched?.user) {
    return json({ error: 'not_authenticated' }, 401, cors);
  }
  const user = fetched.user;

  // ---- only verified Game Masters may manage custom content --------------
  if (!user.email_confirmed_at) {
    return json({ error: 'forbidden_role' }, 403, cors);
  }
  const { data: profile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if ((profile?.role as string | undefined) !== 'teacher') {
    return json({ error: 'forbidden_role' }, 403, cors);
  }

  // ---- request body -------------------------------------------------------
  let body: {
    action?: string;
    id?: string;
    game_id?: string | null;
    content?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'missing_fields' }, 400, cors);
  }

  const action = (body.action ?? '').trim();
  const customCourseId = (body.id ?? '').trim().toLowerCase();
  if ((action === 'update' || action === 'delete') && !UUID_PATTERN.test(customCourseId)) {
    return json({ error: 'missing_fields' }, 400, cors);
  }

  // ---- delete: safe explicit deletion policy ------------------------------
  if (action === 'delete') {
    const { data: existing } = await admin
      .from('custom_courses')
      .select('id, owner_id')
      .eq('id', customCourseId)
      .maybeSingle();
    if (!existing || existing.owner_id !== user.id) {
      return json({ error: 'not_owner' }, 403, cors);
    }
    // Prevent deletion while Game Assignments still reference this course.
    const { count: assignmentCount, error: assignmentError } = await admin
      .from('game_assignments')
      .select('course_id', { count: 'exact', head: true })
      .eq('course_id', customCourseId);
    if (assignmentError) {
      return json({ error: 'server_error' }, 500, cors);
    }
    if ((assignmentCount ?? 0) > 0) {
      return json({ error: 'course_has_assignments' }, 409, cors);
    }

    const { count: attemptCount, error: attemptError } = await admin
      .from('lesson_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('course_id', customCourseId);
    const { count: examCount, error: examError } = await admin
      .from('exam_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('course_id', customCourseId);
    if (attemptError || examError) {
      return json({ error: 'server_error' }, 500, cors);
    }
    if (((attemptCount ?? 0) > 0) || ((examCount ?? 0) > 0)) {
      // Safe and explicit: Players still have history in this course.
      // Detach it from Games instead of deleting learning content.
      return json({ error: 'course_has_player_progress' }, 409, cors);
    }
    const { error: deleteError } = await admin
      .from('custom_courses')
      .delete()
      .eq('id', customCourseId);
    if (deleteError) {
      return json({ error: 'server_error' }, 500, cors);
    }
    return json({ ok: true }, 200, cors);
  }

  // ---- create / update: validate the document server-side -----------------
  if (action !== 'create' && action !== 'update') {
    return json({ error: 'missing_fields' }, 400, cors);
  }
  if (body.content === undefined || body.content === null) {
    return json({ error: 'invalid_json' }, 400, cors);
  }

  const result = validateCustomCourseDocument(body.content);
  if (!result.ok || !result.doc || !result.derived) {
    return json({ error: 'validation_failed', errors: result.errors }, 422, cors);
  }

  if (action === 'create') {
    const gameId = (body.game_id ?? '').trim().toLowerCase();
    let attachGame = false;
    if (gameId) {
      if (!UUID_PATTERN.test(gameId)) {
        return json({ error: 'game_not_found' }, 404, cors);
      }
      const { data: game } = await admin
        .from('games')
        .select('id, owner_id')
        .eq('id', gameId)
        .maybeSingle();
      if (!game) {
        return json({ error: 'game_not_found' }, 404, cors);
      }
      if (game.owner_id !== user.id) {
        return json({ error: 'not_owner' }, 403, cors);
      }
      attachGame = true;
    }

    const { data: inserted, error: insertError } = await admin
      .from('custom_courses')
      .insert({
        owner_id: user.id,
        title: result.derived.title,
        description: result.derived.description,
        language: result.derived.language,
        difficulty: result.derived.difficulty,
        lesson_count: result.derived.lesson_count,
        content: result.doc,
      })
      .select('id')
      .single();
    if (insertError || !inserted) {
      return json({ error: 'server_error' }, 500, cors);
    }

    if (attachGame) {
      const { error: attachError } = await admin
        .from('game_custom_courses')
        .insert({ game_id: gameId, custom_course_id: inserted.id });
      if (attachError) {
        // The course exists; the Game Master can attach it from the Game page.
        return json({ ok: true, id: inserted.id, warning: 'attach_failed' }, 200, cors);
      }
    }

    return json({ ok: true, id: inserted.id }, 200, cors);
  }

  // ---- update ---------------------------------------------------------------
  const { data: existing } = await admin
    .from('custom_courses')
    .select('id, owner_id')
    .eq('id', customCourseId)
    .maybeSingle();
  if (!existing || existing.owner_id !== user.id) {
    return json({ error: 'not_owner' }, 403, cors);
  }
  const { data: updated, error: updateError } = await admin
    .from('custom_courses')
    .update({
      title: result.derived.title,
      description: result.derived.description,
      language: result.derived.language,
      difficulty: result.derived.difficulty,
      lesson_count: result.derived.lesson_count,
      content: result.doc,
      updated_at: new Date().toISOString(),
    })
    .eq('id', customCourseId)
    .select('updated_at')
    .single();
  if (updateError || !updated) {
    return json({ error: 'server_error' }, 500, cors);
  }
  return json({ ok: true, updated_at: updated.updated_at }, 200, cors);
});
