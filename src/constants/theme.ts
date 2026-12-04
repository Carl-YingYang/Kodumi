import { TextStyle, ViewStyle } from 'react-native';

/**
 * Kodumi design identity:
 * Neo-brutalism + cute fantasy pixel art. Two palettes share the exact same
 * semantic keys, so every component can swap between light and dark by taking
 * the active palette from `useThemeColors()` (see `src/state/ThemeProvider`).
 *
 * Light: soft blue neo-brutalism (paper-white surfaces, navy ink, pastel accents).
 * Dark: deep navy night surfaces with light ink, deepened pastel accents and
 * near-black hard shadows. `navy` doubles as the ink color (borders + text),
 * so in dark mode it becomes light while the pastel accents darken to keep
 * text-on-accent readable.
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
  /** Ink color: main text and outlines. Light mode = dark navy, dark mode = light. */
  navy: string;
  outline: string;
  /** Hard offset shadow color. */
  shadow: string;
  lavender: string;
  mint: string;
  yellow: string;
  coral: string;
  white: string;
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

export const LIGHT_COLORS: Palette = {
  background: '#F4F8FF',
  surface: '#FFFFFF',
  primary: '#5B7CFA',
  primaryPressed: '#4A66D8',
  secondaryBlue: '#E7F0FF',
  navy: '#273451',
  outline: '#273451',
  shadow: '#CFDCF5',
  lavender: '#E5DCFF',
  mint: '#DDF2D5',
  yellow: '#FFE9B5',
  coral: '#FFE0DC',
  white: '#FFFFFF',
  textMuted: '#6B779C',
  textFaint: '#9AA5C4',
  success: '#2E7D43',
  danger: '#C14F4F',
  gold: '#E8960F',
  disabledBg: '#E8EDF9',
  lockedBg: '#EDF1FA',
  codeBg: '#E7F0FF',
} as const;

export const DARK_COLORS: Palette = {
  background: '#0F1526',
  surface: '#1B2440',
  primary: '#7B96FF',
  primaryPressed: '#6481F0',
  secondaryBlue: '#24365E',
  navy: '#E9EEFF',
  outline: '#E9EEFF',
  shadow: '#050914',
  lavender: '#3A3160',
  mint: '#20402B',
  yellow: '#4E3C15',
  coral: '#4E2632',
  white: '#FFFFFF',
  textMuted: '#9AAAD0',
  textFaint: '#66739B',
  success: '#6FCF8E',
  danger: '#FF8A8A',
  gold: '#FFC85C',
  disabledBg: '#232D48',
  lockedBg: '#222C4A',
  codeBg: '#0B1120',
} as const;

/** User-facing appearance preference persisted in the settings table. */
export type ThemeMode = 'light' | 'dark' | 'system';

export const FONT = {
  regular: 'Nunito_400Regular',
  semibold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  extrabold: 'Nunito_800ExtraBold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

export const RADIUS = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 } as const;

export const BORDER_WIDTH = 2.5;

/** Hard offset shadow used across the neo-brutalist UI. */
export const neoShadow = (offset = 4, color: string = LIGHT_COLORS.shadow): ViewStyle => ({
  shadowColor: color,
  shadowOffset: { width: offset, height: offset },
  shadowOpacity: 1,
  shadowRadius: 0,
  elevation: Math.min(6, offset + 2),
});

export const neoBorder = (width: number = BORDER_WIDTH, color: string = LIGHT_COLORS.outline): ViewStyle => ({
  borderWidth: width,
  borderColor: color,
});

/** Standard text styles kept consistent across all screens (palette-aware). */
export const makeText = (C: Palette) =>
  ({
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 26,
      color: C.navy,
    } as TextStyle,
    heading: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
      color: C.navy,
    } as TextStyle,
    subheading: {
      fontFamily: FONT.bold,
      fontSize: 16,
      color: C.navy,
    } as TextStyle,
    body: {
      fontFamily: FONT.regular,
      fontSize: 15,
      lineHeight: 22,
      color: C.navy,
    } as TextStyle,
    bodyBold: {
      fontFamily: FONT.bold,
      fontSize: 15,
      lineHeight: 22,
      color: C.navy,
    } as TextStyle,
    caption: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.textMuted,
    } as TextStyle,
    chip: {
      fontFamily: FONT.bold,
      fontSize: 12,
      color: C.navy,
    } as TextStyle,
  }) as const;

/** Accent background lookup for course/achievement/companion accents. */
export const accentBg = (C: Palette): Record<string, string> => ({
  blue: C.secondaryBlue,
  lavender: C.lavender,
  mint: C.mint,
  yellow: C.yellow,
  coral: C.coral,
});

/** Light-only aliases kept for backwards compatibility during migration. */
export const COLORS = LIGHT_COLORS;
export const TEXT = makeText(LIGHT_COLORS);
