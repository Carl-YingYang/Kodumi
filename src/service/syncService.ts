/**
 * Offline-first cloud sync for the Kodumi Player app.
 *
 * Design (matches supabase/migrations/00002):
 * - Local SQLite stays the immediate source of truth and keeps working fully
 *   offline. Sync failures NEVER block lessons or exams.
 * - Submitted attempts enqueue one durable outbox event each, carrying one
 *   stable client_event_id stored in the local row. The same event id is
 *   reused on every retry, so the cloud can deduplicate on
 *   (student_id, client_event_id) and retries can never duplicate attempts.
 * - Bounded batches, short timeouts, and exponential backoff via the attempts
 *   counter; errored events surface in the UI for a manual retry.
 * - Trigger points: sign-in, app foreground, after each submitted attempt,
 *   and a manual "Sync now" / "Retry" from the Game Master tab or Settings.
 */

import { AppState as RNAppState, type AppStateStatus } from 'react-native';

import {
  clearSyncedSyncEvents,
  getLastSyncAt,
  getExamAttemptById,
  getLessonAttemptById,
  markSyncEventsFailed,
  markSyncEventsSynced,
  pendingSyncCount,
  pendingSyncEvents,
  setLastSyncAt,
  setSyncHook,
} from '@/database/repository';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

const BATCH_SIZE = 50;
const SYNC_TIMEOUT_MS = 15000;

export interface SyncStatus {
  configured: boolean;
  pending: number;
  lastSyncAt: string | null;
}

let flushing = false;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let appStateSubscription: { remove(): void } | null = null;
let lastForegroundSync = 0;

/** Reads the latest local attempt row and builds the cloud payload. */
async function buildLessonPayload(attemptId: number) {
  const row = await getLessonAttemptById(attemptId);
  if (!row || !row.client_event_id || row.submitted !== 1) return null;
  let mistakes: unknown = [];
  try {
    mistakes = JSON.parse(row.mistakes_json);
  } catch {
    mistakes = [];
  }
  return {
    client_event_id: row.client_event_id,
    course_id: row.course_id,
    lesson_id: row.lesson_id,
    started_at: row.started_at,
    finished_at: row.finished_at,
    duration_sec: Math.round(row.duration_sec),
    submitted: true,
    first_correct: row.first_correct,
    total: row.total,
    accuracy: Math.max(0, Math.min(1, row.accuracy)),
    xp_earned: row.xp_earned,
    mistakes,
    corrected: row.corrected,
  };
}

async function buildExamPayload(attemptId: number) {
  const row = await getExamAttemptById(attemptId);
  if (!row || !row.client_event_id || row.submitted !== 1) return null;
  let answers: unknown = {};
  let questionIds: unknown = [];
  try {
    answers = JSON.parse(row.answers);
  } catch {
    answers = {};
  }
  try {
    questionIds = JSON.parse(row.question_ids);
  } catch {
    questionIds = [];
  }
  return {
    client_event_id: row.client_event_id,
    course_id: row.course_id,
    exam_id: row.exam_id,
    // The cloud exam_attempts.kind check accepts ('module','course','jump_ahead');
    // local diagnostics map onto the cloud 'jump_ahead' kind (they never complete
    // assignments server-side, matching local behavior).
    kind: row.kind === 'diagnostic' ? 'jump_ahead' : row.kind,
    seed: row.seed,
    question_ids: questionIds,
    started_at: row.started_at,
    finished_at: row.finished_at,
    duration_sec: Math.round(row.duration_sec),
    answers,
    score: Math.max(0, Math.min(100, row.score)),
    passed: row.passed === 1,
    submitted: true,
  };
}

export interface FlushResult {
  ran: boolean;
  synced: number;
  failed: number;
  reason: string | null;
}

/**
 * Drains the outbox. Safe to call from anywhere at any time; concurrent
 * calls collapse into one running flush.
 */
