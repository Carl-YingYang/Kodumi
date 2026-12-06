// Kodumi backend - Edge Function: teacher-summary
//
// Aggregated, Game-Master-only analytics scoped to games they own: distinct
// Players, owned game count, lesson/exam attempt volume, per-course accuracy
// and exam pass rates for Players in owned games. The legacy function name
// stays for deployment compatibility; the product identity is Game Master.
//
// The caller must send a valid Supabase access token whose profile role is
// 'teacher'. Aggregates run with the server-only secret key, which lives
// exclusively in Edge Function secrets (never shipped to any client).
//
// Current Supabase Edge Functions inject key maps such as
// SUPABASE_SECRET_KEYS / SUPABASE_PUBLISHABLE_KEYS plus SUPABASE_URL.
// This function resolves the secret key from SUPABASE_SECRET_KEYS (default
// entry) with a legacy fallback, so no custom SERVICE_ROLE_KEY secret needs
// to be configured manually.
//
// Deploy:
//   supabase functions deploy teacher-summary
//
// Call:
//   GET /functions/v1/teacher-summary
//   Authorization: Bearer <Game Master access token>

import { createClient } from 'jsr:@supabase/supabase-js@2';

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

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
    status,
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'GET') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return json({ error: 'missing_bearer_token' }, 401);
  }

  const serverUrl = Deno.env.get('SUPABASE_URL');
  const secretKey = resolveSecretKey();
  if (!serverUrl || !secretKey) {
    return json({ error: 'function_not_configured' }, 500);
  }

  // Verify the caller's JWT with a publishable/anon client first.
  const publishableRaw = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
  let publishableKey: string | null = null;
  if (publishableRaw) {
    try {
      const map = JSON.parse(publishableRaw) as Record<string, string>;
      publishableKey = map.default ?? Object.values(map)[0] ?? null;
    } catch {
      publishableKey = null;
    }
  }
  const anonKey = publishableKey ?? Deno.env.get('SUPABASE_ANON_KEY');
  if (!anonKey) {
    return json({ error: 'function_not_configured' }, 500);
  }

  const authClient = createClient(serverUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await authClient.auth.getUser();
  if (userError || !userData?.user) {
    return json({ error: 'invalid_token' }, 401);
  }

  // Everything below runs with the server-only secret key (bypasses RLS but
  // is strictly scoped to games owned by this Game Master).
  const admin = createClient(serverUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .single();
  if (profileError || !profile) {
    return json({ error: 'profile_not_found' }, 403);
  }
  if (profile.role !== 'teacher') {
    return json({ error: 'forbidden_role' }, 403);
  }

  // Games owned by this Game Master.
  const { data: ownedGames, error: gamesError } = await admin
    .from('games')
    .select('id')
    .eq('owner_id', userData.user.id);
  if (gamesError) {
    return json({ error: 'query_failed' }, 500);
  }
  const ownedIds = (ownedGames ?? []).map((row) => row.id as string);

  if (ownedIds.length === 0) {
    return json({
      generated_at: new Date().toISOString(),
      games: 0,
      players: 0,
      lesson_attempts: 0,
      exam_attempts: 0,
      per_course_accuracy: [],
      per_course_exams: [],
    });
  }

  // Active memberships across owned games (deduplicated Players).
  const { data: memberRows, error: membersError } = await admin
    .from('game_members')
    .select('player_id')
    .in('game_id', ownedIds)
    .eq('status', 'active');
  if (membersError) {
    return json({ error: 'query_failed' }, 500);
  }
  const playerIds = Array.from(new Set((memberRows ?? []).map((row) => row.player_id as string)));

  if (playerIds.length === 0) {
    return json({
      generated_at: new Date().toISOString(),
      games: ownedIds.length,
      players: 0,
      lesson_attempts: 0,
      exam_attempts: 0,
      per_course_accuracy: [],
      per_course_exams: [],
    });
  }

  const [{ count: lessonAttemptCount }, { count: examAttemptCount }, { data: courseStats, error: courseStatsError }, { data: examStats, error: examStatsError }] =
    await Promise.all([
      admin.from('lesson_attempts').select('id', { count: 'exact', head: true }).in('student_id', playerIds),
      admin.from('exam_attempts').select('id', { count: 'exact', head: true }).in('student_id', playerIds),
      // Bounded aggregate feed: submitted lesson accuracy for owned-game players.
      admin
        .from('lesson_attempts')
        .select('course_id, accuracy')
        .eq('submitted', true)
        .in('student_id', playerIds)
        .order('created_at', { ascending: false })
        .limit(1000),
      admin
        .from('exam_attempts')
        .select('course_id, kind, score, passed')
        .eq('submitted', true)
        .in('student_id', playerIds)
        .order('created_at', { ascending: false })
        .limit(1000),
    ]);

  if (courseStatsError || examStatsError) {
    return json({ error: 'query_failed' }, 500);
  }

  const perCourse = new Map<string, { accuracy_sum: number; runs: number }>();
  for (const row of courseStats ?? []) {
    const entry = perCourse.get(row.course_id as string) ?? { accuracy_sum: 0, runs: 0 };
    entry.accuracy_sum += Number(row.accuracy ?? 0);
    entry.runs += 1;
    perCourse.set(row.course_id as string, entry);
  }

  const examPerCourse = new Map<string, { submitted: number; passed: number; score_sum: number }>();
  for (const row of examStats ?? []) {
    const key = `${row.course_id}:${row.kind}`;
    const entry = examPerCourse.get(key) ?? { submitted: 0, passed: 0, score_sum: 0 };
    entry.submitted += 1;
    entry.passed += row.passed ? 1 : 0;
    entry.score_sum += Number(row.score ?? 0);
    examPerCourse.set(key, entry);
  }

  return json({
    generated_at: new Date().toISOString(),
    games: ownedIds.length,
    players: playerIds.length,
    lesson_attempts: lessonAttemptCount ?? 0,
    exam_attempts: examAttemptCount ?? 0,
    per_course_accuracy: Array.from(perCourse.entries()).map(([course_id, v]) => ({
      course_id,
      runs: v.runs,
      average_accuracy: v.runs === 0 ? 0 : v.accuracy_sum / v.runs,
    })),
    per_course_exams: Array.from(examPerCourse.entries()).map(([key, v]) => {
      const [course_id, kind] = key.split(':');
      return {
        course_id,
        kind,
        submitted: v.submitted,
        pass_rate: v.submitted === 0 ? 0 : v.passed / v.submitted,
        average_score: v.submitted === 0 ? 0 : v.score_sum / v.submitted,
      };
    }),
  });
});
