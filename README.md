# Southern Utah Baseball Lab

Vite + React application for the Southern Utah Baseball Lab public site and authenticated athlete/coach/admin portals.

## Runtime requirements

- Node.js 20.19+ or 22.12+
- npm

## Local development

```sh
npm install
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in a local `.env` file. The browser key must be the Supabase publishable/anon key; never put a service-role or secret key in this frontend project. `.env` and `.env.local` are Git-ignored.

## Build

```sh
npm run build
npm run preview
```

There is currently no automated test script in `package.json`; auth and RLS behavior must be tested with separate Supabase accounts before production use.

## Current portal behavior

- Public routes remain in `src/App.jsx`.
- Authentication uses Supabase Auth sessions and the existing `public.profiles` role row.
- `/athlete/*` reads the signed-in athlete’s existing `athlete_profiles` row and saves only the audited editable fields: positions, school, graduation year, competition level, and training goals. Role and timestamps are not editable in the browser.
- `/coach/*` loads coach rosters from `coach_athlete_assignments` and the existing profile tables. Admin roster reads require the reviewed admin RLS policy. The frontend is not a security boundary; Supabase RLS must enforce access.
- Unsupported assessment, video, workload, and private-note data are shown as unavailable/empty, not as real records.
- The old `src/dashboard/demoData.js` and legacy portal components are not used by the active routes.

## Database schema

The existing Lovable-created tables remain the source of truth for profiles and athlete profile data. The file `supabase/migrations/202612170001_training_platform.sql` adds workout, exercise, assignment, completion-history, and coach-feedback tables with RLS. The project owner reports that it was applied successfully in production on 2026-12-17. Confirm that the migration is also present in any local or preview Supabase environment before testing there; this application uses the authenticated browser client and relies on the database's RLS policies for access control.

The training migration expects the reviewed base security helper `public.subl_current_user_has_role(text)` and the existing RLS-protected tables. Do not apply it to another environment if its preflight fails; inspect the current database state rather than weakening checks.

`supabase/migrations/202612170002_exercise_library.sql` is an additive, idempotent exercise-catalog import generated from the Google Drive exercise workbook and its legacy visual reference PDF. It contains 72 uniquely coded source profiles, skips existing normalized names/codes, only fills missing video-reference URLs on matched existing rows, and reports import/preservation/validation counts when run. It has not been applied; review and apply it manually in the intended Supabase environment. The workbook generator is `scripts/generate_exercise_library_migration.py` and uses only Python's standard library.

## Vercel

`vercel.json` provides SPA fallback routing for direct links and browser refreshes on client-side routes. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Vercel project’s environment settings for Preview and Production as appropriate. Confirm the production build and authentication configuration before deploying.

Deployment, Git commit/push, and database migration execution are intentionally manual and require owner approval.
