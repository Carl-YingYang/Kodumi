import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  ReduceMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { CompanionMascot, type MascotState } from '@/components/characters/CompanionMascot';
import { Chip } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, accentBg, type Palette } from "@/constants/theme";
import { useAudio } from '@/features/audio/AudioProvider';
import { useThemeColors } from '@/state/ThemeProvider';

export interface LandingTutorialProps {
  /**
   * 'first' = shown before the dashboard for brand-new users (Skip still
   * marks it done so it never blocks again). 'replay' = opened from Settings;
   * closing never changes the stored flag.
   */
  mode: 'first' | 'replay';
  /** Called when the learner finishes, skips or closes the tutorial. */
  onFinish: () => void;
  /**
   * Optional final CTA override (first-run personalization): when set, the
   * last slide's primary button uses this label and handler - e.g. dropping
   * the learner straight into their recommended first lesson.
   */
  finalLabel?: string;
  onFinal?: () => void;
}

interface Slide {
  key: string;
  /** Key into accentBg(C). */
  accent: 'blue' | 'lavender' | 'mint' | 'yellow' | 'coral';
  title: string;
  body: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Mascot frame to show instead of the icon (Kodumi - nothing is equipped yet). */
  mascot?: MascotState;
  bullets?: string[];
}

// THREE slides max (fast intro after the 3-question setup): what the app is,
// how a lesson feels, and the streak/companion hook. Everything else is
// learned by doing.
const SLIDES: Slide[] = [
  {
    key: 'welcome',
    accent: 'blue',
    title: 'Welcome to Kodumi!',
    body: 'Tiny lessons on your phone - 100% offline, no account needed.',
    mascot: 'idle',
  },
  {
    key: 'learn',
    accent: 'mint',
    title: 'Tap, learn, repeat',
    body: 'One small card, a few quick exercises, instant feedback. Lessons take 4-6 minutes.',
    icon: 'bulb',
    bullets: ['Tap answers - no typing needed', 'Wrong answers? Fix them at the end'],
  },
  {
    key: 'streak',
    accent: 'yellow',
    title: 'Keep the streak alive',
    body: 'Hit your daily goal, grow your streak, and your pixel companion celebrates with you.',
    icon: 'flame',
    bullets: ['Streaks reward daily learning', 'Companions join every lesson'],
  },
];

/**
 * Landing tutorial shown before the main app for first-time users, and
 * replayable from Settings. Tap-driven (Back / Next / Skip), no swiping
 * required, respects reduced-motion and works in light and dark mode.
 */
