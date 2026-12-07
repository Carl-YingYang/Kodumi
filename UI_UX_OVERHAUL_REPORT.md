# Kodumi UI/UX Overhaul Report

Branch: `feature/ui-ux-overhaul` (branched from `feature/game-master-account-system` at `5ff7d1c`).
Scope kept: UI, UX, copy and client-side loading/performance only. `supabase/` untouched; no schema,
identifier, learning-rule, join-code or sync changes. No new runtime dependencies on either platform.

Commits (in order):
1. `feat(design-system): semantic token theme + shared component set` (mobile foundation)
2. `feat(mobile): learner-first navigation, Home, Courses, lesson, settings`
3. `feat(mobile): subject-neutral vocabulary, 3-page tutorial, cleanup + perf`
4. `feat(web): shared design tokens (clean modern system, both themes)`
5. `feat(web): learner-word pages, 4-item nav, class detail tabs, caching, splitting`
6. `refactor(mobile): migrate all call sites off migration shims, delete Neo* primitives`

---

## 1. Design system (both platforms, same token names/values)

| Token | Light | Dark |
|---|---|---|
| bg | #F6F7F9 | #0F1115 |
| surface | #FFFFFF | #171A20 |
| surfaceAlt | #EEF0F4 | #1E222A |
| border | #E1E4EA | #2B303B |
| text | #14181F | #E9ECF1 |
| textMuted | #4B5565 | #A0A8B8 |
| textFaint | #6B7587 | #7A8294 |
| primary | #2D5BFF | #6C93FF |
| primaryPressed | #2349D6 | #5A82F2 |
| onPrimary | #FFFFFF | #0B0F1A |
| primarySoft | #E8EEFF | #1B2745 |
| success/successSoft | #1F8A4C / #E3F5EA | #4CC38A / #142A20 |
| warning/warningSoft | #B7791F / #FFF3DB | #E3B04B / #2B2412 |
| danger/dangerSoft | #C93B3B / #FDE8E8 | #F07A7A / #2E1A1B |
| codeBg | #F0F2F6 | #0B0D11 |

- Mobile `src/constants/theme.ts` rewritten to exactly these tokens. Dark mode is neutral charcoal
  with one blue accent; no purple/indigo/lavender/pink/coral tints; no glowing borders; the legacy
  decorative keys (lavender, mint, yellow, coral, navy, secondaryBlue, gold, lockedBg, shadow) are
  gone from components. Course/category tints are a fixed set of 6 muted hues used only as small
  icon backgrounds (`categoryTint`/`IconTile`); legacy accent names (blue/lavender/mint/yellow/coral)
  map onto them.
- Typography: Nunito 400/600/700 only (800 dropped everywhere, font no longer loaded);
  JetBrains Mono only for code. Scale: title 24/30, heading 18/24, body 15/22, caption 13/18,
  button 16. Web uses the system UI font stack (Google Fonts `<link>` removed from index.html).
- Shape: 4pt grid, screen padding 16, card radius 14, button radius 12, 1px/hairline borders,
  subtle shadow in light mode only, none in dark.
- Touch targets >= 44 (primary buttons 52 on mobile); visible 2px focus rings on web; hover /
  pressed / disabled / loading states on every interactive component; motion 120-200ms ease-out;
  the only continuous animation is the skeleton pulse, disabled under reduced-motion.
- Shared component set, mobile (`src/components/ui/core.tsx`): Screen, Header, IconButton, Card,
  Badge (state tones only), IconTile, SectionHeader/SectionTitle, Button (primary/secondary/ghost/
  danger + loading), ListRow, SegmentedControl, ProgressBar, Skeleton, EmptyState, FormField,
  BottomSheet, TextField/FieldLabel, Slider, StatTile, LoadingView, `friendlyError()`. The old
  `NeoCard/NeoButton/Chip/NeoInput/NeoSlider` primitives are deleted; every screen uses the core
  set. Toast, ConfirmDialog, CodeBlock, FeedbackFooter, ChoiceOption restyled in place.
- Web: `teacher-web/src/styles.css` variables are the same tokens (canonical names + legacy aliases
  so all existing class-based styles render correctly); `.neo-card`, `.btn*`, `.icon-btn` restyled
  to the clean system (1px borders, radius 14/12, no hard offset shadows, `.btn-danger` added).
  Light/dark via `prefers-color-scheme` + manual 3-way toggle (persisted, no-flash inline script kept).

