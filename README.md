# Southern Utah Baseball Lab

Public website foundation for a premium baseball athlete development platform.

## Current status: Athlete and Coach Portal Foundation

The unified application now includes:

- Public website routes preserved
- `/athlete/*` Athlete Portal with overview, workouts, program, performance, assessments, videos, calendar, messages, and profile
- `/coach/*` Coach Portal with overview, roster, profiles, programs, workout builder, exercise library, assessments, video reviews, workload, messages, notes, and settings
- Responsive dashboard sidebar and mobile navigation
- Clearly labeled demonstration data and realistic empty states

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Local development

```sh
npm install
npm run dev
```

Create a local `.env` from `.env.example` only after Supabase project credentials are available.

## Production build

```sh
npm run build
npm run preview
```

## Project structure

- `src/App.jsx` — public pages and lightweight client-side navigation
- `src/main.jsx` — React entry point
- `src/styles.css` — responsive design system
- `src/data.js` — existing placeholder data retained for future dashboard work
- `.env.example` — required browser-safe Supabase variables

## Supabase Authentication Status

The existing-project authentication foundation now includes:

- Reusable Supabase client
- Persistent Supabase sessions
- Login with friendly error states
- `profiles` role retrieval
- Protected athlete and coach/admin routes
- Role-based redirect helpers
- Logout support

Live authentication requires these local values:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

No credentials are stored in source control.

The unified application now includes:
