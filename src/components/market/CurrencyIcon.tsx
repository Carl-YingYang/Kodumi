import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useThemeColors } from '@/state/ThemeProvider';
import type { Palette } from '@/constants/theme';

export type CurrencyIconSize = 16 | 20 | 28 | 48;

/**
 * Pixel map of the Inkbit gem: a drop shape with a thick dark outline and a
 * small highlight pixel. 'o' = outline, 'i' = ink fill, 'h' = highlight.
 * Drawn entirely with themed Views - no image assets.
 */
const PIXEL_MAP: string[] = [
  '..ooo..',
  '.oiiio.',
  '.oiiio.',
  'oiihiio',
  'oiiiiio',
  'oiiiiio',
  '.oiiio.',
  '..ooo..',
];

const GRID_W = 7;
const GRID_H = 8;

export interface CurrencyIconProps {
  size?: CurrencyIconSize;
}

/**
 * The Inkbits currency icon: a pixel-art ink-drop gem matching the app's
 * thick-outline pixel style. Colors come exclusively from the inkbit theme
 * tokens (light AND dark variants).
 */
export function CurrencyIcon({ size = 20 }: CurrencyIconProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  // Crisp pixels: round the cell size, center the drawn grid in the box.
  const cell = Math.max(2, Math.round(size / GRID_W));
  const drawW = cell * GRID_W;
  const drawH = cell * GRID_H;
  const padX = (size - drawW) / 2;
  const padY = (size - drawH) / 2;

  return (
    <View
      style={[styles.box, { width: size, height: size }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={{ position: 'absolute', left: padX, top: padY, width: drawW, height: drawH }}>
        {PIXEL_MAP.map((row, y) => (
          <View key={y} style={{ flexDirection: 'row', height: cell }}>
            {row.split('').map((pixel, x) => {
              if (pixel === '.') {
                return <View key={x} style={{ width: cell }} />;
              }
              const bg =
                pixel === 'o'
                  ? C.inkbitOutline
                  : pixel === 'h'
                    ? C.inkbitSoft
                    : C.inkbit;
              return <View key={x} style={[styles.pixel, { width: cell, height: cell, backgroundColor: bg }]} />;
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (_C: Palette) =>
  StyleSheet.create({
    box: {
      justifyContent: 'center',
      alignItems: 'center',
    },
    pixel: {},
  });