## 2. Mobile app (Expo)

### Navigation
- Four tabs: Home, Courses, Progress, Companions. The former Game Master tab (`gamemaster.tsx`,
  deleted) became the stack screen `src/app/classes.tsx` keeping ALL functionality: join by invite
  code (manual + deep link `kodumi://join?code=`), discover public classes (paginated, debounced
  search), joined-classes list, welcome dialog. Entry point is a "Classes" button in the Courses
  header; guests get a short sign-in prompt, not a dead end. `game/[gameId]` and `discover/[gameId]`
  routes unchanged.
- Persistent header removed; XP/streak appear once on Home.

### Home
- One-line greeting + settings button (fixes the old title/tagline/chip squeeze - there is no tagline
  anymore). ONE continue card (course, next lesson, unit, progress, 52px Continue button) with the
  companion reacting beside it; if nothing is started, "Choose your first course" -> Courses
  (`resolveContinueTarget` no longer falls back to Python; `isCourseStarted()` filters the permanent
  seed row). Below: single compact row (daily goal %, day streak, total XP), "Your courses"
  (started/joined only, max 3, "See all"), and "Due soon" (top 3 open class assignments with relative
  due dates; fetched only for signed-in learners; hidden when empty; skeleton while loading).
- Removed: mascot hero card with daily tips, duplicate "Today's quest" card, "Discover courses" tint
  card, latest-achievement card, theme-toggle button (Settings owns appearance).

### Courses
- Segmented "My learning | Explore" (auto-derived, manual switch sticks). My learning = class courses
  + started catalog courses. Explore groups by the new `category` field, falling back to language,
  then "Other". Rows: icon tile, title, one-line description, progress bar or "Start" badge.
- No "coming soon/planned" entries (JavaScript Basics and SQL Fundamentals removed from
  `data/courses/catalog.json`). Search only when > 8 courses; level filter as a BottomSheet only when
  there is something to filter. FlatList tuned (initialNumToRender 8, windowSize 7). The old
  16-file `components/courses` library set is now unused by the tab (files remain only where still
  referenced: course path, offline notice, empty state); its pastel-chip look is gone via the token
  migration.

