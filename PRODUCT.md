# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The creator and a small CA Intermediate study circle managing multi-month exam preparation across desktop study desks and quick mobile check-ins.

## Product Purpose

StreakMate keeps daily CA Intermediate preparation structured and honest: students log real study focus time, track chapter-by-chapter completion against the ICAI syllabus, stay on top of spaced revisions, complete daily study targets, and protect their multi-month study streak without spreadsheet overhead.

## Positioning

Unlike generic Pomodoro timers or static checklists, StreakMate connects every focused study session directly to the official ICAI New Scheme CA Intermediate syllabus (`Paper 1`–`Paper 6` across Groups I & II) and automatically schedules `+1/+3/+7/+21` day spaced revisions the moment a chapter is completed.

## Operating Context

- Core routes: Dashboard (`/`), Focus (`/focus`), Syllabus (`/syllabus` and `/syllabus/:subjectId`), Revisions (`/revisions`), Tasks (`/tasks`), and Settings (`/settings`).
- Individual Supabase-authenticated workspaces where study sessions, chapter mastery, revisions, daily tasks, and streak thresholds stay strictly isolated per user via Row Level Security.
- Local calendar date and timezone handling across midnight boundaries for sessions, revision due dates, and activity heatmaps.
- Used across both desktop browsers during study blocks and installable mobile PWA sessions for fast daily reviews.

## Capabilities and Constraints

- Built with React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Lucide React, and Supabase (Auth, PostgreSQL, Storage).
- Must stay lightweight and compatible with free-tier static hosting (`vercel.json`, `public/_redirects`, `public/_headers`) and existing Supabase queries/RPCs—no paid infrastructure, Redis, queues, or extra backend servers.
- Preloaded official ICAI New Scheme syllabus (`94` chapters, `40` topics) remains separate from user progress while allowing per-user chapter and topic customization.
- Scoped strictly to CA Intermediate study productivity; Phase IV (deep analytics, private leaderboard, exam countdown) was intentionally omitted.
- Preserves existing PWA support (`public/manifest.webmanifest`, `public/sw.js`) and dark/light theme switching.

## Brand Commitments

- Name: **StreakMate** (`StreakMate — Personal Study Productivity`).
- Iconography: `Flame` brand mark in navigation and authentication entry (`AppShell.tsx`, `AuthScreen.tsx`).

## Evidence on Hand

- Existing implementation in `src/` and database schema/optimizations in `supabase/migrations/001_initial_schema.sql` through `005_phase5_optimization_security.sql`.
- Verification scripts for core domain logic (`verify_time.ts`, `verify_syllabus.ts`, `verify_phase3.ts`, `verify_phase5.ts`). No invented testimonials, user metrics, or marketing proof.

## Product Principles

- Connect focus sessions, syllabus chapters, spaced revisions, and daily tasks into one coherent daily loop without duplicate manual tracking.
- Make today's priority obvious—due/overdue revisions, remaining focus target, and next active chapter—with calm, scannable hierarchy.
- Keep progress and streak tracking strictly grounded in persisted timestamps, local dates, and configurable minimum session rules.
- Treat desktop study sessions and narrow mobile screens as equally primary environments.
