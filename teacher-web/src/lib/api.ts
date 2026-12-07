import { getSupabase } from './supabase';
import type {
  AssignmentStatus,
  AssignmentWithGame,
  Course,
  Game,
  GameCourseRow,
  GameMasterInvite,
  GameMemberWithPlayer,
  GameStatus,
  GameVisibility,
  PlayerGameMembership,
  SubmissionWithAssignment,
  TargetType,
} from '../types';

/**
 * Thin typed wrappers around the Supabase queries and RPCs used by the
 * Game Master Dashboard. Everything relies on RLS for owner scoping, so no
 * wrapper filters by owner here. `describeError` maps PostgREST/Postgres
 * failures into readable, user-facing messages.
 */

// ---------------------------------------------------------------------------
// Labels (single source of truth for visible enum wording)
// ---------------------------------------------------------------------------

export const GAME_STATUS_LABELS: Record<GameStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  paused: 'Paused',
  archived: 'Archived',
};

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  archived: 'Archived',
};

export const TARGET_LABELS: Record<TargetType, string> = {
  lesson: 'Lesson',
  module_exam: 'Module exam',
  course_exam: 'Course exam',
};

// ---------------------------------------------------------------------------
// Error mapping
// ---------------------------------------------------------------------------

/**
 * Maps Supabase/PostgREST errors into readable sentences. Unknown errors pass
 * their original message through so nothing is silently hidden.
 */

// ---------------------------------------------------------------------------
// Tiny session cache (stale-while-revalidate for the Home/Classes loads)
// ---------------------------------------------------------------------------

const apiCache = new Map<string, { data: unknown; at: number; inflight?: Promise<unknown> }>();
const API_CACHE_TTL = 45_000;

/**
 * Returns cached data within the TTL, joins an in-flight load, or runs the
 * loader once and stores the result. Mutations call `invalidateApiCache`.
 */
export function cached<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const hit = apiCache.get(key);
  const now = Date.now();
  if (hit && now - hit.at < API_CACHE_TTL && hit.data !== undefined) return Promise.resolve(hit.data as T);
  if (hit?.inflight) return hit.inflight as Promise<T>;
  const inflight = loader()
    .then((data) => { apiCache.set(key, { data, at: Date.now() }); return data; })
    .finally(() => { if (apiCache.has(key)) { const entry = apiCache.get(key)!; delete entry.inflight; } });
  apiCache.set(key, { data: hit?.data, at: hit?.at ?? 0, inflight });
  return inflight;
}

/** Clears the whole session cache, or only entries whose key starts with `prefix`. */
export function invalidateApiCache(prefix?: string): void {
  if (!prefix) { apiCache.clear(); return; }
  for (const k of Array.from(apiCache.keys())) if (k.startsWith(prefix)) apiCache.delete(k);
}

/** Readable sentences for the server-side RPC validation messages. */
const RPC_MESSAGES: Record<string, string> = {
  not_authenticated: 'Sign in to continue.',
  forbidden_role: 'Only instructor accounts can do this.',
  invalid_name: 'Game names must be between 1 and 80 characters.',
  invalid_status: 'That status is not allowed here.',
  invalid_visibility: 'Visibility must be public or private.',
  invalid_status_transition:
    'That status change is not allowed. Drafts can only be activated or archived; paused Games can be resumed or archived; archived Games can be restored to Active.',
  invalid_course: 'That course does not exist or is not available to attach.',
  invalid_capacity: 'Capacity must be between 1 and 1000.',
  not_owner: 'You do not own this Game.',
  code_generation_failed: 'Could not generate a unique code. Please try again.',
  invalid_email: 'That email address is not valid.',
};

export function describeError(err: unknown): string {
  if (!err) return 'Something went wrong. Please try again.';
  const candidate = err as { code?: string; message?: string; details?: string | null };
  const message = candidate.message ?? String(err);
  const details = candidate.details ?? '';
  const code = candidate.code ?? '';

  const rpcKey = Object.keys(RPC_MESSAGES).find((key) => message.trim() === key);
  if (rpcKey) return RPC_MESSAGES[rpcKey];

  if (code === '23505' || /duplicate key value/i.test(message)) {
    if (/games/i.test(`${message} ${details}`) && /name/i.test(`${message} ${details}`)) {
      return 'You already have a game with that name.';
    }
    return 'That value already exists.';
  }
  if (code === '23503') {
    return 'That record is linked to something that no longer exists.';
  }
  if (code === '42501') {
    return 'You do not have access to that record (Row Level Security).';
  }
  return message;
}

