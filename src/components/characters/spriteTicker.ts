import { AppState } from 'react-native';

/**
 * One shared global ticker for every animated pixel character.
 *
 * A single 20 Hz JS interval drives all subscribed sprites (frame rates are
 * 6-12 fps, so every sprite just checks whether its own frame duration has
 * elapsed). Only the subscribing sprite components advance — parents never
 * re-render for frame changes. The interval exists only while at least one
 * sprite is subscribed and the app is in the foreground (AppState-gated);
 * hidden/backgrounded sprites pause without accumulating drift.
 */

const TICK_MS = 1000 / 20; // 20 Hz scheduler

interface TickerEntry {
  fps: number;
  advance: () => void;
  active: boolean;
  lastAt: number;
}

let interval: ReturnType<typeof setInterval> | null = null;
let appStateSubscription: { remove(): void } | null = null;
let appActive = AppState.currentState === 'active';
const entries = new Map<number, TickerEntry>();
let nextId = 1;

function runTick() {
  if (!appActive) return;
  const now = Date.now();
  entries.forEach((entry) => {
    if (!entry.active) return;
    const frameDur = Math.max(1, Math.round(1000 / entry.fps));
    const elapsed = now - entry.lastAt;
    if (elapsed < frameDur) return;
    // Keep a stable phase instead of letting drift accumulate.
    entry.lastAt = now - (elapsed % frameDur);
    entry.advance();
  });
}

function ensureLoop() {
  if (interval) return;
  interval = setInterval(runTick, TICK_MS);
  if (!appStateSubscription) {
    appStateSubscription = AppState.addEventListener('change', (state) => {
      appActive = state === 'active';
    });
  }
}

function stopLoop() {
  if (interval) {
    clearInterval(interval);
    interval = null;
  }
  if (appStateSubscription) {
    appStateSubscription.remove();
    appStateSubscription = null;
  }
}

/** Subscribe a sprite; returns an unsubscribe function. */
export function subscribeSpriteTicker(fps: number, advance: () => void, active = true): () => void {
  const id = nextId++;
  entries.set(id, { fps, advance, active, lastAt: Date.now() });
  ensureLoop();
  return () => {
    entries.delete(id);
    if (entries.size === 0) stopLoop();
  };
}

export function setSpriteTickerEntryActive(id: number, active: boolean): void {
  const entry = entries.get(id);
  if (entry) entry.active = active;
}

/** Number of sprites currently subscribed (bench metrics). */
export function spriteTickerSubscriberCount(): number {
  return entries.size;
}

/** Whether the shared loop is currently running (bench metrics). */
export function isSpriteTickerRunning(): boolean {
  return interval !== null;
}
