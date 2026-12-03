import { Redirect } from 'expo-router';

/** Entry route: send everyone straight to the dashboard tab. */
export default function Index() {
  return <Redirect href="/(tabs)/home" />;
}