// ---------------------------------------------------------------------------
// Clipboard
// ---------------------------------------------------------------------------

/** Clipboard write with a textarea fallback for non-secure contexts. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path below.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Date helpers for datetime-local inputs
// ---------------------------------------------------------------------------

/** Local datetime-local value -> ISO string (null when empty/invalid). */
export function datetimeLocalToIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** ISO timestamp -> datetime-local input value in local time. */
export function isoToDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// ---------------------------------------------------------------------------
// Games
// ---------------------------------------------------------------------------

export type GameSummary = Pick<Game, 'id' | 'name' | 'status'>;

export async function listGames(): Promise<Game[]> {
  const { data, error } = await getSupabase()
    .from('games')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data as Game[]) ?? [];
}

export async function listGameSummaries(): Promise<GameSummary[]> {
  const { data, error } = await getSupabase()
    .from('games')
    .select('id, name, status')
    .order('name');
  if (error) throw error;
  return (data as GameSummary[]) ?? [];
}

export async function getGame(gameId: string): Promise<Game> {
  const { data, error } = await getSupabase()
    .from('games')
    .select('*')
    .eq('id', gameId)
    .single();
  if (error) throw error;
  return data as Game;
}

export type CreateGameInput = {
  name: string;
  description: string;
  status: 'draft' | 'active';
  courseIds: string[];
  maxPlayers: number | null;
  visibility: GameVisibility;
};

/** RPC create_game; the join code is generated server-side. */
export async function createGame(input: CreateGameInput): Promise<string> {
  const { data, error } = await getSupabase().rpc('create_game', {
    p_name: input.name,
    p_description: input.description,
    p_status: input.status,
    p_course_ids: input.courseIds,
    p_max_players: input.maxPlayers,
    p_visibility: input.visibility,
  });
  if (error) throw error;
  const newId = typeof data === 'string' ? data : null;
  if (!newId) {
    throw new Error('The Game was created but no id came back. Refresh the Games list.');
  }
  invalidateApiCache();
  return newId;
}

export type GamePatch = {
  name?: string;
  description?: string;
  status?: GameStatus;
  visibility?: GameVisibility;
  max_players?: number | null;
};

export async function updateGame(gameId: string, patch: GamePatch): Promise<void> {
  const { error } = await getSupabase()
    .from('games')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', gameId);
  if (error) throw error;
  invalidateApiCache();
}

// ---------------------------------------------------------------------------
// Join code lifecycle (RPCs only - join_code is never selected directly)
// ---------------------------------------------------------------------------

export async function getJoinCode(gameId: string): Promise<string | null> {
  const { data, error } = await getSupabase().rpc('get_game_join_code', {
    p_game_id: gameId,
  });
  if (error) throw error;
  return typeof data === 'string' && data.length > 0 ? data : null;
}

export async function regenerateJoinCode(gameId: string): Promise<string> {
  const { data, error } = await getSupabase().rpc('regenerate_game_join_code', {
    p_game_id: gameId,
  });
  if (error) throw error;
  if (typeof data !== 'string' || data.length === 0) {
    throw new Error('The join code could not be generated. Please try again.');
  }
  return data;
}

export async function revokeJoinCode(gameId: string): Promise<void> {
  const { error } = await getSupabase().rpc('revoke_game_join_code', {
    p_game_id: gameId,
  });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Analytics rollups + platform summary (migration 00005 / teacher-summary)
// ---------------------------------------------------------------------------

export type PlayerRollup = {
  player_id: string;
  display_name: string;
  lesson_runs: number;
  exam_runs: number;
  xp_from_runs: number;
  lessons_completed: number;
  avg_accuracy: number | null;
  last_activity: string | null;
};

/**
 * Lifetime per-player aggregates over synced attempts, restricted to Players
 * who are active members of a game owned by the caller (migration 00005).
 */
export async function gmPlayerRollups(playerIds: string[]): Promise<PlayerRollup[]> {
  if (playerIds.length === 0) return [];
  const { data, error } = await getSupabase().rpc('gm_player_rollups', {
    p_player_ids: playerIds,
  });
  if (error) throw error;
  const payload = (data ?? {}) as { error?: string | null; players?: PlayerRollup[] };
  if (payload.error) throw new Error(payload.error);
  return payload.players ?? [];
}

export type TeacherSummary = {
  generated_at: string;
  games: number;
  players: number;
  lesson_attempts: number;
  exam_attempts: number;
  per_course_accuracy: { course_id: string; runs: number; average_accuracy: number }[];
  per_course_exams: {
    course_id: string;
    kind: string;
    submitted: number;
    pass_rate: number;
    average_score: number;
  }[];
};

/**
 * Platform overview metrics computed server-side by the teacher-summary Edge
 * Function (bounded queries, includes exam pass rates the client cannot
 * cheaply compute).
 */
export async function fetchTeacherSummary(): Promise<TeacherSummary> {
  const { data: sessionData } = await getSupabase().auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Your session has expired. Please sign in again.');
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!supabaseUrl) throw new Error('The dashboard is not configured (VITE_SUPABASE_URL missing).');
  const response = await fetch(`${supabaseUrl}/functions/v1/teacher-summary`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error ?? 'The learning summary could not be loaded.');
  }
  return (await response.json()) as TeacherSummary;
}

