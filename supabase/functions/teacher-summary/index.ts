// Kodumi backend - Edge Function: teacher-summary
// Aggregated, teacher-only analytics: student count, recent attempt volume,
// per-course accuracy and exam pass rates.
//
// The caller must send a valid Supabase access token of a user whose profile
// role is 'teacher'. Aggregated queries run with the service role key, which
// lives ONLY in Edge Function secrets - it is never shipped to any client.
//
// Setup:
//   supabase secrets set SERVICE_ROLE_KEY=<service_role key from the dashboard>
//   supabase functions deploy teacher-summary
//
// Call:
//   GET /functions/v1/teacher-summary
//   Authorization: Bearer <teacher access token>

import { createClient } from 'jsr:@supabase/supabase-js@2';

Deno.serve(async (req: Request) => {
  if (req.method !== 'GET') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return json({ error: 'missing_bearer_token' }, 401);
  }

  // Verify the caller with the anon client first (validates the JWT itself).
  const serverUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SERVICE_ROLE_KEY');
  if (!serverUrl || !anonKey || !serviceKey) {
    return json({ error: 'function_not_configured' }, 500);
  }

  const authClient = createClient(serverUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await authClient.auth.getUser();
  if (userError || !userData?.user) {
    return json({ error: 'invalid_token' }, 401);
  }

  // All reads below run with the service role (bypasses RLS server-side).
  const admin = createClient(serverUrl, serviceKey);

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('role, display_name')
    .eq('id', userData.user.id)
    .single();
  if (profileError || !profile) {
    return json({ error: 'profile_not_found' }, 403);
  }
  if (profile.role !== 'teacher') {
    return json({ error: 'forbidden_role' }, 403);
  }

  const { count: studentCount } = await admin
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'student');

  const { count: lessonAttemptCount } = await admin
    .from('lesson_attempts')
    .select('id', { count: 'exact', head: true });

  const { count: examAttemptCount } = await admin
    .from('exam_attempts')
    .select('id', { count: 'exact', head: true });

  const { data: courseStats, error: courseStatsError } = await admin
    .from('lesson_attempts')
    .select('course_id, accuracy')
    .eq('submitted', true);

  const { data: examStats, error: examStatsError } = await admin
    .from('exam_attempts')
    .select('course_id, kind, score, passed')
    .eq('submitted', true);

  if (courseStatsError || examStatsError) {
    return json({ error: 'query_failed' }, 500);
  }

  const perCourse = new Map<string, { accuracy_sum: number; runs: number }>();
  for (const row of courseStats ?? []) {
    const entry = perCourse.get(row.course_id) ?? { accuracy_sum: 0, runs: 0 };
    entry.accuracy_sum += Number(row.accuracy ?? 0);
    entry.runs += 1;
    perCourse.set(row.course_id, entry);
  }

  const examPerCourse = new Map<
    string,
    { submitted: number; passed: number; score_sum: number }
  >();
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
    students: studentCount ?? 0,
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

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
    status,
  });
}
