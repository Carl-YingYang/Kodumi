import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { LayoutAnimation, Platform, Pressable, StyleSheet, Text, UIManager, View } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface CourseCategoryAccordionProps {
  /** Stable group id. */
  groupId: string;
  /** Ionicons name for the category visual. */
  icon: string;
  title: string;
  description?: string;
  /** Actual number of matching courses (never invented). */
  count: number;
  expanded: boolean;
  onToggle: (groupId: string) => void;
  /** Pastel accent for the category squircle. */
  accentBg?: string;
  children?: React.ReactNode;
}

function enableLayoutAnimation() {
  if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
}

/**
 * Expandable course group: category visual, title, real course count and a
 * chevron affordance. Collapsed shows only the compact header.
 */
export function CourseCategoryAccordion({
  groupId,
  icon,
  title,
  description,
  count,
  expanded,
  onToggle,
  accentBg,
  children,
}: CourseCategoryAccordionProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [pressed, setPressed] = useState(false);

  const handlePress = () => {
    enableLayoutAnimation();
    onToggle(groupId);
  };

  return (
    <View>
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${count} course${count === 1 ? '' : 's'}`}
        accessibilityHint={expanded ? 'Double tap to collapse' : 'Double tap to expand'}
        accessibilityState={{ expanded }}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={[
          styles.header,
          { backgroundColor: C.surface, borderColor: C.outline },
          neoShadow(3, C.shadow),
          pressed && styles.headerPressed,
        ]}
      >
        <View style={[styles.iconBox, { backgroundColor: accentBg ?? C.secondaryBlue, borderColor: C.outline }]}>
          <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={21} color={C.navy} />
        </View>
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {description ? (
            <Text style={styles.description} numberOfLines={1}>
              {description}
            </Text>
          ) : null}
        </View>
        <View style={[styles.countPill, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
          <Text style={styles.countText}>{count}</Text>
        </View>
        <View style={[styles.chevronWrap, expanded && styles.chevronExpanded]}>
          <Ionicons name="chevron-down" size={18} color={C.textMuted} />
        </View>
      </Pressable>
      {expanded && children ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 64,
    },
    headerPressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.94,
    },
    iconBox: {
      width: 42,
      height: 42,
      borderRadius: 13,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    info: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
      color: C.navy,
    },
    description: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      color: C.textFaint,
    },
    countPill: {
      minWidth: 30,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      alignItems: 'center',
    },
    countText: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
      color: C.navy,
    },
    chevronWrap: {
      width: 22,
      alignItems: 'center',
    },
    chevronExpanded: {
      transform: [{ rotate: '180deg' }],
    },
    body: {
      gap: SPACING.sm,
      paddingTop: SPACING.sm,
    },
  });
