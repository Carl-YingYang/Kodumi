import { Navigate } from 'react-router-dom';

/**
 * Legacy route: /my-courses was merged into /courses ("Your courses" tab).
 * App.tsx still lazy-loads this file for the /my-courses route, so it stays
 * as a permanent redirect instead of a duplicated page - every custom-course
 * action (create, edit, export, add to class, delete) now lives in
 * CoursesPage.
 */
export default function MyCoursesPage() {
  return <Navigate to="/courses" replace />;
}
