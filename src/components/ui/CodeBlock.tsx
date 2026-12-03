import { ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { COLORS, FONT, RADIUS, SPACING } from '@/constants/theme';

export interface CodeBlockProps {
  code: string;
  /** Optional monospace label rendered above the code, e.g. "output". */
  tag?: string;
  style?: StyleProp<ViewStyle>;
}

/** Readable monospace code area with a soft light-blue background. */
export function CodeBlock({ code, tag, style }: CodeBlockProps) {
  return (
    <View style={[styles.wrap, style]}>
      {tag ? (
        <View style={styles.tagRow}>
          <Text style={styles.tag}>{tag}</Text>
        </View>
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        nestedScrollEnabled
        maximumZoomScale={1}
      >
        <Text style={styles.code}>{code}</Text>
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
  code: {
    fontFamily: FONT.mono,
    fontSize: 14,
    lineHeight: 22,
    color: COLORS.navy,
    minWidth: '100%',
  },
});