### Course path (`course/[courseId]`)
- Quieter trail kept: accent header, progress summary (completed / skipped ahead / lessons, % bar,
  course XP, final-test question count), "Start course"/"Continue: …" button. Units collapsible with
  clear lesson states (done / next / available / locked), "Skip ahead" and "Unit test" secondary
  actions, objectives collapsed by default. Final test card relabeled ("Final test", "Take/Retake
  final test"). Toasts are plain ("Finish every lesson in this unit first.").

### Lesson
- Intro: compact - title, subtitle, intro card with "Read more" collapse (>280 chars), code/output
  blocks only when the content has code, objectives card, one line "N questions · about X min", Start
  button pinned at the bottom (never covered by the keyboard scroll). Removed: quest-meta card,
  first-attempt-XP paragraph, "Your quest" chips, replay-hint paragraph, "This snippet has a bug on
  purpose" chip.
- Question screen: header is close (X) + progress bar only. No per-question XP/"Mastered - 0 XP"
  chips; no visible "Question n of m" (kept as accessibilityLabel on the close button). Close and
  hardware back always ask "Quit lesson? Your progress is saved." Feedback stays a bottom panel
  (never covers the answer) with one-line result, correct answer, explanation behind "Why?".
- Review mistakes: same layout, labelled "Review mistakes"; "Skip for now" appears from round 2 and
  goes straight to results (completion/XP already recorded; corrections simply not recorded -
  identical XP/progress logic).
- Results: one calm screen - companion celebration, "Lesson complete!", big "+N XP", streak line,
  two inline stats (accuracy, time), primary "Continue". "XP details" and "Review answers" are
  collapsed sections; new achievements/companions are dismissible cards shown only when earned.
  Removed: chip stack, XP-breakdown card, module-progress card, "Back to course path"+"Dashboard"
  double CTA.

### Exam screens (`exam/[examId]`)
- Vocabulary only (Unit test / Final test / Skip ahead; "What it covers" instead of "Coverage
  blueprint"; plainer pass/skip explanations) plus token restyle. Flow, timers, flagging,
  randomization, scoring and confirmation dialogs untouched.

### Progress
- "Your progress", stat tiles (Total XP / Day streak / Lessons / Achievements), 7-day chart
  (simplified legend), per-course progress rows, recent activity with "Unit test/Final test/Skip
  ahead" labels, achievements grid keeping the in-card measured width (the documented misalignment
  fix is preserved); locked achievements muted with short requirement lines.

### Companions
- Equipped summary + grid + details modal, trimmed copy ("Your chosen friend appears in lessons and
  celebrations.", "Keep learning to meet them all.").

### Settings
- Grouped rows instead of card stacks: Account (guest -> "Sign in or create account"; signed in ->
  name + email, quiet backup status "All progress is backed up" / "Backing up N items..." with
  "Back up now" only when pending, Sign out with a plain confirmation stating progress stays on the
  device), Appearance (Light/Dark/System buttons, no status chip), Sound (Music and Sound effects
  switches with one volume slider each - "Master mute" and the "Preview effects" button panel are
  removed), Daily goal (20/30/50/75/100), Help (Replay tutorial), Data (Reset progress, destructive
  with confirmation), About (name + version only).
- REMOVED: the "Become a Game Master" card, its confirm/success dialogs and the `upgradeToGameMaster`
  handler + service function (grep-verified: no remaining usages). Instructors who open the app get
  the normal learner experience. The separate "Progress sync" card and "Last sync" timestamps are
  removed (moved to the quiet Account row).

### Auth + tutorial
- Sign in / Create account / Forgot password: single-column forms with visible labels inside the
  field, show/hide password, inline errors, friendly mapped errors, "Continue as guest" path kept via
  the guest footnote. Copy is account/class-based, no Games/quests wording.
- Tutorial: 3 subject-neutral pages (Welcome / Learn by doing / Keep it going), skippable, ends with
  "Choose your first course" which lands on the Courses tab. No coding mentions.

### Subject-agnostic catalog
- `CatalogEntry` gained optional `category`; catalog ships `Technology` for both courses with
  subject-neutral descriptions. Registry stays ready for new courses (loader map + catalog entry).

## 3. Instructor web (`teacher-web/`)

### Shell
- Four nav items: Home, Classes, Courses, Account (sidebar desktop / bottom bar phones). Brand:
  "Kodumi for Instructors". Footer sentence deleted; theme toggle moved to Account (Layout's lossy
  binary toggle removed). Every page is `React.lazy` + `Suspense` with a clean page skeleton.
- `/players` and `/assignments` redirect Home (per-class tabs own that data); `/players/:id` learner
  detail stays reachable; `/my-courses` redirects to `/courses`. Loading copy: "Signing you in..." /
  "Checking your account...". Auth pages are single centered cards with plain copy; UpgradePage is
  one sentence + "Use this account as an instructor" (flow and fail-closed gate untouched).

### Home
- Greeting + three compact numbers (Classes, Learners, Due this week) + "Needs attention" (overdue
  published assignments, non-open classes; hidden when empty) + "Your classes" cards (learners count,
  status only when not Open, Open button) + first-run 3-step checklist that ticks from real data.
  REMOVED: `teacher-summary` Edge Function call, lesson/exam attempt-count queries, recent-activity
  lists, per-course accuracy wall, footnotes, manual Refresh button, the 7-tile double stat grid.

### Classes + new class
- Card grid; search only > 8; status labels Open / Joining closed / Draft / Archived. New class is
  one page with three sections (Name / Courses / Access) and description + max learners under
  "More options"; one Create button; visibility values stay `public`/`private` ("Anyone can find this
  class" / "Only with code"). Placeholder "Spring Coding League" -> "Accounting 101".

### Class detail (5 tabs; Join Code merged into Overview; `?tab=` keys `overview|learners|assignments|courses|settings`, legacy `roster`/`joincode` redirect)
- Overview: big invite card (mono code, Copy, "New code", "Turn off code" with plain confirms), class
  status control Open / Close joining / Archive with one-line consequences (same `updateGame`
  statuses), three real numbers, created/updated/max learners/access cells. No duplicate quick stats.
- Learners: whole-list sort (Name/Progress/Last active/XP) - fixes the old page-local 10-row sort;
  search only > 8; relative last active ("2 days ago"); attention dot only when inactive 7+ days
  (icon + label, not color alone); remove with plain confirmation. Data from `listActiveMembers` +
  existing `gm_player_rollups` RPC; honest "--" when a rollup is unavailable.
- Assignments: rows show course + target TITLES (catalog via generated outlines, custom via
  `getCustomCourse`), never ids; create modal: Title -> Course -> Unit -> Target cascading pickers
  (unit lessons + "{unit} test" + "Final test"), due presets (Tomorrow / In 1 week / Pick a date),
  optional instructions; primary "Publish" (draft insert + explicit publish), secondary "Save as
  draft". The old type-an-id-like-`py-l03` input is gone. Saved `target_type`/`target_id`
  composition is byte-compatible with before (`lesson` id; `module:{course}:{modId}`;
  `course:{courseId}`).
- Courses: "In this class" (Remove), "Add a course" (search + grouped select), "Your courses"
  (Create/Edit/Export/Remove/Delete with the existing progress-safe delete handling).
- Settings: name/description/max learners/access with one Save; danger zone archive with plain
  wording.

### Courses page (merged)
- Tabs Library | Your courses. Library: available catalog courses grouped by plain language headers,
  "Add to class" modal (class picker; friendly errors). Your courses: Edit / Export / Add to class /
  Delete with single implementations. Builder opens from here (and class detail), lazy-loaded.
- CustomCourseBuilder: presentation only - "Guided editor | Advanced | Preview" (JSON tooling lives
  only under Advanced), Units/tests wording, friendly server messages, mobile full-screen sheet kept.
  Validation/save/import/export logic untouched.

### Learner detail
- Lesson titles resolved through `src/lib/courseOutlines.ts` instead of raw ids; mistake-hotspot
  question-id chips removed; plain sections (Per-course progress, Recent activity, Test results);
  assignment-id fallbacks are "--". No `.code-chip` ids anywhere.

### Account
- Identity, Appearance (3-way), Password (reset email), Sign out. Removed: "Backend connection"
  block (project host / anon key / RLS note) and technical session rows. (No invite manager existed
  in the UI; its dead code path is untouched server-side.)

## 4. Vocabulary map applied (user-visible text, both platforms)

Game Master->Instructor; Player(s)->Learner(s); Game(s)->Class(es); Game Master Dashboard->Kodumi
for Instructors; Module->Unit; Quest->Lesson/assignment; Exercise->Question; Fix mistakes->Review
mistakes; Jump ahead/diagnostics/test out->Skip ahead (test); Module/Course exam->Unit test/Final
test; Roster->Learners; Attach/Detach->Add/Remove course; Revoke/Regenerate join code->Turn off
code/New code; Public/Private->Anyone can find this class/Only with code; Capacity->Max learners;
Pause->Close joining (+ Reopen joining); Custom course->Your course; Edit JSON->Edit course;
Sync->Backed up/Saving; "Mastered - 0 XP"->removed. Banned words were grep-audited out of user-visible
strings on both platforms (remaining hits are code identifiers, comments or the Advanced editor's
permitted JSON wording). "XP", "streak", "Companions" kept.

## 5. Removed / fixed duplicates and dead elements (audit results)

Mobile: mascot hero + tip bubble; "Today's quest" duplicate of the goal ring; "Discover courses"
card; latest-achievement card; per-tab XP/streak chips; Settings "Become a Game Master" flow +
`upgradeToGameMaster`; "Progress sync" card + "Last sync"; "Master mute" + "Preview effects" panel;
appearance status chip; lesson quest-meta card, replay-hint paragraph, snippet chip, per-question XP
chips, "Question n of m" text; results chip stack + XP breakdown + module progress cards; planned
catalog entries (JavaScript Basics, SQL Fundamentals); footnotes across courses/progress.

Web: 7-item nav -> 4; footer sentence; duplicate theme toggles; Dashboard vanity queries (Edge
Function summary, attempt counters, activity feeds, per-course accuracy wall) + Refresh button;
Overview "Quick stats" duplicating tab counts; global Players/Assignments pages (duplicated per-class
tabs) -> redirects; Players page page-local sort -> whole-list sort; typed assignment ids ->
cascading pickers; CoursesPage vs MyCoursesPage duplication -> one page; "Backend connection" kv
block; Google Fonts download; status chips next to status controls; raw id chips everywhere
(`target_id`, `lesson_id`, question hotspots); `listCourseTitles`/invite-manager dead exports remain
in api.ts only where harmless (see limitations).

## 6. Performance

Web (measured with `vite build`):
- Before: single eager bundle; every route + the 1606-line builder + 1263-line schema in the initial
  JS; no caching (every page refetched everything; GameDetail/Dashboard fired many parallel
  count/list queries).
- After: Home route initial JS = 205 KB raw / **64 KB gzip** (index 12.5 + react/router 160 +
  lucide 25 + DashboardPage 4.6 + ui 3.5 KB raw, gzip-summed 64 KB) - budget was 200 KB gzip.
  Per-page chunks (GameDetailPage 39.4 KB / 11.0 gzip; CoursesPage 10.4 / 3.5; builder 32.2 / 8.3
  lazy; schema 21.8 / 6.9 lazy). Vendor chunks split (react, router, supabase, lucide); lucide icons
  are individually imported (tree-shaken, 25 KB chunk shared). 45s stale-while-revalidate session
  cache in `api.ts` with invalidation on every mutation; queries removed per section 5. No render-
  blocking external fonts remain.

Mobile:
- Course JSONs (2 x ~206 KB) are no longer imported at startup - `courseRegistry` keeps a loader map
  that `require()`s a course on first use and memoizes it; the catalog (1.4 KB) stays eager.
  Startup parses 0 course JSONs until a course is opened (was 2 always).
- `courseOrder` memoized per course id (was recomputed per call).
- `answerQuestion` no longer runs a full `loadState()` snapshot per answered question - a targeted
  indexed SELECT enforces the same first-attempt XP rule; `finishLesson` drops one full reload
  (3 -> 2, only when achievements were unlocked).
- Home/Courses only compute progress for started/joined courses; "Due soon" queries run only for
  signed-in learners.
- Audio: BGM player creation stays lazy (first use); new-install defaults are music off / SFX on;
  stored preferences are never overwritten.
- Render-count instrumentation was not run (no Metro profiling available in this environment) - see
  limitations.

## 7. Verification results (actually run)

| Check | Result |
|---|---|
| `npx tsc --noEmit` (mobile root) | 0 errors |
| `npx expo lint` | 0 errors, 0 warnings |
| `node tools/validate-content.mjs` | OK: content contract satisfied (326 questions) |
| `bun tools/smoke-test.mts` | all checks passed (catalog count updated to 2) |
| `cd teacher-web && npx tsc --noEmit` | 0 errors |
| `cd teacher-web && npm run build` (tsc + vite) | succeeds; Home route 64 KB gzip initial JS |
| Vocabulary grep (banned words, both platforms) | only identifiers/comments remain |
| Hardcoded colors outside tokens | new code uses tokens only; legacy generated assets untouched |

## 8. Not verified / known limitations (honest)

- No device/emulator run: the Expo app was not launched on hardware or an emulator in this sandbox
  (no Android SDK), so no real-device screenshots or interaction QA. All verification is static
  (tsc/lint/validator/build). On-device regressions in exercise components are possible in principle;
  the token migration there was mechanical (colors/borders/weights only).
- No Playwright screenshots: the web app requires a live Supabase project (`VITE_SUPABASE_URL`);
  without it App.tsx shows the dev notice, so real-page screenshots could not be captured. CSS-only
  token verification was done by grep/build, not pixel checks.
- Bundle before/after for web "before" is estimated from the pre-change eager import graph (the
  pre-change build was not timed in this sandbox); the "after" numbers are measured. Mobile
  render-count/frame timings were not measurable without a device.
- `teacher-web/src/lib/api.ts` still contains the unused `listCourseTitles` export and the invite
  RPC helpers (`listInvites`/`createInvite`) that predate this work; they are dead code but harmless
  (server-side RPCs unchanged). Removing them is safe follow-up cleanup.
- The dark-mode CSS for a few third-party-ish utility classes (`.builder-json-textarea`,
  `.table-cards` borders) now inherits the neutral tokens automatically but was not visually
  inspected in a browser.
- The static course outlines (`teacher-web/src/lib/courseOutlines.ts`) must be regenerated when
  bundled course content changes (`node teacher-web/scripts/generate-course-outlines.mjs`); this is
  documented in `teacher-web/README.md`.
- iOS safe areas are handled via `react-native-safe-area-context` in the new `Screen`/tab bar, but
  iPhone-notch behavior was not visually verified.
- 130% font scale was not empirically tested; layouts avoid fixed heights on text containers and use
  `numberOfLines` guards, but clipping behavior at 320px width is unverified on-device.
