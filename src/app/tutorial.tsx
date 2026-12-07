import { useCallback } from 'react';
import { useRouter } from 'expo-router';

import { LandingTutorial } from '@/components/onboarding/LandingTutorial';
import { useAppState } from '@/state/AppStateProvider';

/**
 * First-launch landing tutorial route. Finishing (or skipping) marks the
 * tutorial as done for this device and lands the learner on the Courses tab
 * to pick their first course. The Settings screen re-opens the same flow in
 * 'replay' mode.
 */
export default function TutorialScreen() {
  const router = useRouter();
  const { actions } = useAppState();

  const finish = useCallback(async () => {
    await actions.completeTutorial();
    router.replace('/(tabs)/courses');
  }, [actions, router]);

  return <LandingTutorial mode="first" onFinish={finish} />;
}
