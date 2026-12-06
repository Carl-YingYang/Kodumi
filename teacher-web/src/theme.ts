/**
 * Kodumi Game Master Dashboard - web design tokens.
 *
 * Source of truth: the Student Mobile App (`src/constants/theme.ts`).
 * Every value below is copied 1:1 from the app's light and dark palettes so
 * the dashboard reads as the same product family: neo-brutalism + cute
 * fantasy pixel art. Nothing here is invented separately for the web.
 *
 * - styles.css consumes these values as CSS custom properties.
 * - src/state/ThemeMode.tsx switches palettes at runtime (light/dark/system),
 *   mirroring the app's ThemeProvider.
 */

export interface Palette {
  /** Screen background. */
  background: string;
  /** Card / elevated surface. */
  surface: string;
  primary: string;
  primaryPressed: string;
  /** Soft blue accent (chips, progress track, secondary buttons). */
  secondaryBlue: string;
  /** Ink color: main text and outlines in light mode. */
  navy: string;
  outline: string;
  /** Hard offset shadow color. */
  shadow: string;
  lavender: string;
  mint: string;
  yellow: string;
  coral: string;
  white: string;
  /** Text/icon color placed ON filled primary / success / danger surfaces. */
  onFill: string;
  textMuted: string;
  textFaint: string;
  success: string;
  danger: string;
  gold: string;
  disabledBg: string;
  lockedBg: string;
  /** Code block background. */
  codeBg: string;
}

/** Light palette: soft blue neo-brutalism (identical to the Student App). */
export const LIGHT_COLORS: Palette = {
  background: '#F4F8FF',
  surface: '#FFFFFF',
  primary: '#4263EB',
  primaryPressed: '#3451D1',
  secondaryBlue: '#E7F0FF',
  navy: '#273451',
  outline: '#273451',
  shadow: '#C2D2F2',
  lavender: '#E5DCFF',
  mint: '#DDF2D5',
  yellow: '#FFE9B5',
  coral: '#FFE0DC',
  white: '#FFFFFF',
  onFill: '#FFFFFF',
  textMuted: '#4F5B82',
  textFaint: '#6E7AA2',
  success: '#25693A',
  danger: '#B03F3F',
  gold: '#E8960F',
  disabledBg: '#E3E9F7',
  lockedBg: '#EAEFFA',
  codeBg: '#E7F0FF',
} as const;

/** Dark palette ("midnight indigo", identical to the Student App). */
export const DARK_COLORS: Palette = {
  background: '#0B1020',
  surface: '#141B30',
  primary: '#7C98FF',
  primaryPressed: '#6683F0',
  secondaryBlue: '#1E2B55',
  navy: '#EAF0FF',
  outline: '#5A6AA3',
  shadow: '#243068',
  lavender: '#2E2A5E',
  mint: '#123D33',
  yellow: '#4A3A0E',
  coral: '#4D2230',
  white: '#FFFFFF',
  onFill: '#0B1020',
  textMuted: '#A3B0D6',
  textFaint: '#7C8AB8',
  success: '#6EDB98',
  danger: '#FF8F8F',
  gold: '#FFC85C',
  disabledBg: '#1B2442',
  lockedBg: '#18203A',
  codeBg: '#080C18',
} as const;

/** Web font stack matching the Student App fonts (Nunito + JetBrains Mono). */
export const FONT_STACK =
  "'Nunito', 'Segoe UI', system-ui, -apple-system, sans-serif" as const;
export const MONO_STACK =
  "'JetBrains Mono', ui-monospace, 'Cascadia Mono', monospace" as const;

/** User-facing appearance preference persisted in localStorage. */
export type ThemeMode = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'kodumi-gm-theme';

export type AccentName = 'blue' | 'lavender' | 'mint' | 'yellow' | 'coral';

/** CSS class suffix per accent, mirroring the app's `accentBg()` lookup. */
export const ACCENT_CLASS: Record<AccentName, string> = {
  blue: 'accent-blue',
  lavender: 'accent-lavender',
  mint: 'accent-mint',
  yellow: 'accent-yellow',
  coral: 'accent-coral',
};

/**
 * Per-course accent copied from `data/courses/catalog.json` so web course
 * cards carry the same hue identity as the Student App course library.
 */
const COURSE_ACCENTS: Record<string, AccentName> = {
  'python-foundations': 'blue',
  'csharp-foundations': 'lavender',
  'javascript-basics': 'mint',
  'sql-fundamentals': 'coral',
};

export function courseAccent(courseId: string): AccentName {
  return COURSE_ACCENTS[courseId] ?? 'blue';
}

// ---------------------------------------------------------------------------
// Display helpers (web equivalents of src/utils/date.ts and the app's
// duration/percent formatting used in CourseProgressCard / lists)
// ---------------------------------------------------------------------------

/** 0.876 -> "88%" (the app renders Math.round(ratio * 100) + "%"). */
export function formatPercent(ratio: number, digits = 0): string {
  return `${(ratio * 100).toFixed(digits)}%`;
}

/** Duration formatting identical to CourseProgressCard.formatDuration. */
export function formatDuration(totalSec: number): string {
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${Math.max(1, Math.round(totalSec / 60))}m`;
}

/** "Mar 8, 2025" style date used across lists. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/** "Mar 8, 2025, 14:05" style timestamp for detail pages. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** First-letter avatar tile text ("Ana" -> "A", missing name -> "?"). */
export function initialsOf(name: string | null | undefined): string {
  const first = (name ?? '').trim().charAt(0);
  return first ? first.toUpperCase() : '?';
}

/** Human labels for exam kinds (values match the exam_attempts check). */
export const EXAM_KIND_LABELS: Record<string, string> = {
  module: 'Module exam',
  course: 'Course exam',
  jump_ahead: 'Jump ahead',
};
