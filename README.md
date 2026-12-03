# StreakMate — Personal Study Productivity Platform

StreakMate is a free, lightweight React + Vite + Supabase productivity web app built for CA Intermediate preparation (Phases I–III + Phase V Production Optimization).

## Stack
- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Lucide React
- **Backend / Database**: Supabase PostgreSQL, Row Level Security (RLS), Supabase Auth, Supabase Storage (`avatars`)
- **Hosting / Mobile**: Static Vite build (Vercel / Cloudflare Pages / Netlify free tiers) + installable PWA (`manifest.webmanifest` + static app-shell `sw.js`)

---

## Local Development Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create `.env` from `.env.example` and populate your Supabase project credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-or-anon-key
   ```

3. Run Supabase migrations **in exact numerical order** inside your Supabase SQL Editor:
   1. `supabase/migrations/001_initial_schema.sql` — Core schema, RLS policies, avatar storage bucket, triggers
   2. `supabase/migrations/002_open_public_access.sql` — Open registration, table grants, profile fallback guard
   3. `supabase/migrations/003_ca_inter_syllabus.sql` — ICAI New Scheme CA Intermediate syllabus seed (94 chapters, 40 topics) & progress tables
   4. `supabase/migrations/004_phase3_revisions_tasks_streaks.sql` — Smart revision cycles (`+1/+3/+7/+21`), daily tasks, configurable session streak threshold & midnight-safe aggregation
   5. `supabase/migrations/005_phase5_optimization_security.sql` — Covering indexes, incremental session-range daily activity triggers, lightweight `get_user_activity_summary` RPC, and security cleanup

4. Start dev server:
   ```bash
   npm run dev
   ```

---

## Production Verification Commands

```bash
npm run lint
npm run build
npm run preview
```

---

## Free-Tier Deployment Guide (Vercel Recommended)

1. Push this repository to GitHub/GitLab/Bitbucket (ensure `.env` stays ignored — only `.env.example` is tracked).
2. Import the repository in **Vercel** (`Add New Project`):
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - `vercel.json` automatically handles SPA route rewrites, strict CSP/security headers, immutable asset caching, and `no-cache` on `/sw.js`.
3. Add Environment Variables in Vercel Project Settings -> Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
4. Deploy and copy your live `https://your-app.vercel.app` URL.
5. In **Supabase Dashboard -> Authentication -> URL Configuration**:
   - Set **Site URL** to `https://your-app.vercel.app`
   - Add `https://your-app.vercel.app/**` (and `http://localhost:5173/**` for local dev) under **Redirect URLs**.
6. *(Optional)* **Cloudflare Pages** or **Netlify** users are also supported via `public/_redirects` and `public/_headers`.

## Mobile Installability (PWA)
- Open the deployed HTTPS site on Android Chrome or iOS Safari:
  - **Android Chrome**: Use **Install app** from the browser menu.
  - **iOS Safari**: Tap **Share -> Add to Home Screen**.
- Only static app-shell assets (`/`, `/assets/*`, icons) are cached by `/sw.js`; authenticated Supabase API responses are never cached in browser caches.