export async function flushSyncQueue(): Promise<FlushResult> {
  if (flushing) return { ran: false, synced: 0, failed: 0, reason: 'already_running' };
  flushing = true;
  let synced = 0;
  let failed = 0;
  let reason: string | null = null;

  try {
    if (!isSupabaseConfigured()) {
      return { ran: false, synced: 0, failed: 0, reason: 'not_configured' };
    }
    const supabase = getSupabaseClient();
    if (!supabase) return { ran: false, synced: 0, failed: 0, reason: 'not_configured' };
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      return { ran: false, synced: 0, failed: 0, reason: 'not_signed_in' };
    }

    let guard = 0;
    for (;;) {
      guard += 1;
      if (guard > 20) break; // hard bound per flush cycle
      const events = await pendingSyncEvents(BATCH_SIZE);
      if (events.length === 0) break;

      const lessonPayloads: unknown[] = [];
      const examPayloads: unknown[] = [];
      const handledIds: number[] = [];
      const vanishedIds: number[] = [];

      for (const event of events) {
        let attemptId: number | null = null;
        try {
          attemptId = JSON.parse(event.payload)?.attemptId ?? null;
        } catch {
          attemptId = null;
        }
        if (attemptId === null) {
          vanishedIds.push(event.id);
          continue;
        }
        const payload =
          event.event_type === 'lesson_attempt'
            ? await buildLessonPayload(attemptId)
            : await buildExamPayload(attemptId);
        if (!payload) {
          // Row reset/never submitted: acknowledge and drop, nothing to send.
          vanishedIds.push(event.id);
          continue;
        }
        if (event.event_type === 'lesson_attempt') lessonPayloads.push(payload);
        else examPayloads.push(payload);
        handledIds.push(event.id);
      }

      if (vanishedIds.length > 0) {
        await markSyncEventsSynced(vanishedIds);
      }
      if (handledIds.length === 0) continue;

      // Bounded request: a hung network must never stall the queue for long.
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), SYNC_TIMEOUT_MS);
      let rpcError: string | null = null;
      try {
        const { error } = await supabase.rpc('sync_player_progress', {
          p_events: { lesson_attempts: lessonPayloads, exam_attempts: examPayloads },
        }).abortSignal(controller.signal);
        rpcError = error ? error.message : null;
      } catch (rpcThrow) {
        rpcError = rpcThrow instanceof Error ? rpcThrow.message : 'sync_request_failed';
      } finally {
        clearTimeout(timeout);
      }

      if (rpcError) {
        reason = rpcError;
        await markSyncEventsFailed(handledIds, rpcError);
        failed += handledIds.length;
        break; // backoff: leave remaining events for the next cycle
      }
      await markSyncEventsSynced(handledIds);
      synced += handledIds.length;
      await setLastSyncAt(new Date().toISOString());
      // Small batches acknowledged; continue draining immediately.
    }

    await clearSyncedSyncEvents();
  } catch {
    reason = reason ?? 'unexpected_error';
  } finally {
    flushing = false;
  }

  return { ran: true, synced, failed, reason };
}

/** Debounced trigger used by the repository sync hook (post-attempt). */
function requestSyncSoon(): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void flushSyncQueue();
  }, 2500);
}

async function syncOnForeground(status: AppStateStatus): Promise<void> {
  if (status !== 'active') return;
  const now = Date.now();
  if (now - lastForegroundSync < 60_000) return;
  lastForegroundSync = now;
  await flushSyncQueue();
}

/** Installs the sync service. Idempotent; call once from the app shell. */
export function startSyncService(): void {
  setSyncHook(requestSyncSoon);
  if (appStateSubscription) return;
  appStateSubscription = RNAppState.addEventListener('change', (status) => {
    void syncOnForeground(status);
  });
}

export async function getSyncStatus(): Promise<SyncStatus> {
  return {
    configured: isSupabaseConfigured(),
    pending: await pendingSyncCount(),
    lastSyncAt: await getLastSyncAt(),
  };
}
