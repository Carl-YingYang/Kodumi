/**
 * CourseHeroArt: a subject-specific illustration for a course, built from
 * plain themed Views (offline-first, no remote images, no new dependencies).
 * Programming courses get an editor scene, finance a wallet + chart scene,
 * video a timeline scene, and so on — the illustration says what the course
 * is about before any description is read.
 *
 * The scene tints itself with the course accent so it belongs to the course
 * identity, and it keeps the neo-brutalist border/shadow language.
 */
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export type CourseArtKind =
  | 'code'
  | 'finance'
  | 'business'
  | 'board'
  | 'design'
  | 'photo'
  | 'video'
  | 'voice';

const LANGUAGE_KIND: Record<string, CourseArtKind> = {
  python: 'code',
  csharp: 'code',
  javascript: 'code',
  sql: 'code',
  ai: 'code',
  'personal-finance': 'finance',
  budgeting: 'finance',
  banking: 'finance',
  'credit-debt': 'finance',
  investing: 'finance',
  entrepreneurship: 'business',
  marketing: 'business',
  'customer-service': 'business',
  freelancing: 'business',
  'project-management': 'board',
  'graphic-design': 'design',
  photography: 'photo',
  'video-editing': 'video',
  'digital-writing': 'voice',
  'public-speaking': 'voice',
};

export function courseArtKindFor(language: string): CourseArtKind {
  return LANGUAGE_KIND[language] ?? 'code';
}

export interface CourseHeroArtProps {
  /** Course language key (catalog `language`), mapped to a scene kind. */
  language: string;
  /** Course accent background (theme accent lookup). */
  tint: string;
}

/** Scene container shared by all variants. */
function Scene({ tint, C, styles, children }: {
  tint: string;
  C: Palette;
  styles: SceneStyles;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.scene, { backgroundColor: tint, borderColor: C.outline }, neoShadow(4, C.shadow)]}>
      {children}
    </View>
  );
}

type SceneStyles = ReturnType<typeof makeStyles>;

