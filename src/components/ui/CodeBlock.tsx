import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { FONT, RADIUS, SPACING, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';

export interface CodeBlockProps {
  code: string;
  /** Optional monospace label rendered above the code, e.g. "output". */
  tag?: string;
  /** Show a line-number gutter (used by understand/trace exercises). */
  lineNumbers?: boolean;
  /** 1-based line to highlight (trace exercises). */
  highlightLine?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Readable monospace content on the shared code background. Rendered only
 * when lesson content actually contains code. Long lines scroll horizontally
 * instead of wrapping mid-token.
 */
export function CodeBlock({ code, tag, lineNumbers = false, highlightLine, style }: CodeBlockProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const lines = code.split('\n');
  return (
    <View style={[styles.wrap, style]}>
      {tag ? (
        <View style={styles.tagRow}>
          <Text style={styles.tag}>{tag}</Text>
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled>
        <View>
          {lines.map((line, i) => {
            const lineNo = i + 1;
            const highlighted = highlightLine === lineNo;
            return (
              <View key={i} style={[styles.lineRow, highlighted && styles.lineHighlighted]}>
                {lineNumbers ? (
                  <Text style={[styles.lineNo, highlighted && styles.lineNoHighlight]} numberOfLines={1}>
                    {lineNo}
                  </Text>
                ) : null}
                <Text style={[styles.code, highlighted && styles.codeHighlight]}>
                  {line.length === 0 ? ' ' : line}
                </Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      backgroundColor: C.codeBg,
      borderRadius: RADIUS.md,
      paddingVertical: SPACING.md,
      paddingHorizontal: SPACING.lg,
    },
    tagRow: {
      position: 'absolute',
      top: -9,
      left: 12,
      backgroundColor: C.surfaceAlt,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 1,
      zIndex: 1,
    },
    tag: {
      fontFamily: FONT.monoBold,
      fontSize: 10,
      color: C.textMuted,
      textTransform: 'uppercase',
    },
    lineRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      borderRadius: 6,
    },
    lineHighlighted: {
      backgroundColor: C.warningSoft,
    },
    lineNo: {
      fontFamily: FONT.mono,
      fontSize: 13,
      lineHeight: 22,
      color: C.textFaint,
      width: 28,
      textAlign: 'right',
      marginRight: 10,
    },
    lineNoHighlight: {
      color: C.text,
      fontFamily: FONT.monoBold,
    },
    code: {
      fontFamily: FONT.mono,
      fontSize: 14,
      lineHeight: 22,
      color: C.text,
      minWidth: '100%',
      flexShrink: 1,
    },
    codeHighlight: {
      fontFamily: FONT.monoBold,
    },
  });
