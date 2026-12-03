import { TextStyle, ViewStyle } from 'react-native';

/**
 * CodeQuest design identity:
 * Neo-brutalism + cute fantasy pixel art + soft blue light mode.
 * Blue is the primary brand color; lavender, mint, yellow and coral are accents.
 */
export const COLORS = {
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
export const neoShadow = (offset = 4, color: string = COLORS.shadow): ViewStyle => ({
  shadowColor: color,
  shadowOffset: { width: offset, height: offset },
  shadowOpacity: 1,
  shadowRadius: 0,
  elevation: Math.min(6, offset + 2),
});

export const neoBorder = (width: number = BORDER_WIDTH, color: string = COLORS.outline): ViewStyle => ({
  borderWidth: width,
  borderColor: color,
});

/** Standard text styles kept consistent across all screens. */
export const TEXT = {
  title: {
    fontFamily: FONT.extrabold,
    fontSize: 26,
    color: COLORS.navy,
  } as TextStyle,
  heading: {
    fontFamily: FONT.extrabold,
    fontSize: 20,
    color: COLORS.navy,
  } as TextStyle,
  subheading: {
    fontFamily: FONT.bold,
    fontSize: 16,
    color: COLORS.navy,
  } as TextStyle,
  body: {
    fontFamily: FONT.regular,
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.navy,
  } as TextStyle,
  bodyBold: {
    fontFamily: FONT.bold,
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.navy,
  } as TextStyle,
  caption: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textMuted,
  } as TextStyle,
  chip: {
    fontFamily: FONT.bold,
    fontSize: 12,
    color: COLORS.navy,
  } as TextStyle,
} as const;
