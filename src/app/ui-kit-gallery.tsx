import { useMemo, useState } from 'react';
import {
  Modal,
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import {
  PixelButton,
  PixelCheckbox,
  PixelIcon,
  PixelPanel,
  PixelProgressBar,
  PixelSlot,
  PixelTab,
  barGeometry,
  PIXEL_ICONS,
  type PixelIconName,
} from '@/components/ui/pixel';
import { DARK_COLORS, FONT, LIGHT_COLORS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

/**
 * DEV-ONLY UI Kit gallery: every pixel-kit primitive rendered in every sizing
 * context it must survive (fixed box, auto-height column, row with flex: 1,
 * ScrollView child, Modal child, long text) at scales 2/3/4 in simulated
 * light and dark (the real palette constants). Guarded by __DEV__ — never
 * reachable in production builds (renders nothing and the settings link only
 * exists in dev).
 *
 * Purpose: the giant-frame regression (PixelProgressBar stretching to the
 * window height inside auto-height parents) must be visible AT A GLANCE here
 * before it reaches a screen. If any primitive below is not compact and
 * crisp, the kit's sizing law is broken — fix the kit, not the gallery.
 */

const BAR_VALUES = [0, 0.35, 0.72, 1] as const;

type ThemeSim = 'light' | 'dark';

export default function UIKitGalleryScreen() {
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [sim, setSim] = useState<ThemeSim>('light');
  const [modalOpen, setModalOpen] = useState(false);
  const [checked, setChecked] = useState(true);

  // Pure-geometry readout: the numbers every bar is built from on THIS device.
  const readout = useMemo(
    () => ([2, 3, 4] as const).map((k) => ({ k, geo: barGeometry(k) })),
    [],
  );

  // Dev guard AFTER all hooks: production renders nothing.
  if (!__DEV__) return null;

  const P: Palette = sim === 'light' ? LIGHT_COLORS : DARK_COLORS;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, backgroundColor: P.background },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.back,
            pressed && styles.pressed,
            { borderColor: P.outline, backgroundColor: P.surface },
          ]}
        >
          <Ionicons name="arrow-back" size={18} color={P.navy} />
        </Pressable>
        <Text style={[styles.title, { color: P.navy }]}>UI Kit gallery (dev only)</Text>
      </View>

      <Text style={[styles.note, { color: P.textMuted }]}>
        Every primitive in every sizing context at scales 2/3/4, light and dark. Nothing here may
        stretch, clip or blur — if it does, the kit sizing law is broken.
      </Text>

      {/* Light/dark simulation toggle */}
      <View style={styles.toggleRow}>
        {(['light', 'dark'] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setSim(t)}
            accessibilityRole="button"
            accessibilityState={{ selected: sim === t }}
            style={({ pressed }) => [
              styles.simChip,
              pressed && styles.pressed,
              sim === t && styles.simChipOn,
              { borderColor: P.outline, backgroundColor: sim === t ? P.primary : P.surface },
            ]}
          >
            <Text style={[styles.simChipText, { color: sim === t ? P.onFill : P.navy }]}>
              {t === 'light' ? 'Light palette' : 'Dark palette'}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Geometry readout — the sizing law as numbers */}
      <View style={[styles.section, { backgroundColor: P.surface, borderColor: P.outline }]}>
        <Text style={[styles.sectionTitle, { color: P.navy }]}>
          barGeometry readout (dpr {PixelRatio.get()})
        </Text>
        {readout.map(({ k, geo }) => (
          <Text key={k} style={[styles.readoutLine, { color: P.textMuted }]}>
            k={k}: frameH {geo.frameH}dp · inset {geo.inset}dp · tile {geo.tileW}x{geo.tileH}dp ·
            inner {geo.innerH}dp
          </Text>
        ))}
      </View>

      {/* PixelProgressBar — every context */}
      <View style={[styles.section, { backgroundColor: P.surface, borderColor: P.outline }]}>
        <Text style={[styles.sectionTitle, { color: P.navy }]}>PixelProgressBar</Text>
        <Text style={[styles.contextLabel, { color: P.textMuted }]}>auto-height column</Text>
        {BAR_VALUES.map((v) => (
          <PixelProgressBar key={`a${v}`} value={v} variant={v === 1 ? 'mana' : 'health'} width="100%" />
        ))}
        <Text style={[styles.contextLabel, { color: P.textMuted }]}>fixed-height box (h 80)</Text>
        <View style={styles.fixedBox}>
          <PixelProgressBar value={0.6} width="80%" />
        </View>
        <Text style={[styles.contextLabel, { color: P.textMuted }]}>row with flex: 1</Text>
        <View style={styles.rowCtx}>
          <PixelProgressBar value={0.5} width="100%" style={styles.rowBar} />
          <PixelIcon name="star" />
        </View>
        <Text style={[styles.contextLabel, { color: P.textMuted }]}>scale matrix (2 / 3 / 4)</Text>
        {([2, 3, 4] as const).map((k) => (
          <PixelProgressBar key={`k${k}`} value={0.72} scale={k} width="100%" />
        ))}
        <Text style={[styles.contextLabel, { color: P.textMuted }]}>fixed width 120</Text>
        <PixelProgressBar value={0.35} width={120} />
      </View>

      {/* PixelButton — every context */}
      <View style={[styles.section, { backgroundColor: P.surface, borderColor: P.outline }]}>
        <Text style={[styles.sectionTitle, { color: P.navy }]}>PixelButton</Text>
        <View style={styles.rowCtx}>
          <PixelButton label="Short" onPress={() => {}} />
          <PixelButton label="Disabled" onPress={() => {}} disabled />
        </View>
        <PixelButton label="Block button (auto-height column)" block onPress={() => {}} />
        <PixelButton
          label="An extremely long label that must truncate instead of pushing the frame past the screen edge"
          block
          onPress={() => {}}
        />
        <View style={styles.fixedBox}>
          <PixelButton label="In fixed box" block onPress={() => {}} />
        </View>
      </View>

      {/* PixelPanel */}
      <View style={[styles.section, { backgroundColor: P.surface, borderColor: P.outline }]}>
        <Text style={[styles.sectionTitle, { color: P.navy }]}>PixelPanel</Text>
        <PixelPanel width="100%">
          <Text style={styles.panelText}>Auto-height panel (content sizes the frame)</Text>
        </PixelPanel>
        <PixelPanel width="100%" height={140}>
          <Text style={styles.panelText}>Explicit 100% x 140 panel</Text>
        </PixelPanel>
        <PixelPanel width="100%">
          <Text style={styles.panelText}>
            Long content paragraph inside the wooden frame — the panel grows with content and the
            tile mosaic follows the measured box without loops or stretch artifacts.
          </Text>
        </PixelPanel>
      </View>

      {/* Small primitives */}
      <View style={[styles.section, { backgroundColor: P.surface, borderColor: P.outline }]}>
        <Text style={[styles.sectionTitle, { color: P.navy }]}>Tabs, slots, checkboxes, icons</Text>
        <View style={styles.rowCtx}>
          <PixelTab label="Active" active />
          <PixelTab label="Inactive" />
          <PixelTab label="Very long tab label" />
        </View>
        <View style={styles.rowCtx}>
          <PixelSlot>
            <PixelIcon name="coin" size="lg" />
          </PixelSlot>
          <PixelSlot selected>
            <PixelIcon name="heart-full" size="lg" />
          </PixelSlot>
          <PixelSlot disabled />
        </View>
        <View style={styles.rowCtx}>
          <PixelCheckbox checked={checked} onPress={() => setChecked((v) => !v)} accessibilityLabel="Demo checkbox" />
          <PixelCheckbox checked={!checked} onPress={() => setChecked((v) => !v)} accessibilityLabel="Demo checkbox 2" />
          <PixelCheckbox checked disabled />
        </View>
        <View style={styles.iconRow}>
          {(Object.keys(PIXEL_ICONS) as PixelIconName[]).map((name) => (
            <PixelIcon key={name} name={name} size="md" />
          ))}
        </View>
      </View>

      {/* Modal context */}
      <View style={[styles.section, { backgroundColor: P.surface, borderColor: P.outline }]}>
        <Text style={[styles.sectionTitle, { color: P.navy }]}>Modal child</Text>
        <PixelButton label="Open modal context" block onPress={() => setModalOpen(true)} />
      </View>

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: P.surface, borderColor: P.outline }]}>
            <Text style={[styles.sectionTitle, { color: P.navy }]}>Primitives inside a Modal</Text>
            <PixelProgressBar value={0.72} variant="mana" width="100%" />
            <PixelPanel width="100%">
              <Text style={styles.panelText}>Panel inside a modal sheet</Text>
            </PixelPanel>
            <PixelButton label="Close" block onPress={() => setModalOpen(false)} />
          </View>
        </View>
      </Modal>

      <Text style={[styles.note, { color: P.textFaint, marginBottom: SPACING.xl }]}>
        If any frame above is stretched, clipped, blurry or misaligned, fix the kit primitive —
        never the gallery.
      </Text>
    </ScrollView>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    content: {
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.xl,
      gap: SPACING.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    back: {
      width: 36,
      height: 36,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: 0.9,
      transform: [{ translateY: 1 }],
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
    },
    note: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 17,
    },
    toggleRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    simChip: {
      borderWidth: 2,
      borderRadius: 999,
      paddingVertical: 7,
      paddingHorizontal: 14,
    },
    simChipOn: {},
    simChipText: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
    section: {
      borderWidth: 2,
      borderRadius: 16,
      padding: SPACING.md,
      gap: SPACING.xs,
    },
    sectionTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
      marginBottom: 2,
    },
    contextLabel: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginTop: SPACING.xs,
    },
    readoutLine: {
      fontFamily: FONT.mono,
      fontSize: 11,
    },
    fixedBox: {
      height: 80,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderColor: C.outline,
    },
    rowCtx: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    rowBar: {
      flex: 1,
    },
    panelText: {
      fontFamily: FONT.bold,
      fontSize: 13,
      color: '#fff6e6',
    },
    iconRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      marginTop: SPACING.xs,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: SPACING.lg,
    },
    modalCard: {
      width: '100%',
      maxWidth: 420,
      borderWidth: 2.5,
      borderRadius: 18,
      padding: SPACING.lg,
      gap: SPACING.sm,
    },
  });
