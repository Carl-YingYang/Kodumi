import { ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { COLORS, FONT, RADIUS, SPACING } from '@/constants/theme';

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
 * Readable monospace code area with a soft light-blue background.
 * Optional line numbers and an execution highlight support the tracing and
 * understanding exercise types. Long lines scroll horizontally with a clear
 * affordance instead of wrapping mid-token.
 */
export function CodeBlock({ code, tag, lineNumbers = false, highlightLine, style }: CodeBlockProps) {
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

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: COLORS.codeBg,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  tagRow: {
    position: 'absolute',
    top: -11,
    left: 12,
    backgroundColor: COLORS.yellow,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 1,
    zIndex: 1,
  },
  tag: {
    fontFamily: FONT.monoBold,
    fontSize: 10,
    color: COLORS.navy,
    textTransform: 'uppercase',
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 6,
  },
  lineHighlighted: {
    backgroundColor: COLORS.yellow,
  },
  lineNo: {
    fontFamily: FONT.mono,
    fontSize: 13,
    lineHeight: 22,
    color: COLORS.textFaint,
    width: 28,
    textAlign: 'right',
    marginRight: 10,
  },
  lineNoHighlight: {
    color: COLORS.navy,
    fontFamily: FONT.monoBold,
  },
  code: {
    fontFamily: FONT.mono,
    fontSize: 14,
    lineHeight: 22,
    color: COLORS.navy,
    minWidth: '100%',
    flexShrink: 1,
  },
  codeHighlight: {
    fontFamily: FONT.monoBold,
  },
});
