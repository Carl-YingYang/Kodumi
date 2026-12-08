import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Chip } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { CurrencyIcon } from './CurrencyIcon';
import { SheetHeader } from './MarketInfoSheets';
import { useMarketStore } from '@/features/market/marketStore';
import { coursePrice } from '@/features/market/mock/coursePrices';
import { CATALOG } from '@/features/learning/courseRegistry';
import { formatInkbits, inkbitsA11yLabel } from '@/features/market/economy/currency';
import type { CatalogEntry } from '@/types';

type CourseStatus = 'free' | 'locked' | 'unlocked' | 'soon';

/**
 * Course Unlocks modal: every bundled catalog course with its market status.
 * The first course of each category is free; advanced ones cost Inkbits
 * (mock prices, unlocked LOCALLY in the prototype). Coming-soon courses are
 * shown with their badge and are not purchasable. Real gating of the Courses
 * tab is a documented follow-up.
 */
export function CourseUnlocksModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { data, actions } = useMarketStore();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const nestedOpenRef = useRef(false);

  const confirmEntry = confirmId ? CATALOG.find((c) => c.id === confirmId) ?? null : null;
  const confirmPrice = confirmEntry ? coursePrice(confirmEntry.id) : null;

  const handleStepBack = useCallback(() => {
    if (nestedOpenRef.current) return;
    onClose();
  }, [onClose]);

  const statusOf = useCallback(
    (entry: CatalogEntry): CourseStatus => {
      if (!entry.available) return 'soon';
      if (data.unlockedCourses.includes(entry.id)) return 'unlocked';
      return coursePrice(entry.id) === null ? 'free' : 'locked';
    },
    [data.unlockedCourses],
  );

  const handleUnlock = () => {
    if (!confirmEntry || confirmPrice === null) return;
    if (!actions.spend(confirmPrice)) return;
    actions.unlockCourse(confirmEntry.id);
    nestedOpenRef.current = false;
    setConfirmId(null);
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onStepBack={handleStepBack}
      accessibilityLabel="Course unlocks"
      nativeId="course-unlocks-modal"
    >
      <SheetHeader
        icon="school"
        title="Course Unlocks"
        subtitle="Unlock advanced courses with Inkbits"
        onClose={onClose}
      />
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {CATALOG.map((entry) => (
          <CourseRow
            key={entry.id}
            entry={entry}
            status={statusOf(entry)}
            styles={styles}
            C={C}
            onPress={() => {
              if (statusOf(entry) !== 'locked') return;
              nestedOpenRef.current = true;
              setConfirmId(entry.id);
            }}
          />
        ))}
        <Text style={[styles.footnote, { color: C.textFaint }]}>
          Unlocking happens locally in this prototype - the Courses tab gates content separately.
        </Text>
      </ScrollView>

      {/* Unlock confirm sheet (top-most) */}
      {confirmEntry && confirmPrice !== null ? (
        <BottomSheet
          visible
          onClose={() => {
            nestedOpenRef.current = false;
            setConfirmId(null);
          }}
          accessibilityLabel="Confirm unlock"
          nativeId="unlock-confirm-sheet"
        >
          <SheetHeader icon="school" title="Confirm unlock" onClose={() => {
            nestedOpenRef.current = false;
            setConfirmId(null);
          }} />
          <View style={styles.confirmBody}>
            <View style={[styles.confirmRow, { borderColor: C.outline, backgroundColor: C.surface }]}>
              <View style={[styles.langBadge, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
                <Ionicons name={confirmEntry.icon as keyof typeof Ionicons.glyphMap} size={18} color={C.navy} />
              </View>
              <View style={styles.confirmBody2}>
                <Text style={[styles.confirmTitle, { color: C.navy }]} numberOfLines={2}>
                  {confirmEntry.title}
                </Text>
                <Text style={[styles.confirmSub, { color: C.textMuted }]} numberOfLines={2}>
                  {confirmEntry.description}
                </Text>
              </View>
            </View>
            <View style={styles.breakdown}>
              <View style={styles.breakdownRow}>
                <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Price</Text>
                <View style={styles.priceRow}>
                  <CurrencyIcon size={16} />
                  <Text style={[styles.breakdownValue, { color: C.navy }]} accessibilityLabel={inkbitsA11yLabel(confirmPrice)}>
                    {formatInkbits(confirmPrice)}
                  </Text>
                </View>
              </View>
              <View style={styles.breakdownRow}>
                <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Balance after</Text>
                <Text style={[styles.breakdownValue, { color: C.navy }]}>
                  {formatInkbits(Math.max(0, data.balance - confirmPrice))}
                </Text>
              </View>
            </View>
            <NeoButton
              label="Unlock"
              icon="lock-open"
              fullWidth
              disabled={data.balance < confirmPrice}
              onPress={handleUnlock}
            />
            {data.balance < confirmPrice ? (
              <Text style={[styles.errorText, { color: C.danger }]} accessibilityLiveRegion="polite">
                Not enough Inkbits - you need {formatInkbits(confirmPrice - data.balance)} more.
              </Text>
            ) : null}
            <NeoButton
              label="Cancel"
              variant="secondary"
              fullWidth
              onPress={() => {
                nestedOpenRef.current = false;
                setConfirmId(null);
              }}
            />
          </View>
        </BottomSheet>
      ) : null}
    </BottomSheet>
  );
}

function CourseRow({
  entry,
  status,
  styles,
  C,
  onPress,
}: {
  entry: CatalogEntry;
  status: CourseStatus;
  styles: ReturnType<typeof makeStyles>;
  C: Palette;
  onPress: () => void;
}) {
  const price = coursePrice(entry.id);
  const locked = status === 'locked';
  const accentBg =
    entry.accent === 'lavender' ? C.lavender : entry.accent === 'mint' ? C.mint : C.secondaryBlue;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={locked ? 'button' : 'text'}
      accessibilityLabel={
        locked && price !== null
          ? `${entry.title}, locked, price ${formatInkbits(price)} Inkbits`
          : `${entry.title}, ${statusLabel(status)}`
      }
      disabled={!locked}
      style={({ pressed }) => [
        styles.row,
        pressed && styles.pressed,
        { backgroundColor: C.surface, borderColor: C.outline, opacity: status === 'soon' ? 0.75 : 1 },
      ]}
    >
      <View style={[styles.langBadge, { backgroundColor: accentBg, borderColor: C.outline }]}>
        <Ionicons name={entry.icon as keyof typeof Ionicons.glyphMap} size={18} color={C.navy} />
      </View>
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, { color: C.navy }]} numberOfLines={1}>
          {entry.title}
        </Text>
        <Text style={[styles.rowSub, { color: C.textMuted }]} numberOfLines={1}>
          {entry.language} - {entry.difficulty}
        </Text>
      </View>
      {status === 'soon' ? (
        <Chip label={entry.statusNote ?? 'Coming soon'} icon="time" bg={C.lockedBg} />
      ) : status === 'free' ? (
        <Chip label="Free" icon="happy" bg={C.mint} />
      ) : status === 'unlocked' ? (
        <Chip label="Unlocked" icon="checkmark" bg={C.mint} />
      ) : price !== null ? (
        <View style={styles.priceBox}>
          <CurrencyIcon size={16} />
          <Text style={[styles.priceText, { color: C.navy }]}>{formatInkbits(price)}</Text>
        </View>
      ) : null}
      {locked ? <Ionicons name="chevron-forward" size={18} color={C.textMuted} /> : null}
    </Pressable>
  );
}

