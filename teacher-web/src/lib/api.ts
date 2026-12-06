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

/** Readable sentences for the server-side RPC validation messages. */
const RPC_MESSAGES: Record<string, string> = {
  not_authenticated: 'Sign in to continue.',
  forbidden_role: 'Only Game Masters can do this.',
  invalid_name: 'Game names must be between 1 and 80 characters.',
  invalid_status: 'That status is not allowed here.',
  invalid_course: 'Courses must exist and be available in the catalog.',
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
};

/** RPC create_game; the join code is generated server-side. */
export async function createGame(input: CreateGameInput): Promise<string> {
  const { data, error } = await getSupabase().rpc('create_game', {
    p_name: input.name,
    p_description: input.description,
    p_status: input.status,
    p_course_ids: input.courseIds,
    p_max_players: input.maxPlayers,
  });
  if (error) throw error;
  const newId = typeof data === 'string' ? data : null;
  if (!newId) {
    throw new Error('The Game was created but no id came back. Refresh the Games list.');
  }
  return newId;
}

export type GamePatch = {
  name?: string;
  description?: string;
  status?: GameStatus;
  max_players?: number | null;
};

export async function updateGame(gameId: string, patch: GamePatch): Promise<void> {
  const { error } = await getSupabase()
    .from('games')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', gameId);
  if (error) throw error;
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
}

export async function detachCourse(gameId: string, courseId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('game_courses')
    .delete()
    .eq('game_id', gameId)
    .eq('course_id', courseId);
  if (error) throw error;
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