export function LandingTutorial({ mode, onFinish, finalLabel, onFinal }: LandingTutorialProps) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const { playSfx } = useAudio();
  const [page, setPage] = useState(0);
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);
  const last = SLIDES.length - 1;

  const finish = useCallback(() => {
    playSfx('lesson_complete');
    onFinish();
  }, [onFinish, playSfx]);

  const goNext = useCallback(() => {
    playSfx('tap');
    if (page >= last) {
      // First-run personalization: the final CTA drops the learner straight
      // into their recommended first lesson instead of the dashboard.
      if (finalLabel && onFinal) {
        onFinal();
        return;
      }
      finish();
    } else {
      setPage((p) => Math.min(last, p + 1));
    }
  }, [page, last, finish, playSfx, finalLabel, onFinal]);

  const goBack = useCallback(() => {
    playSfx('tap');
    setPage((p) => Math.max(0, p - 1));
  }, [playSfx]);

  // Android hardware back: step back a slide, and from the first slide it
  // closes the tutorial so nobody gets trapped in the flow.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (page > 0) {
        setPage(page - 1);
        return true;
      }
      finish();
      return true;
    });
    return () => sub.remove();
  }, [page, finish]);

  const slide = SLIDES[page];
  const isLast = page >= last;

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: C.background,
          paddingTop: insets.top + SPACING.md,
          paddingBottom: insets.bottom + SPACING.lg,
        },
      ]}
    >
      {/* Header: context chip + skip/close, never blocks the learner */}
      <View style={styles.header}>
        <Chip
          label={mode === 'first' ? 'Getting started' : 'Tutorial replay'}
          icon="sparkles"
          bg={C.secondaryBlue}
        />
        <Pressable
          onPress={finish}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={mode === 'first' ? 'Skip tutorial' : 'Close tutorial'}
          style={({ pressed }) => [styles.skipButton, pressed && styles.skipPressed]}
        >
          <Text style={[styles.skipText, { color: C.primary }]}>
            {mode === 'first' ? 'Skip' : 'Close'}
          </Text>
        </Pressable>
      </View>

      {/* Slide content, one page at a time */}
      <ScrollView
        contentContainerStyle={styles.slideScroll}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <Animated.View
          key={slide.key}
          entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)}
          style={styles.slideBody}
        >
          <View
            style={[
              styles.stage,
              { backgroundColor: accents[slide.accent] ?? C.secondaryBlue, borderColor: C.outline },
            ]}
          >
            {slide.mascot ? (
              /* Onboarding runs before any companion is equipped: Kodumi (the
                 starter) is pinned here via the explicit id. */
              <CompanionMascot companionId="kodumi" state={slide.mascot} size={128} animate={slide.mascot === 'idle'} />
            ) : (
              <View style={[styles.iconCircle, { backgroundColor: C.surface, borderColor: C.outline }]}>
                <Ionicons name={slide.icon ?? 'book'} size={38} color={C.navy} />
              </View>
            )}
          </View>

          <Text style={[styles.title, { color: C.navy }]}>{slide.title}</Text>
          <Text style={[styles.body, { color: C.textMuted }]}>{slide.body}</Text>

          {slide.bullets ? (
            <View style={styles.bullets}>
              {slide.bullets.map((line) => (
                <View key={line} style={styles.bulletRow}>
                  <Ionicons name="checkmark-circle" size={15} color={C.success} />
                  <Text style={[styles.bulletText, { color: C.navy }]}>{line}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </Animated.View>
      </ScrollView>

      {/* Page dots */}
      <View
        style={styles.dotsRow}
        accessibilityLabel={`Tutorial page ${page + 1} of ${SLIDES.length}`}
      >
        {SLIDES.map((s, index) => (
          <View
            key={s.key}
            style={[
              styles.dot,
              index === page && styles.dotActive,
              {
                backgroundColor: index === page ? C.primary : C.textFaint,
                borderColor: C.outline,
              },
            ]}
          />
        ))}
      </View>

      {/* Controls: Back (when possible) + Next / Start learning */}
      <View style={styles.controls}>
        {page > 0 ? (
          <NeoButton
            label="Back"
            icon="chevron-back"
            variant="secondary"
            size="md"
            onPress={goBack}
            style={{ flex: 1 }}
          />
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <NeoButton
          label={
            isLast
              ? finalLabel && mode === 'first'
                ? finalLabel
                : mode === 'first'
                  ? 'Start learning'
                  : 'Done'
              : 'Next'
          }
          icon={isLast && finalLabel && mode === 'first' ? 'play' : isLast ? 'rocket' : 'chevron-forward'}
          size="md"
          onPress={goNext}
          style={{ flex: 2 }}
        />
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 40,
    },
    skipButton: {
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: RADIUS.sm,
      minHeight: 40,
      justifyContent: 'center',
    },
    skipPressed: {
      backgroundColor: C.secondaryBlue,
    },
    skipText: {
      fontFamily: FONT.bold,
      fontSize: 14,
    },
    slideScroll: {
      flexGrow: 1,
      justifyContent: 'center',
    },
    slideBody: {
      gap: SPACING.lg,
      alignItems: 'center',
    },
    stage: {
      width: 252,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: RADIUS.xl,
      borderWidth: 2.5,
      paddingVertical: SPACING.xl,
      paddingHorizontal: SPACING.xl,
    },
    iconCircle: {
      width: 92,
      height: 92,
      borderRadius: 26,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 25,
      textAlign: 'center',
    },
    body: {
      fontFamily: FONT.regular,
      fontSize: 15,
      lineHeight: 22,
      textAlign: 'center',
      paddingHorizontal: SPACING.sm,
    },
    bullets: {
      alignSelf: 'stretch',
      gap: SPACING.sm,
      marginTop: SPACING.xs,
    },
    bulletRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: C.surface,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.md,
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.md,
    },
    bulletText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      flex: 1,
    },
    dotsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      minHeight: 16,
    },
    dot: {
      width: 9,
      height: 9,
      borderRadius: 5,
      borderWidth: 2,
    },
    dotActive: {
      width: 24,
      borderRadius: 6,
    },
    controls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      minHeight: 48,
    },
  });
