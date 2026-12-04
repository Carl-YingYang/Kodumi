import { Redirect } from 'expo-router';

import { useAppState } from '@/state/AppStateProvider';

/**
 * Entry route: brand-new devices (and existing installs that have not seen
 * the landing tutorial yet) go through the tutorial once; everyone else goes
 * straight to the dashboard tab. The root navigator only renders this once
 * the database state is ready, so `state` is non-null in practice.
 */
export default function Index() {
  const { state } = useAppState();
  if (!state) return null;
  return <Redirect href={state.tutorialDone ? '/(tabs)/home' : '/tutorial'} />;
}
