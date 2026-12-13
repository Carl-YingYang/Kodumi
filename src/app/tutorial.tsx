import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';

import { LandingTutorial } from '@/components/onboarding/LandingTutorial';
import { SetupFlow } from '@/components/onboarding/SetupFlow';
import { LoadingView } from '@/components/ui/primitives';
import { COURSE_OUTLINES } from '@/features/learning/courseRegistry';
import {
  addEnrolledCourse,
  scopeForUser,
  saveActiveCourseId,
} from '@/features/learning/activeCourse';
import {
  goalXpFromMinutes,
  recommendFirstCourse,
} from '@/features/onboarding/recommender';
import { loadSetupAnswers, saveSetupAnswers } from '@/features/onboarding/setupProfile';
import { useAppState } from '@/state/AppStateProvider';
import { useAuth } from '@/state/AuthProvider';

/** First lesson id of a course from the lightweight outlines (no content load). */
function firstLessonIdFor(courseId: string): string | null {
  const outline = COURSE_OUTLINES[courseId];
  return outline?.modules[0]?.lessons[0] ?? null;
}

/**
 * First-launch flow: the 3-question setup (skippable, back-able, under 30
 * seconds) personalizes the daily goal and the first course, then a 3-slide
 * intro ends with "Start your first lesson" - dropping the learner straight
 * into their recommended lesson 1. Skipping at any point lands on the
 * dashboard exactly as before. The Settings replay keeps its original
 * behavior (no setup, closes back to the app).
 */
export default function TutorialScreen() {
  const router = useRouter();
  const { actions } = useAppState();
  const { user } = useAuth();
  // 'loading' = probing stored answers; 'setup' = the 3 questions;
  // 'slides' = the 3-slide intro (final CTA starts the first lesson).
  const [phase, setPhase] = useState<'loading' | 'setup' | 'slides'>('loading');
  const [setupDone, setSetupDone] = useState(false);
  /** Course picked by the setup (null = skipped / previously set up). */
  const [recommendedCourse, setRecommendedCourse] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await loadSetupAnswers(user?.id ?? null);
      if (cancelled) return;
      setSetupDone(stored !== null);
      setPhase(stored !== null ? 'slides' : 'setup');
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  /** Applies the setup answers: goal XP + first course + enrollment. */
  async function applySetup(answers: {
    interest: 'money' | 'business' | 'creative' | 'tech-ai' | 'coding';
    minutesPerDay: 5 | 10 | 15;
    level: 'brand-new' | 'some-experience';
  }) {
    const courseId = recommendFirstCourse(answers.interest, answers.level);
    const scope = scopeForUser(user?.id ?? null);
    try {
      await saveSetupAnswers(user?.id ?? null, answers);
      await actions.changeDailyGoal(goalXpFromMinutes(answers.minutesPerDay));
      await saveActiveCourseId(scope, courseId);
      await addEnrolledCourse(scope, courseId);
      setSetupDone(true);
    } catch {
      // Setup personalization is best-effort: the intro always continues.
    }
    setRecommendedCourse(courseId);
    setPhase('slides');
  }

  const finish = useCallback(async () => {
    await actions.completeTutorial();
    router.replace('/(tabs)/home');
  }, [actions, router]);

  /** Final CTA: straight into the recommended first lesson. */
  async function startFirstLesson() {
    await actions.completeTutorial();
    const lessonId = recommendedCourse ? firstLessonIdFor(recommendedCourse) : null;
    if (recommendedCourse && lessonId) {
      router.replace({
        pathname: '/lesson/[courseId]/[lessonId]',
        params: { courseId: recommendedCourse, lessonId },
      });
      return;
    }
    router.replace('/(tabs)/home');
  }

  if (phase === 'loading') {
    return <LoadingView label="Getting things ready..." />;
  }

  if (phase === 'setup') {
    return <SetupFlow onDone={applySetup} onSkip={() => setPhase('slides')} />;
  }

  // The final CTA is offered only when the learner completed the setup AND
  // the recommended course resolves to a playable first lesson.
  const lessonId = recommendedCourse ? firstLessonIdFor(recommendedCourse) : null;
  const canStartLesson = setupDone && recommendedCourse !== null && lessonId !== null;

  return (
    <LandingTutorial
      mode="first"
      onFinish={() => void finish()}
      finalLabel={canStartLesson ? 'Start your first lesson' : undefined}
      onFinal={canStartLesson ? () => void startFirstLesson() : undefined}
    />
  );
}
