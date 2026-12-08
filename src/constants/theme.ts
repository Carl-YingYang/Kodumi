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
  /** Text/icon color to place ON filled primary / success / danger surfaces. */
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
  // --- Inkbits currency tokens (the one allowed token addition) ----------
  /** Main ink-drop gem fill (squid ink violet). */
  inkbit: string;
  /** Soft background for wallet pills / cards. */
  inkbitSoft: string;
  /** Gem outline (pixel-art edge). */
  inkbitOutline: string;
  // --- Rarity tokens (companions). Never color-only: pips + frame + text --
  rarityCommon: string;
  rarityCommonSoft: string;
  rarityUncommon: string;
  rarityUncommonSoft: string;
  rarityRare: string;
  rarityRareSoft: string;
  rarityEpic: string;
  rarityEpicSoft: string;
  rarityLegendary: string;
  rarityLegendarySoft: string;
  rarityMythic: string;
  rarityMythicSoft: string;
  /** Locked-companion silhouette fill (near-black in light, light ink in dark). */
  silhouette: string;
  /** Dark-mode rim outline so silhouettes stay visible on dark cards. */
  silhouetteRim: string;
}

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
  inkbit: '#6D4AC2',
  inkbitSoft: '#EFE9FF',
  inkbitOutline: '#273451',
  rarityCommon: '#6B7897',
  rarityCommonSoft: '#ECEFF5',
  rarityUncommon: '#2F8A4C',
  rarityUncommonSoft: '#E4F3E8',
  rarityRare: '#2286B8',
  rarityRareSoft: '#E1F1F9',
  rarityEpic: '#8A5CF6',
  rarityEpicSoft: '#EFE9FF',
  rarityLegendary: '#C77708',
  rarityLegendarySoft: '#FFF3DD',
  rarityMythic: '#5436B8',
  rarityMythicSoft: '#E4DEFF',
  silhouette: '#1A2138',
  silhouetteRim: '#1A2138',
} as const;

/**
 * Dark palette ("midnight indigo"): one hue family, clear steps.
 * - Borders use a mid indigo (`outline`), NOT the light ink color, so cards no
 *   longer glow white.
 * - Fills (primary / success / danger) are light tones, so text ON them uses the
 *   dark `onFill` color (7:1 contrast) instead of white.
 * - Accent cards are deep, saturated tints that keep their hue identity.
 */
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
  inkbit: '#B79CFF',
  inkbitSoft: '#241F45',
  inkbitOutline: '#5A6AA3',
  rarityCommon: '#93A0BF',
  rarityCommonSoft: '#1B2338',
  rarityUncommon: '#5FC98A',
  rarityUncommonSoft: '#15382A',
  rarityRare: '#69C4E8',
  rarityRareSoft: '#132F45',
  rarityEpic: '#B79CFF',
  rarityEpicSoft: '#241F45',
  rarityLegendary: '#FFC85C',
  rarityLegendarySoft: '#3A2C0C',
  rarityMythic: '#C3B2FF',
  rarityMythicSoft: '#2B2454',
  /** Locked silhouette: solid black mass on dark cards, kept visible by the rim. */
  silhouette: '#0A0F1E',
  /** Subtle lighter rim so the black silhouette reads on dark cards. */
  silhouetteRim: '#5A6AA3',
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
