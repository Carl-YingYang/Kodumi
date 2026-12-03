# CodeQuest

Learn Python with original pixel-art companions. CodeQuest is an offline-first,
gamified coding learning app for Android (iOS friendly) built with React Native,
Expo, TypeScript and Expo Router.

- Neo-brutalist UI in a soft blue light mode
- Five original fantasy pixel-art companions with sprite animations
- 15 interactive Python lessons (75 exercises, 5 exercise types)
- XP, streaks, daily goals and achievements
- 100% offline: local SQLite progress, bundled lesson content, bundled art

## Quick start

Requirements: Node.js 18+ and the Expo Go app on your Android phone.

```bash
npm install
npx expo start
```

Scan the QR code shown in the terminal with Expo Go (Android). The whole
application runs inside Expo Go - no custom development build required.

## Project structure

```
app/                        # (see src/app) Expo Router routes
src/
  app/                      # Routes: (tabs)/home|learn|progress|companions, lesson/[lessonId]
  assets/                   # Generated sprite registry (require() map)
  components/
    characters/             # AnimatedSprite, PixelParticles, CharacterStage
    ui/                     # Neo-brutalist primitives, buttons, toast, code block
    cards/                  # Lesson node, companion card
    navigation/             # Custom bottom tab bar
  constants/                # Design tokens (colors, fonts, spacing, shadows)
  database/                 # expo-sqlite setup, migrations, repository
  features/
    learning/               # Course registry + content loader
    gamification/           # XP rules, achievements
    companions/             # Companion roster + unlock rules
  state/                    # Global progress provider (React context)
  types/                    # Shared TypeScript types
  utils/                    # Local date helpers
assets/
  characters/               # 240 generated pixel-art frames (md/lg/hero sets)
  icons/                    # Sparkle particle sprite
  images/                   # App icon set + splash
data/
  python-lessons.json       # The full Python Basics course content
tools/
  generate-sprites.mjs      # Pixel-art asset pipeline (Node, zero deps)
  validate-content.mjs      # Lesson JSON contract validator
  preview-contact-sheet.png # Visual review sheet for all 5 companions
  preview-frames.png        # Idle frame strips (bob/blink review)
```

## Learning content

Lessons live in `data/python-lessons.json` - never hardcoded in UI components.
Every question carries an id, type, choices, correct answer index, explanation
and XP reward. Answers are validated against the predefined correct index; user
code is never executed (no eval/exec).

Exercise types: multiple choice, predict the output, fill the blank
(missing code), pick the valid syntax, find the bug.

To edit or extend content: modify the JSON, then run:

```bash
bun tools/validate-content.mjs   # or: node tools/validate-content.mjs
```

The architecture supports additional languages (for example a C# course) - add
a new JSON course file and register a loader in `src/features/learning/course.ts`.

## Regenerating the pixel art

All companion sprites, icons and the sprite registry are generated
deterministically:

```bash
bun tools/generate-sprites.mjs
```

Each character has 4 states (idle, happy, confused, celebrate) with 4 frames
each, exported at 96 / 128 / 192 px so on-screen rendering is always 1:1 and
pixel edges stay crisp.

## Offline database

expo-sqlite stores everything locally: total XP, completed questions and
lessons, streaks, daily XP history, achievements, bonuses and the selected
companion. Migrations run through `PRAGMA user_version`; a damaged database
file is detected at startup and safely recreated. No accounts, no network.

Streaks use the device's local date: earning XP on consecutive days increases
the streak, missing a day resets it. XP is awarded once per question (replays
never farm XP), plus one-time lesson (20 XP) and module (50 XP) bonuses.

## Companion unlock rules

| Companion | Unlock condition |
| --------- | ---------------- |
| Nimbus    | Default companion |
| Mochi     | First achievement |
| Moss      | 3-day learning streak |
| Ember     | Complete Module 2 (Logic and Conditions) |
| Orbit     | 500 total XP |

## Troubleshooting

- Expo Go version mismatch: keep Expo Go updated to the SDK version used here
  (check `npx expo --version` vs the Expo Go banner).
- Dependency drift: run `npx expo install --fix` to align versions with the SDK.
- Reset progress: clear app data for Expo Go, or delete the app database by
  reinstalling Expo Go.