// ---------------------------------------------------------------------------
// Game Master registration + Player upgrade (single-step, no email flow)
// ---------------------------------------------------------------------------

export type RegisterGameMasterResult = {
  status: string;
  email: string;
  role_promoted: boolean;
};

/**
 * Single-step Game Master registration through the register-game-master Edge
 * Function: the account is created confirmed (password chosen on the form)
 * and receives the trusted Game Master role server-side. The caller then
 * signs in with the same password.
 */
export async function registerGameMaster(
  displayName: string,
  email: string,
  password: string,
): Promise<RegisterGameMasterResult> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!supabaseUrl) throw new Error('The dashboard is not configured (VITE_SUPABASE_URL missing).');
  const response = await fetch(`${supabaseUrl}/functions/v1/register-game-master`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    },
    body: JSON.stringify({ display_name: displayName, email, password }),
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string } & Partial<RegisterGameMasterResult>;
  if (!response.ok) {
    const messages: Record<string, string> = {
      missing_fields: 'Please fill in every field.',
      invalid_email: 'That email address is not valid.',
      bad_display_name: 'Display names must be between 2 and 40 characters.',
      weak_password: 'Passwords need at least 8 characters with a letter and a number.',
      email_in_use: 'That email already has an account. Sign in instead - Player accounts can upgrade from the dashboard after signing in.',
      rate_limited: 'Too many attempts from this network. Please try again in an hour.',
      server_error: 'The account could not be created. Please try again.',
    };
    throw new Error(messages[payload.error ?? ''] ?? payload.error ?? 'Registration failed. Please try again.');
  }
  return {
    status: payload.status ?? 'account_created',
    email: payload.email ?? email,
    role_promoted: payload.role_promoted ?? false,
  };
}

export type UpgradeResult = { status: 'upgraded' | 'already_game_master'; display_name: string };

/**
 * Secure self-serve Player -> Game Master upgrade (migration 00005 RPC): the
 * same account keeps its email, progress and memberships; only the internal
 * role moves student -> teacher.
 */
export async function upgradeToGameMaster(): Promise<UpgradeResult> {
  const { data, error } = await getSupabase().rpc('upgrade_to_game_master');
  if (error) throw error;
  const payload = (data ?? {}) as { error?: string | null; status?: string; display_name?: string };
  if (payload.error) throw new Error(payload.error);
  return {
    status: payload.status === 'already_game_master' ? 'already_game_master' : 'upgraded',
    display_name: payload.display_name ?? '',
  };
}

// ---------------------------------------------------------------------------
// Game members (roster)
// ---------------------------------------------------------------------------

export async function listActiveMembers(gameId: string): Promise<GameMemberWithPlayer[]> {
  const { data, error } = await getSupabase()
    .from('game_members')
    .select('id, game_id, player_id, status, joined_at, left_at, player:profiles(display_name)')
    .eq('game_id', gameId)
    .eq('status', 'active')
    .order('joined_at', { ascending: true });
  if (error) throw error;
  return ((data ?? []) as unknown as GameMemberWithPlayer[]);
}

export async function countActiveMembers(gameId: string): Promise<number> {
  const { count, error } = await getSupabase()
    .from('game_members')
    .select('id', { count: 'exact', head: true })
    .eq('game_id', gameId)
    .eq('status', 'active');
  if (error) throw error;
  return count ?? 0;
}

/**
 * Removes a Player by keeping history: status becomes 'removed' and left_at
 * is stamped. The row is never deleted.
 */
