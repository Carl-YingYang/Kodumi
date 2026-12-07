# Kodumi — Player Course Experience & Learning Path Redesign — Implementation Report

Branch: `feature/game-master-account-system` · Scope: UI/UX redesign only, no backend changes.

## What screens were redesigned

1. **Course Library** (`src/app/(tabs)/courses.tsx`) — rebuilt as a virtualized `FlatList` with a compact header (time-aware greeting + REAL stat chips: total XP, day streak, active course count), a prominent **Continue Learning** section, a **My Learning / Explore** segmented control, an inline search field with a compact filter action, expandable course groups with real course counts, compact course tiles, redesigned rich cards for active courses, distinct empty/offline/error/skeleton states, and Recommended/A–Z sorting.
2. **Course Learning Path** (`src/app/course/[courseId].tsx`) — same progress, unlocking, exam and navigation logic as before, presented as a **learning trail**: unit banners ("Unit n · You are here"), rounded-square lesson waypoints connected by a dashed vertical rail, a pulsing dashed "UP NEXT" ring on the current lesson, diamond milestone markers for completed units, collapsible units (only the current unit starts expanded), collapsible "What you will learn", a skeleton shaped like the trail while custom courses resolve, and one-time scroll positioning to the current unit.

## Reusable components created (`src/components/courses/`)

`CourseLibraryHeader`, `ContinueLearningCard`, `CourseLibraryTabs`, `CourseSearchBar`, `CourseFilterSheet`, `CourseCategoryAccordion`, `CourseTile` (+ `CourseStatusBadge`, `CourseMiniRow`), `CourseCard`, `JoinedCourseCard`, `CourseListSkeleton` (+ `LearningPathSkeleton`), `CourseEmptyState`, `CourseOfflineNotice`, `LearningPathNode`, `LearningPathConnector` (rail segment inside the node), `LearningPathMilestone`, `LearningPathModule`, `LearningPathObjectives`, barrel `index.ts`.

Also:
- `src/features/learning/continueTarget.ts` — the async continue-target resolver extracted from `home.tsx` (Home now imports it; behavior identical, duplication removed).
- `src/features/learning/joinedCourses.ts` — added `loadJoinedCoursesWithStatus()` which reports whether the remote read failed; `loadJoinedCourses()` is kept as a thin wrapper with the exact previous contract.
- `src/components/cards/LessonNode.tsx` was **removed** — fully replaced by `LearningPathNode.tsx` (it had no other importers).

## Loading, refreshing and offline behavior

- The bundled catalog is synchronous, so Explore renders instantly; the only async read is the Game-course fetch (Supabase/RLS).
- **First load (signed-in):** skeleton placeholders shaped like the real library (group header + course rows) — never a full-screen spinner, never an empty state before loading completes.
- **Background refresh:** previously loaded Game courses stay visible; a small spinner appears next to the "From your Games" heading while syncing. The list is never cleared because a request started.
- **Failed refresh:** a subtle non-blocking `CourseOfflineNotice` with Retry appears in My Learning; saved courses (and the whole local catalog) remain usable. `failed` is only true for genuine signed-in read failures (guests / unconfigured Supabase / "no games" do not trigger it).
- **Empty vs loading vs offline vs error are separate UI states** with distinct copy and actions (`CourseEmptyState` variants `no-learning` / `no-results` / `no-catalog` / `offline`).

## How the expandable course organization works

- Groups are derived **only from real metadata** (`language`; empty language → "Other" group; no invented categories, no schema changes). Each accordion header shows a language icon, title, derived difficulty line, the actual matching course count and a rotating chevron; collapsed groups show only the header.
- While a search or filters are active, matching groups auto-expand so results are always visible; searching switches to a flat results view that ignores group collapse entirely — "matching courses must not disappear because their parent section was collapsed".
- Units on the learning path use the same accordion pattern (banner toggles; exam/jump-ahead actions remain available on the collapsed banner).
- Expansion uses RN `LayoutAnimation` (~150 ms, Android flag guarded) for subtle transitions; the current-lesson pulse is the only continuous animation.

## Existing functionality preserved

- Supabase auth, Game joining, `loadJoinedCourses()` contract, RLS behavior, lesson routes (`/lesson/[courseId]/[lessonId]`, `/exam/[examId]`), course IDs, catalog JSON, SQLite offline cache, `useResolvedCourse` stale-while-revalidate, lesson completion / tested-out / unlocking rules, module + course exam gating, Jump Ahead diagnostics, toasts, XP (real values only, no fabricated stats), bottom `NeoTabBar`, light/dark palettes and all neo-brutalist tokens (`Palette`, `neoShadow`, Nunito/JetBrains Mono).
- No database migrations, no Edge Function changes, no new dependencies, no route changes.
- Game Master web: only course-related UI was touched (catalog groups, My Courses action hierarchy + custom-course badge, CreateGame picker, GameDetail course zones); every handler, query and mutation is unchanged (`selectedCourses`, `toggleCourse`, `attach`, `detach`, `attachCustomCourse`, ConfirmDialog flows are byte-identical).

## Checks run

- `bunx tsc --noEmit` (mobile, strict): **0 errors**.
- `eslint src` (expo config): **0 problems**.
- `npx tsc --noEmit` (teacher-web): **0 errors**.
- Manual review pass on both screens for stale-closure safety (memoized `renderItem` uses absolute state setters only), row key stability, hook-order safety (all hooks run before early returns) and fresh-course edge cases (zero progress → "Start course", 100% → "Review").
- No emulator/device run was available in this environment, so no on-device interaction screenshots are included (see limitations).

## Known limitations

1. No screenshots: the sandbox has no Android emulator/device; Expo web export was not exercised to avoid presenting an untested render as "verified".
2. Catalog `CatalogEntry` has no lesson-count field; planned ("Coming soon") courses therefore show difficulty + language only (real fields), while available courses show their real lesson count.
3. Custom-course progress in the Continue card intentionally hides the percent bar when lesson totals are still loading (async custom-course content) — XP and next lesson still show; nothing is fabricated.
4. Grouping is by language (the only reliable real metadata). The group model is one mapping (`LANGUAGE_ICONS` + group builder) so a future `category` field can replace it without UI changes.
5. Deleted file note for ZIP consumers: `src/components/cards/LessonNode.tsx` must be removed when applying the delta ZIP (it is replaced by `src/components/courses/LearningPathNode.tsx`).