function statusLabel(status: CourseStatus): string {
  switch (status) {
    case 'free':
      return 'free';
    case 'unlocked':
      return 'unlocked';
    case 'soon':
      return 'coming soon, not purchasable yet';
    default:
      return 'locked';
  }
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    fill: {
      flex: 1,
      minHeight: 0,
    },
    content: {
      gap: SPACING.md,
      paddingBottom: SPACING.xl,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      minHeight: 72,
    },
    langBadge: {
      width: 44,
      height: 44,
      borderRadius: 13,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowBody: {
      flex: 1,
      gap: 2,
      minWidth: 0,
    },
    rowTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14.5,
    },
    rowSub: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      textTransform: 'capitalize',
    },
    priceBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: C.inkbitSoft,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    priceText: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
    },
    footnote: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      lineHeight: 16,
      textAlign: 'center',
    },
    confirmBody: {
      flex: 1,
      minHeight: 0,
      gap: SPACING.lg,
    },
    confirmRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
    },
    confirmBody2: {
      flex: 1,
      gap: 3,
      minWidth: 0,
    },
    confirmTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
    },
    confirmSub: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 16,
    },
    breakdown: {
      gap: 8,
    },
    breakdownRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    breakdownLabel: {
      fontFamily: FONT.semibold,
      fontSize: 13,
    },
    breakdownValue: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    errorText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
  });
