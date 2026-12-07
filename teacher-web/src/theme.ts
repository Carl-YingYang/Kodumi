/*
 * Kodumi for Instructors - shared design tokens.
 *
 * Values match the mobile app (src/constants/theme.ts) 1:1 and the CSS
 * variables in src/styles.css. Legacy names (ink, outline, accentBlue,
 * mint...) are kept for existing pages; prefer the canonical names below.
 */

export interface Palette {
  // Canonical tokens (mobile theme.ts)
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  textFaint: string;
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  primarySoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  codeBg: string;
  // Legacy aliases (existing pages)
  background: string;
  accentBlue: string;
  ink: string;
  outline: string;
  navy: string;
  secondaryBlue: string;
  lavender: string;
  mint: string;
  yellow: string;
  coral: string;
  white: string;
  shadow: string;
  onFill: string;
  gold: string;
  disabledBg: string;
  lockedBg: string;
}

/** Light palette: soft blue neo-brutalism (identical to the Student App). */
export const LIGHT_COLORS: Palette = {
  // Canonical tokens
  bg: '#F6F7F9',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF0F4',
  border: '#E1E4EA',
  text: '#14181F',
  textMuted: '#4B5565',
  textFaint: '#6B7587',
  primary: '#2D5BFF',
  primaryPressed: '#2349D6',
  onPrimary: '#FFFFFF',
  primarySoft: '#E8EEFF',
  success: '#1F8A4C',
  successSoft: '#E3F5EA',
  warning: '#B7791F',
  warningSoft: '#FFF3DB',
  danger: '#C93B3B',
  dangerSoft: '#FDE8E8',
  codeBg: '#F0F2F6',
  // Legacy aliases
  background: '#F6F7F9',
  accentBlue: '#E8EEFF',
  ink: '#14181F',
  outline: '#E1E4EA',
  lavender: '#E8EEFF',
  mint: '#E3F5EA',
  yellow: '#FFF3DB',
  coral: '#FDE8E8',
  onFill: '#FFFFFF',
  gold: '#B7791F',
  disabledBg: '#EEF0F4',
  lockedBg: '#EEF0F4',
  navy: '#14181F',
  secondaryBlue: '#E8EEFF',
  white: '#FFFFFF',
  shadow: 'rgba(15, 17, 21, 0.08)',
} as const;

/** Dark palette ("midnight indigo", identical to the Student App). */
export const DARK_COLORS: Palette = {
  bg: '#0F1115',
  surface: '#171A20',
  surfaceAlt: '#1E222A',
  border: '#2B303B',
  text: '#E9ECF1',
  textMuted: '#A0A8B8',
  textFaint: '#7A8294',
  primary: '#6C93FF',
  primaryPressed: '#5A82F2',
  onPrimary: '#0B0F1A',
  primarySoft: '#1B2745',
  success: '#4CC38A',
  successSoft: '#142A20',
  warning: '#E3B04B',
  warningSoft: '#2B2412',
  danger: '#F07A7A',
  dangerSoft: '#2E1A1B',
  codeBg: '#0B0D11',
  background: '#0F1115',
  accentBlue: '#1B2745',
  ink: '#E9ECF1',
  outline: '#2B303B',
  lavender: '#1B2745',
  mint: '#142A20',
  yellow: '#2B2412',
  coral: '#2E1A1B',
  onFill: '#0B0F1A',
  gold: '#E3B04B',
  disabledBg: '#1E222A',
  lockedBg: '#1E222A',
  navy: '#E9ECF1',
  secondaryBlue: '#1B2745',
  white: '#FFFFFF',
  shadow: 'transparent',
} as const;

/** Web font stack matching the Student App fonts (Nunito + JetBrains Mono). */
export const FONT_STACK =
  "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif" as const;
export const MONO_STACK =
  "ui-monospace, 'Cascadia Mono', 'JetBrains Mono', 'SF Mono', monospace" as const;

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