export function CourseHeroArt({ language, tint }: CourseHeroArtProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const kind = courseArtKindFor(language);

  if (kind === 'code') {
    return (
      <Scene tint={tint} C={C} styles={styles}>
        {/* Editor window */}
        <View style={[styles.editor, { backgroundColor: C.codeBg, borderColor: C.outline }]}>
          <View style={styles.editorDots}>
            <View style={[styles.dot, { backgroundColor: C.coral, borderColor: C.outline }]} />
            <View style={[styles.dot, { backgroundColor: C.yellow, borderColor: C.outline }]} />
            <View style={[styles.dot, { backgroundColor: C.mint, borderColor: C.outline }]} />
            <Text style={[styles.editorName, { color: C.navy }]}>main</Text>
          </View>
          <View style={styles.codeLines}>
            <View style={[styles.codeLine, { backgroundColor: C.primary }]} />
            <View style={[styles.codeLine, { backgroundColor: C.gold, width: '62%' }]} />
            <View style={[styles.codeLine, { backgroundColor: C.success, width: '44%' }]} />
          </View>
        </View>
        {/* Output chip */}
        <View style={[styles.outputChip, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Ionicons name="play" size={11} color={C.success} />
          <Text style={[styles.outputText, { color: C.navy }]}>output</Text>
        </View>
      </Scene>
    );
  }

  if (kind === 'finance') {
    return (
      <Scene tint={tint} C={C} styles={styles}>
        {/* Wallet card */}
        <View style={[styles.wallet, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <View style={[styles.walletSlot, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]} />
          <View style={styles.coinRow}>
            <View style={[styles.coin, { backgroundColor: C.yellow, borderColor: C.outline }]} />
            <View style={[styles.coin, { backgroundColor: C.yellow, borderColor: C.outline }]} />
            <View style={[styles.coin, { backgroundColor: C.yellow, borderColor: C.outline }]} />
          </View>
        </View>
        {/* Growth bars */}
        <View style={styles.barChart}>
          <View style={[styles.bar, { backgroundColor: C.mint, height: 18 }]} />
          <View style={[styles.bar, { backgroundColor: C.mint, height: 30 }]} />
          <View style={[styles.bar, { backgroundColor: C.success, height: 44 }]} />
        </View>
      </Scene>
    );
  }

  if (kind === 'business') {
    return (
      <Scene tint={tint} C={C} styles={styles}>
        {/* Storefront */}
        <View style={[styles.shop, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <View style={styles.awning}>
            <View style={[styles.awningStripe, { backgroundColor: C.primary }]} />
            <View style={[styles.awningStripe, { backgroundColor: C.surface }]} />
            <View style={[styles.awningStripe, { backgroundColor: C.primary }]} />
            <View style={[styles.awningStripe, { backgroundColor: C.surface }]} />
          </View>
          <View style={styles.shopFront}>
            <View style={[styles.shopWindow, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]} />
            <View style={[styles.shopDoor, { backgroundColor: C.lavender, borderColor: C.outline }]} />
          </View>
        </View>
        {/* Customer bubble */}
        <View style={[styles.chatBubble, { backgroundColor: C.yellow, borderColor: C.outline }]}>
          <Ionicons name="chatbubble-ellipses" size={13} color={C.navy} />
        </View>
      </Scene>
    );
  }

  if (kind === 'board') {
    return (
      <Scene tint={tint} C={C} styles={styles}>
        <View style={styles.kanbanRow}>
          {['To do', 'Doing', 'Done'].map((label, column) => (
            <View key={label} style={[styles.kanbanCol, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <Text style={[styles.kanbanLabel, { color: C.navy }]} numberOfLines={1}>
                {label}
              </Text>
              {[0, 1].slice(0, column === 2 ? 1 : 2).map((card) => (
                <View
                  key={card}
                  style={[styles.kanbanCard, { backgroundColor: column === 2 ? C.mint : C.background, borderColor: C.outline }]}
                />
              ))}
            </View>
          ))}
        </View>
      </Scene>
    );
  }

  if (kind === 'design') {
    return (
      <Scene tint={tint} C={C} styles={styles}>
        {/* Poster */}
        <View style={[styles.poster, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.posterA, { color: C.primary }]}>Aa</Text>
          <View style={[styles.posterLine, { backgroundColor: C.secondaryBlue }]} />
          <View style={[styles.posterLine, { backgroundColor: C.secondaryBlue, width: '55%' }]} />
        </View>
        {/* Palette */}
        <View style={styles.swatches}>
          <View style={[styles.swatch, { backgroundColor: C.primary, borderColor: C.outline }]} />
          <View style={[styles.swatch, { backgroundColor: C.coral, borderColor: C.outline }]} />
          <View style={[styles.swatch, { backgroundColor: C.yellow, borderColor: C.outline }]} />
          <View style={[styles.swatch, { backgroundColor: C.mint, borderColor: C.outline }]} />
        </View>
      </Scene>
    );
  }

  if (kind === 'photo') {
    return (
      <Scene tint={tint} C={C} styles={styles}>
        {/* Camera body */}
        <View style={[styles.camera, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <View style={[styles.cameraTop, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]} />
          <View style={styles.cameraBody}>
            <View style={[styles.lensOuter, { backgroundColor: C.lavender, borderColor: C.outline }]}>
              <View style={[styles.lensInner, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]} />
            </View>
            <View style={[styles.shutter, { backgroundColor: C.coral, borderColor: C.outline }]} />
          </View>
        </View>
        {/* Framing corners */}
        <View style={styles.frameCorners}>
          <View style={[styles.frameCorner, { borderTopWidth: 2.5, borderLeftWidth: 2.5, borderColor: C.outline }]} />
          <View style={[styles.frameCorner, { borderTopWidth: 2.5, borderRightWidth: 2.5, borderColor: C.outline }]} />
        </View>
      </Scene>
    );
  }

  if (kind === 'video') {
    return (
      <Scene tint={tint} C={C} styles={styles}>
        {/* Timeline with clips */}
        <View style={[styles.timeline, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <View style={[styles.clip, { backgroundColor: C.primary, flex: 2 }]} />
          <View style={[styles.clip, { backgroundColor: C.gold, flex: 3 }]} />
          <View style={[styles.clip, { backgroundColor: C.success, flex: 2 }]} />
          {/* Playhead */}
          <View style={[styles.playhead, { backgroundColor: C.coral }]} />
        </View>
        {/* Second track (audio) */}
        <View style={[styles.audioTrack, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
          <View style={[styles.audioWave, { backgroundColor: C.outline }]} />
          <View style={[styles.audioWave, { backgroundColor: C.outline, height: 8 }]} />
          <View style={[styles.audioWave, { backgroundColor: C.outline }]} />
          <View style={[styles.audioWave, { backgroundColor: C.outline, height: 8 }]} />
          <View style={[styles.audioWave, { backgroundColor: C.outline }]} />
        </View>
      </Scene>
    );
  }

  // voice: document + mic
  return (
    <Scene tint={tint} C={C} styles={styles}>
      {/* Document sheet */}
      <View style={[styles.doc, { backgroundColor: C.surface, borderColor: C.outline }]}>
        <View style={[styles.docLine, { backgroundColor: C.secondaryBlue, width: '72%' }]} />
        <View style={[styles.docLine, { backgroundColor: C.secondaryBlue }]} />
        <View style={[styles.docLine, { backgroundColor: C.secondaryBlue, width: '58%' }]} />
        <View style={[styles.docLine, { backgroundColor: C.secondaryBlue, width: '84%' }]} />
      </View>
      {/* Mic bubble */}
      <View style={[styles.micBubble, { backgroundColor: C.yellow, borderColor: C.outline }]}>
        <Ionicons name="mic" size={15} color={C.navy} />
      </View>
    </Scene>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    scene: {
      width: '100%',
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      gap: SPACING.sm,
      alignItems: 'center',
    },
    // --- code ---
    editor: {
      width: '100%',
      borderWidth: 2,
      borderRadius: RADIUS.md,
      overflow: 'hidden',
    },
    editorDots: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xs,
    },
    dot: {
      width: 9,
      height: 9,
      borderRadius: 999,
      borderWidth: 1.5,
    },
    editorName: {
      fontFamily: FONT.mono,
      fontSize: 9,
      marginLeft: 4,
      opacity: 0.7,
    },
    codeLines: {
      gap: 6,
      paddingHorizontal: SPACING.sm,
      paddingBottom: SPACING.sm,
    },
    codeLine: {
      width: '82%',
      height: 9,
      borderRadius: 5,
      opacity: 0.85,
    },
    outputChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 2,
      borderRadius: 999,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 4,
    },
    outputText: {
      fontFamily: FONT.mono,
      fontSize: 10,
    },
    // --- finance ---
    wallet: {
      width: 116,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.sm,
      paddingHorizontal: SPACING.sm,
      gap: 6,
    },
    walletSlot: {
      height: 12,
      borderRadius: 7,
      borderWidth: 2,
    },
    coinRow: {
      flexDirection: 'row',
      gap: 6,
    },
    coin: {
      width: 18,
      height: 18,
      borderRadius: 999,
      borderWidth: 2,
    },
    barChart: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
      height: 48,
    },
    bar: {
      width: 22,
      borderTopLeftRadius: 6,
      borderTopRightRadius: 6,
      borderWidth: 2,
      borderColor: C.outline,
    },
    // --- business ---
    shop: {
      width: 132,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      overflow: 'hidden',
    },
    awning: {
      flexDirection: 'row',
      height: 14,
      borderBottomWidth: 2,
      borderBottomColor: C.outline,
    },
    awningStripe: {
      flex: 1,
    },
    shopFront: {
      flexDirection: 'row',
      gap: 6,
      padding: SPACING.sm,
    },
    shopWindow: {
      flex: 2,
      height: 34,
      borderRadius: 6,
      borderWidth: 2,
    },
    shopDoor: {
      flex: 1,
      height: 34,
      borderTopLeftRadius: 6,
      borderTopRightRadius: 6,
      borderWidth: 2,
    },
    chatBubble: {
      width: 34,
      height: 34,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      transform: [{ translateX: 37 }, { translateY: -18 }],
    },
    // --- board ---
    kanbanRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      width: '100%',
    },
    kanbanCol: {
      flex: 1,
      minWidth: 0,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: 6,
      gap: 5,
      minHeight: 74,
    },
    kanbanLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 9.5,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      opacity: 0.7,
    },
    kanbanCard: {
      height: 16,
      borderRadius: 5,
      borderWidth: 1.5,
    },
    // --- design ---
    poster: {
      width: 108,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      padding: SPACING.sm,
      gap: 6,
      alignItems: 'flex-start',
    },
    posterA: {
      fontFamily: FONT.extrabold,
      fontSize: 22,
      lineHeight: 26,
    },
    posterLine: {
      height: 8,
      borderRadius: 4,
      width: '82%',
    },
    swatches: {
      flexDirection: 'row',
      gap: 7,
    },
    swatch: {
      width: 24,
      height: 24,
      borderRadius: 8,
      borderWidth: 2,
    },
    // --- photo ---
    camera: {
      width: 128,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      overflow: 'hidden',
    },
    cameraTop: {
      height: 10,
      width: 44,
      marginLeft: 10,
      borderLeftWidth: 2,
      borderRightWidth: 2,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      borderBottomWidth: 0,
      borderTopLeftRadius: 4,
      borderTopRightRadius: 4,
      borderBottomColor: 'transparent',
    },
    cameraBody: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: SPACING.sm,
      paddingBottom: SPACING.sm,
      paddingTop: 6,
    },
    lensOuter: {
      width: 44,
      height: 44,
      borderRadius: 999,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lensInner: {
      width: 22,
      height: 22,
      borderRadius: 999,
      borderWidth: 2,
    },
    shutter: {
      width: 16,
      height: 16,
      borderRadius: 5,
      borderWidth: 2,
    },
    frameCorners: {
      flexDirection: 'row',
      width: '100%',
      justifyContent: 'space-between',
      paddingHorizontal: SPACING.lg,
    },
    frameCorner: {
      width: 22,
      height: 22,
      opacity: 0.6,
    },
    // --- video ---
    timeline: {
      width: '100%',
      height: 40,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      flexDirection: 'row',
      gap: 3,
      padding: 4,
    },
    clip: {
      borderRadius: 6,
      opacity: 0.9,
    },
    playhead: {
      position: 'absolute',
      left: '55%',
      top: 1,
      bottom: 1,
      width: 3.5,
      borderRadius: 2,
    },
    audioTrack: {
      width: '100%',
      height: 22,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-evenly',
      paddingHorizontal: SPACING.md,
    },
    audioWave: {
      width: 3,
      height: 12,
      borderRadius: 2,
      opacity: 0.5,
    },
    // --- voice ---
    doc: {
      width: 118,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      padding: SPACING.sm,
      gap: 7,
    },
    docLine: {
      height: 7,
      borderRadius: 4,
    },
    micBubble: {
      width: 36,
      height: 36,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      transform: [{ translateX: 38 }, { translateY: -20 }],
    },
  });
