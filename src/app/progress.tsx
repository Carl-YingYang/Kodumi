import { Redirect } from 'expo-router';

/**
 * The Progress tab was replaced by the Market tab; per-course progress now
 * lives in the Profile sheet. This route only exists so old deep links to
 * /progress land somewhere sensible instead of 404-ing.
 */
export default function ProgressRedirect() {
  return <Redirect href="/market" />;
}
