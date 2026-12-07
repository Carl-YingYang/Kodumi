import { TextStyle, ViewStyle } from 'react-native';

/**
 * Kodumi design system - shared across the mobile app and the instructor web.
 *
 * Calm, clear, subject-neutral. Light mode: soft paper surfaces with one blue
 * accent. Dark mode: neutral charcoal with the same single blue accent. No
 * purple/pink tints anywhere, no glowing borders, no hard offset shadows.
 *
 * Both platforms use the same token names and values (web mirrors these in
 * `teacher-web/src/styles.css` CSS variables). Components must style through
 * the active palette from `useThemeColors()` - never through hardcoded hex
 * values or the static palette constants.
 */
export interface Palette {
  /** Screen background. */
  bg: string;
  /** Card / elevated surface. */
  surface: string;
  /** Slightly recessed surface (rows, tracks, locked tiles). */
  surfaceAlt: string;
  /** Hairline borders. */
  border: string;
  /** Main text. */
  text: string;
  /** Secondary text. */
  textMuted: string;
  /** Faint text (timestamps, footnotes). */
  textFaint: string;
  /** The single accent. */
  primary: string;
  primaryPressed: string;
  /** Text/icon color on filled primary surfaces. */
  onPrimary: string;
  /** Soft primary tint (chips, tracks, icon backgrounds). */
  primarySoft: string;
  /** State colors - only for state, never decoration. */
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  /** Code block background (mono content only). */
  codeBg: string;
  /** Disabled control background. */
  disabledBg: string;
}

/** Light palette (WCAG AA: text >= 4.5:1, UI >= 3:1 on their surfaces). */
export const LIGHT_COLORS: Palette = {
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
  disabledBg: '#EEF0F4',
} as const;

/** Dark palette: neutral charcoal, one blue accent, no colored tints. */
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
  disabledBg: '#1E222A',
} as const;

/** User-facing appearance preference persisted in the settings table. */
export type ThemeMode = 'light' | 'dark' | 'system';

/** Weight families actually used. Nunito 400/600/700, mono only for code. */
export const FONT = {
  regular: 'Nunito_400Regular',
  semibold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

/** 4pt spacing grid. */
export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

/** Screen padding is always SPACING.lg (16). */
export const SCREEN_PADDING = SPACING.lg;

export const RADIUS = { sm: 8, md: 12, lg: 14, xl: 20, pill: 999 } as const;

/** Hairline border width everywhere (no more chunky outlines). */
export const BORDER_WIDTH = 1;

/** Minimum touch target for any interactive element. */
export const TOUCH_TARGET = 44;
/** Primary action height. */
export const PRIMARY_BUTTON_HEIGHT = 52;

/**
 * Subtle card shadow - light mode only, near-invisible in dark mode.
 * Replaces the old hard offset "neo" shadows.
 */
export const cardShadow = (C: Palette, elevation = 1): ViewStyle =>
  C === DARK_COLORS
    ? {}
    : {
        shadowColor: '#0F1115',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: Math.min(2, elevation),
      };

/** Standard text styles kept consistent across all screens (palette-aware). */
export const makeText = (C: Palette) =>
  ({
    title: {
      fontFamily: FONT.bold,
      fontSize: 24,
      lineHeight: 30,
      color: C.text,
    } as TextStyle,
    heading: {
      fontFamily: FONT.bold,
      fontSize: 18,
      lineHeight: 24,
      color: C.text,
    } as TextStyle,
    subheading: {
      fontFamily: FONT.semibold,
      fontSize: 16,
      lineHeight: 22,
      color: C.text,
    } as TextStyle,
    body: {
      fontFamily: FONT.regular,
      fontSize: 15,
      lineHeight: 22,
      color: C.text,
    } as TextStyle,
    bodyBold: {
      fontFamily: FONT.bold,
      fontSize: 15,
      lineHeight: 22,
      color: C.text,
    } as TextStyle,
    button: {
      fontFamily: FONT.semibold,
      fontSize: 16,
      lineHeight: 20,
      color: C.text,
    } as TextStyle,
    caption: {
      fontFamily: FONT.regular,
      fontSize: 13,
      lineHeight: 18,
      color: C.textMuted,
    } as TextStyle,
    captionBold: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.text,
    } as TextStyle,
    chip: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 16,
      color: C.text,
    } as TextStyle,
  }) as const;

/**
 * Fixed set of at most 6 muted hues for small icon backgrounds only
 * (course/category icons, companion accents). Never used for text or cards.
 * `accent` values in course content map here; legacy names map to the closest
 * muted hue (lavender -> teal, coral -> orange) so no purple/pink appears.
 */
export type AccentHue = 'blue' | 'teal' | 'green' | 'amber' | 'orange' | 'gray';

const HUES: Record<AccentHue, { bg: string; fg: string }> = {
  blue: { bg: '#E8EEFF', fg: '#2D5BFF' },
  teal: { bg: '#DFF2F1', fg: '#0F766E' },
  green: { bg: '#E3F5EA', fg: '#1F8A4C' },
  amber: { bg: '#FFF3DB', fg: '#B7791F' },
  orange: { bg: '#FFEDE3', fg: '#C2541A' },
  gray: { bg: '#EEF0F4', fg: '#4B5565' },
};

const HUES_DARK: Record<AccentHue, { bg: string; fg: string }> = {
  blue: { bg: '#1B2745', fg: '#6C93FF' },
  teal: { bg: '#12302E', fg: '#4CC3B0' },
  green: { bg: '#142A20', fg: '#4CC38A' },
  amber: { bg: '#2B2412', fg: '#E3B04B' },
  orange: { bg: '#2E211A', fg: '#E98B5A' },
  gray: { bg: '#1E222A', fg: '#A0A8B8' },
};

const LEGACY_ACCENTS: Record<string, AccentHue> = {
  blue: 'blue',
  lavender: 'teal',
  mint: 'green',
  green: 'green',
  yellow: 'amber',
  amber: 'amber',
  coral: 'orange',
  orange: 'orange',
  gray: 'gray',
};

/** Icon background/foreground pair for a course accent name, theme-aware. */
export const categoryTint = (
  C: Palette,
  accent: string | undefined,
): { bg: string; fg: string } => {
  const hue = LEGACY_ACCENTS[accent ?? 'gray'] ?? 'gray';
  return C === DARK_COLORS ? HUES_DARK[hue] : HUES[hue];
};

/**
 * MIGRATION SHIM - old accentBg(C)[name] lookup. Returns only the muted hue
 * background for an accent name. Must be replaced by categoryTint/IconTile.
 */
export const accentBgOf = (C: Palette): Record<string, string> => {
  const map: Record<string, string> = {};
  for (const key of Object.keys(LEGACY_ACCENTS)) {
    map[key] = categoryTint(C, key).bg;
  }
  return map;
};

/** Standard durations/easing for the 120-200ms motion rule. */
export const MOTION = { fast: 120, base: 160, slow: 200 } as const;