export async function removeMember(memberRowId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('game_members')
    .update({ status: 'removed', left_at: new Date().toISOString() })
    .eq('id', memberRowId);
  if (error) throw error;
  invalidateApiCache();
}

const MEMBER_PAGE = 1000;

/**
 * Active player ids for one Game (paged; capped at 1000 ids, matching the
 * roster filter design on the Players page).
 */
export async function fetchActiveMemberIds(gameId: string, cap = MEMBER_PAGE): Promise<string[]> {
  const ids: string[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await getSupabase()
      .from('game_members')
      .select('player_id')
      .eq('game_id', gameId)
      .eq('status', 'active')
      .range(from, from + MEMBER_PAGE - 1);
    if (error) throw error;
    const rows = (data as { player_id: string }[]) ?? [];
    for (const row of rows) ids.push(row.player_id);
    if (rows.length < MEMBER_PAGE || ids.length >= cap) break;
    from += MEMBER_PAGE;
  }
  return ids.slice(0, cap);
}

/** Active membership rows across many owned games, grouped per game id. */
export async function fetchActiveMembersByGame(
  gameIds: string[],
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (gameIds.length === 0) return map;
  let from = 0;
  for (;;) {
    const { data, error } = await getSupabase()
      .from('game_members')
      .select('game_id, player_id')
      .in('game_id', gameIds)
      .eq('status', 'active')
      .range(from, from + MEMBER_PAGE - 1);
    if (error) throw error;
    const rows = (data as { game_id: string; player_id: string }[]) ?? [];
    for (const row of rows) {
      const list = map.get(row.game_id) ?? [];
      list.push(row.player_id);
      map.set(row.game_id, list);
    }
    if (rows.length < MEMBER_PAGE) break;
    from += MEMBER_PAGE;
  }
  return map;
}

/** Distinct active Player count across every Game this Game Master owns. */
export async function countDistinctActivePlayers(): Promise<number> {
  const games = await listGameSummaries();
  const map = await fetchActiveMembersByGame(games.map((game) => game.id));
  const seen = new Set<string>();
  for (const list of map.values()) {
    for (const playerId of list) seen.add(playerId);
  }
  return seen.size;
}

// ---------------------------------------------------------------------------
// Game courses
// ---------------------------------------------------------------------------

export async function listGameCourses(gameId: string): Promise<GameCourseRow[]> {
  const { data, error } = await getSupabase()
    .from('game_courses')
    .select('game_id, course_id, course:courses(id, title)')
    .eq('game_id', gameId)
    .order('added_at');
  if (error) throw error;
  return ((data ?? []) as unknown as GameCourseRow[]);
}

export async function listGameCoursesBulk(gameIds: string[]): Promise<GameCourseRow[]> {
  if (gameIds.length === 0) return [];
  const { data, error } = await getSupabase()
    .from('game_courses')
    .select('game_id, course_id, course:courses(id, title)')
    .in('game_id', gameIds);
  if (error) throw error;
  return ((data ?? []) as unknown as GameCourseRow[]);
}

export async function attachCourse(gameId: string, courseId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('game_courses')
    .insert({ game_id: gameId, course_id: courseId });
  if (error) throw error;
  invalidateApiCache();
}

export async function detachCourse(gameId: string, courseId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('game_courses')
    .delete()
    .eq('game_id', gameId)
    .eq('course_id', courseId);
  if (error) throw error;
  invalidateApiCache();
}

// ---------------------------------------------------------------------------
// Courses (read-only catalog)
// ---------------------------------------------------------------------------

export async function listCourses(): Promise<Course[]> {
  const { data, error } = await getSupabase()
    .from('courses')
    .select('*')
    .order('title');
  if (error) throw error;
  return (data as Course[]) ?? [];
}

export async function listCourseTitles(): Promise<{ id: string; title: string }[]> {
  const { data, error } = await getSupabase()
    .from('courses')
    .select('id, title')
    .order('title');
  if (error) throw error;
  return (data as { id: string; title: string }[]) ?? [];
}

// ---------------------------------------------------------------------------
// Assignments
// ---------------------------------------------------------------------------

export async function listAssignments(gameId?: string): Promise<AssignmentWithGame[]> {
  let query = getSupabase()
    .from('game_assignments')
    .select('*, game:games(id, name)')
    .order('created_at', { ascending: false });
  if (gameId) query = query.eq('game_id', gameId);
  const { data, error } = await query;
  if (error) throw error;
  return (data as AssignmentWithGame[]) ?? [];
}

