import { getSupabaseClient } from '@/service/supabaseClient';

/**
 * Courses the signed-in Player can study because a Game Master assigned them
 * to a class the learner joined:
 *
 *   game_members (own rows, RLS) -> game ids
 *     -> game_courses  + courses          (bundled catalog courses)
 *     -> game_custom_courses + custom_courses (Game Master authored courses)
 *
 * Everything is read through Row Level Security, so this helper returns an
 * empty list for guests, offline devices or any read error - the sections
 * that use it simply hide instead of breaking the offline-first promise.
 */

export interface JoinedCourse {
  courseId: string;
  title: string;
  description: string;
  language: string;
  difficulty: string;
  lessonCount: number;
  /** 'catalog' = bundled course assigned via game_courses; 'custom' = dashboard course. */
  type: 'catalog' | 'custom';
  /** Name of the class the course came from. */
  gameName: string;
  gameId: string;
}

interface CatalogRow {
  id: string;
  title: string;
  description: string | null;
  language: string;
  difficulty: string;
  lesson_count: number | null;
}

type CustomRow = CatalogRow;

/** Groups joined courses by the Game they belong to (insertion order kept). */
export function groupByGame(courses: JoinedCourse[]): Map<string, { gameName: string; courses: JoinedCourse[] }> {
  const groups = new Map<string, { gameName: string; courses: JoinedCourse[] }>();
  for (const course of courses) {
    const group = groups.get(course.gameId);
    if (group) {
      group.courses.push(course);
    } else {
      groups.set(course.gameId, { gameName: course.gameName, courses: [course] });
    }
  }
  return groups;
}

/**
 * Loads every course assigned to the classes the current learner joined.
 * Signed-out, unconfigured or offline -> [] (never throws).
 */
export async function loadJoinedCourses(): Promise<JoinedCourse[]> {
  return (await loadJoinedCoursesWithStatus()).courses;
}

/**
 * Same read as loadJoinedCourses, but also reports whether the remote read
 * actually failed (offline, RLS denial, malformed payload). Lets screens keep
 * previously loaded courses visible while showing a subtle retry notice
 * instead of silently hiding the section.
 *
 * `failed` is only true for genuine signed-in read failures; guests, missing
 * Supabase configuration and "no joined games" report failed: false.
 */
export async function loadJoinedCoursesWithStatus(): Promise<{ courses: JoinedCourse[]; failed: boolean }> {
  try {
    const client = getSupabaseClient();
    if (!client) return { courses: [], failed: false };

    // Local session read (no broad network dependency); guests get null.
    const {
      data: { session },
    } = await client.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return { courses: [], failed: false };

    // 1. Games the Player is an active member of.
    const { data: memberRows, error: memberError } = await client
      .from('game_members')
      .select('game_id')
      .eq('player_id', userId)
      .eq('status', 'active');
    if (memberError || !memberRows) return { courses: [], failed: true };
    const gameIds = Array.from(new Set(memberRows.map((row) => row.game_id)));
    if (gameIds.length === 0) return { courses: [], failed: false };

    // 2. Game names (fetched separately - keeps the joins simple and explicit).
    const { data: gameRows, error: gameError } = await client
      .from('games')
      .select('id, name')
      .in('id', gameIds);
    if (gameError || !gameRows) return { courses: [], failed: true };
    const gameNames = new Map(gameRows.map((row) => [row.id, row.name]));

    // 3. Bundled catalog courses assigned to those classes.
    const { data: gameCourseRows, error: gameCourseError } = await client
      .from('game_courses')
      .select('course_id, game_id')
      .in('game_id', gameIds);
    if (gameCourseError || !gameCourseRows) return { courses: [], failed: true };
    const catalogIds = Array.from(new Set(gameCourseRows.map((row) => row.course_id)));

    const catalogById = new Map<string, CatalogRow>();
    if (catalogIds.length > 0) {
      const { data: catalogRows, error: catalogError } = await client
        .from('courses')
        .select('id, title, description, language, difficulty, lesson_count')
        .in('id', catalogIds)
        .eq('is_available', true);
      if (catalogError) return { courses: [], failed: true };
      for (const row of (catalogRows ?? []) as CatalogRow[]) {
        catalogById.set(row.id, row);
      }
    }

    // 4. Custom courses assigned to those classes.
    const { data: customLinkRows, error: customLinkError } = await client
      .from('game_custom_courses')
      .select('custom_course_id, game_id')
      .in('game_id', gameIds);
    if (customLinkError || !customLinkRows) return { courses: [], failed: true };
    const customIds = Array.from(new Set(customLinkRows.map((row) => row.custom_course_id)));

    const customById = new Map<string, CustomRow>();
    if (customIds.length > 0) {
      const { data: customRows, error: customError } = await client
        .from('custom_courses')
        .select('id, title, description, language, difficulty, lesson_count')
        .in('id', customIds);
      if (customError) return { courses: [], failed: true };
      for (const row of (customRows ?? []) as CustomRow[]) {
        customById.set(row.id, row);
      }
    }

    // 5. Map to JoinedCourse, deduped per course id (a course may be assigned
    //    by several games; the first game wins so the library stays clean).
    const seen = new Set<string>();
    const result: JoinedCourse[] = [];

    for (const link of gameCourseRows) {
      const meta = catalogById.get(link.course_id);
      if (!meta || seen.has(meta.id)) continue;
      seen.add(meta.id);
      result.push({
        courseId: meta.id,
        title: meta.title,
        description: meta.description ?? '',
        language: meta.language,
        difficulty: meta.difficulty,
        lessonCount: meta.lesson_count ?? 0,
        type: 'catalog',
        gameName: gameNames.get(link.game_id) ?? 'Your class',
        gameId: link.game_id,
      });
    }

    for (const link of customLinkRows) {
      const meta = customById.get(link.custom_course_id);
      if (!meta || seen.has(meta.id)) continue;
      seen.add(meta.id);
      result.push({
        courseId: meta.id,
        title: meta.title,
        description: meta.description ?? '',
        language: meta.language,
        difficulty: meta.difficulty,
        lessonCount: meta.lesson_count ?? 0,
        type: 'custom',
        gameName: gameNames.get(link.game_id) ?? 'Your class',
        gameId: link.game_id,
      });
    }

    return { courses: result, failed: false };
  } catch {
    // Offline, RLS denial, malformed payload - the sections just hide.
    return { courses: [], failed: true };
  }
}
