# PaidSheet — canonical project setup

**This file + `project.config.json` are the single source of truth.** If any URL,
account, or ID anywhere disagrees with this, this wins — fix the other place.

Run this at the start of any session to print the live config and catch drift:

```bash
npm run context
```

## The one correct setup

| Thing | Value |
|-------|-------|
| App | **PaidSheet** — `com.paidsheet.app` |
| Live GitHub repo | **https://github.com/lavishtodoornottodo/PaidSheet** |
| Vercel project | **paidsheet** (`prj_CnTqsDEg5TH2apg77lI90eKbhhyT`, org `team_dGmLBqNDs9UWTuIN9Iv2Qeu0`) |
| Live API URL | **https://paidsheet.vercel.app** |
| Supabase project | **fejexfahfricnzefcljv** → https://fejexfahfricnzefcljv.supabase.co |
| Frontend build env | **`frontend/.env`** only (Vite `root: ./frontend`, so root `.env` is NOT loaded) |
| Backend env | Vercel dashboard env vars (not a local file) |

## Deploy

- **Backend (API):** deploy from **`backend/`** only. Dry-run `cd backend && vercel build`, then `vercel --prod`. Canonical link is `backend/.vercel` (gitignored).
- **Frontend:** bundled into the Android APK, *not* served by Vercel. `npm run build` → `dist/` → `npx cap sync`.

## Abandoned — do NOT use (kept only to recognise & avoid)

- Old repo: `lavenhub/PaidSheet`
- Old Vercel project: `paid-sheet`
- There should be **no root `.env`** and **no root `.vercel`** — only `frontend/.env` and `backend/.vercel`.

Anything above is verified by `npm run context`, which reads the actual git remotes,
`.vercel` links, and env files and flags anything that doesn't match.