export type AssignmentInput = {
  game_id: string;
  course_id: string;
  target_type: TargetType;
  target_id: string;
  title: string;
  instructions: string;
  start_at: string | null;
  due_at: string | null;
};

/** New assignments always start as drafts; publishing is a separate action. */
export async function createAssignment(input: AssignmentInput): Promise<void> {
  const { error } = await getSupabase()
    .from('game_assignments')
    .insert({ ...input, status: 'draft' as AssignmentStatus });
  if (error) throw error;
  invalidateApiCache();
}

/**
 * Draft-first insert that also returns the new row id, for callers that
 * publish immediately afterwards with an explicit second updateAssignment
 * call (the insert itself never writes a published status).
 */
export async function createDraftAssignment(input: AssignmentInput): Promise<string> {
  const { data, error } = await getSupabase()
    .from('game_assignments')
    .insert({ ...input, status: 'draft' as AssignmentStatus })
    .select('id')
    .single();
  if (error) throw error;
  invalidateApiCache();
  const newId = (data as { id: string } | null)?.id;
  if (!newId) {
    throw new Error('The assignment was created but no id came back. Refresh the list.');
  }
  return newId;
}

export type AssignmentPatch = {
  title?: string;
  instructions?: string;
  due_at?: string | null;
  start_at?: string | null;
  status?: AssignmentStatus;
};

export async function updateAssignment(
  assignmentId: string,
  patch: AssignmentPatch,
): Promise<void> {
  const { error } = await getSupabase()
    .from('game_assignments')
    .update(patch)
    .eq('id', assignmentId);
  if (error) throw error;
  invalidateApiCache();
}

// ---------------------------------------------------------------------------
// Assignment submissions (read-only; rows are written by DB triggers only)
// ---------------------------------------------------------------------------

/** Completed counts grouped by assignment id (paged at 1000, grouped here). */
export async function countCompletedByAssignment(
  assignmentIds: string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (assignmentIds.length === 0) return counts;
  let from = 0;
  for (;;) {
    const { data, error } = await getSupabase()
      .from('assignment_submissions')
      .select('assignment_id')
      .in('assignment_id', assignmentIds)
      .range(from, from + MEMBER_PAGE - 1);
    if (error) throw error;
    const rows = (data as { assignment_id: string }[]) ?? [];
    for (const row of rows) {
      counts.set(row.assignment_id, (counts.get(row.assignment_id) ?? 0) + 1);
    }
    if (rows.length < MEMBER_PAGE) break;
    from += MEMBER_PAGE;
  }
  return counts;
}

export async function listSubmissionsForPlayer(
  playerId: string,
): Promise<SubmissionWithAssignment[]> {
  const { data, error } = await getSupabase()
    .from('assignment_submissions')
    .select(
      'id, assignment_id, student_id, status, source_type, source_attempt_id, completed_at, assignment:game_assignments(title, course_id, target_type, due_at)',
    )
    .eq('student_id', playerId)
    .order('completed_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return ((data ?? []) as unknown as SubmissionWithAssignment[]);
}

// ---------------------------------------------------------------------------
// Player memberships for a Player profile page
// ---------------------------------------------------------------------------

export async function listPlayerGames(playerId: string): Promise<PlayerGameMembership[]> {
  const { data, error } = await getSupabase()
    .from('game_members')
    .select('id, game_id, player_id, status, joined_at, left_at, game:games(id, name, status)')
    .eq('player_id', playerId)
    .eq('status', 'active')
    .order('joined_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as PlayerGameMembership[]);
}

// ---------------------------------------------------------------------------
// Custom courses (Game Master created JSON learning content)
// ---------------------------------------------------------------------------

export type CustomCourseRow = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  language: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  lesson_count: number;
  content: unknown;
  created_at: string;
  updated_at: string;
};

/** game_custom_courses embed: `custom_course:custom_courses(...)` metadata. */
export type GameCustomCourseRow = {
  game_id: string;
  custom_course_id: string;
  added_at: string;
  custom_course?: {
    id: string;
    title: string;
    description: string;
    language: string;
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    lesson_count: number;
    updated_at: string;
  } | null;
};

/** Custom courses attached to one Game (metadata only, content excluded). */
export async function listGameCustomCourses(gameId: string): Promise<GameCustomCourseRow[]> {
  const { data, error } = await getSupabase()
    .from('game_custom_courses')
    .select(
      'game_id, custom_course_id, added_at, custom_course:custom_courses(id, title, description, language, difficulty, lesson_count, updated_at)',
    )
    .eq('game_id', gameId)
    .order('added_at');
  if (error) throw error;
  return ((data ?? []) as unknown as GameCustomCourseRow[]);
}

/** Every custom course this Game Master owns (metadata only). */
export async function listOwnCustomCourses(): Promise<
  Pick<CustomCourseRow, 'id' | 'title' | 'description' | 'lesson_count' | 'difficulty' | 'updated_at'>[]
> {
  const { data, error } = await getSupabase()
    .from('custom_courses')
    .select('id, title, description, lesson_count, difficulty, updated_at')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as Pick<CustomCourseRow, 'id' | 'title' | 'description' | 'lesson_count' | 'difficulty' | 'updated_at'>[]);
}

/** Full custom course row (including the validated JSON content). */
export async function getCustomCourse(id: string): Promise<CustomCourseRow> {
  const { data, error } = await getSupabase()
    .from('custom_courses')
    .select('*')
    .eq('id', id)
    .single();
  if (error) throw error;
  return data as CustomCourseRow;
}

export type SaveCustomCourseError = {
  code: string;
  errors?: string[];
  message?: string;
};

/**
 * Creates or updates a custom course through the save-custom-course Edge
 * Function (server-side validation is mandatory - clients never write
 * custom_courses rows directly). Returns the new course id on create.
 */
export async function saveCustomCourse(input: {
  action: 'create' | 'update';
  id?: string;
  gameId?: string | null;
  content: unknown;
}): Promise<{ id?: string }> {
  const { data: sessionData } = await getSupabase().auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error('not_authenticated');
  }
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

  const response = await fetch(`${supabaseUrl}/functions/v1/save-custom-course`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      action: input.action,
      ...(input.id ? { id: input.id } : {}),
      game_id: input.gameId ?? null,
      content: input.content,
    }),
  });

  let payload: { ok?: boolean; id?: string; error?: string; errors?: string[] } | null = null;
  try {
    payload = (await response.json()) as { ok?: boolean; id?: string; error?: string; errors?: string[] };
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.ok) {
    const err = new Error(payload?.error ?? 'server_error') as Error & SaveCustomCourseError;
    err.code = payload?.error ?? 'server_error';
    err.errors = payload?.errors;
    throw err;
  }
  return { id: payload.id };
}

/**
 * Deletes a custom course through the Edge Function. The server refuses with
 * `course_has_player_progress` while Players still have attempt history in
 * the course - detach it from Games instead.
 */
export async function deleteCustomCourse(id: string): Promise<void> {
  const { data: sessionData } = await getSupabase().auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error('not_authenticated');
  }
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

  const response = await fetch(`${supabaseUrl}/functions/v1/save-custom-course`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ action: 'delete', id }),
  });

  let payload: { ok?: boolean; error?: string } | null = null;
  try {
    payload = (await response.json()) as { ok?: boolean; error?: string };
  } catch {
    payload = null;
  }
  if (!response.ok || !payload?.ok) {
    const err = new Error(payload?.error ?? 'server_error') as Error & SaveCustomCourseError;
    err.code = payload?.error ?? 'server_error';
    throw err;
  }
}

/** Attaches an existing custom course to a Game (association row via RLS). */
export async function attachCustomCourse(gameId: string, customCourseId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('game_custom_courses')
    .insert({ game_id: gameId, custom_course_id: customCourseId });
  if (error) throw error;
  invalidateApiCache();
}

/** Removes a custom course from a Game. The content itself is kept. */
export async function detachCustomCourse(gameId: string, customCourseId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('game_custom_courses')
    .delete()
    .eq('game_id', gameId)
    .eq('custom_course_id', customCourseId);
  if (error) throw error;
  invalidateApiCache();
}

// ---------------------------------------------------------------------------
// Game Master invites
// ---------------------------------------------------------------------------

export async function listInvites(): Promise<GameMasterInvite[]> {
  const { data, error } = await getSupabase()
    .from('game_master_invites')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as GameMasterInvite[]);
}

export type InviteTtl = 24 | 72 | 168;

/** RPC create_game_master_invite; returns the new code. */
export async function createInvite(
  email: string | null,
  ttlHours: InviteTtl,
): Promise<string> {
  const { data, error } = await getSupabase().rpc('create_game_master_invite', {
    p_email: email,
    p_ttl_hours: ttlHours,
  });
  if (error) throw error;
  if (typeof data !== 'string' || data.length === 0) {
    throw new Error('The invite code could not be created. Please try again.');
  }
  return data;
}


