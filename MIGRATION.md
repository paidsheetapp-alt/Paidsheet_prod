# Account migration runbook — fresh recreate under the new email

App is **not yet on Play Store**, so package name stays `com.paidsheet.app`.
Legend: 🧑 = you (dashboard/terminal login) · 🤖 = Claude (repo edits).

Do phases in order. Fill each `VALUE ⇒ ____` and send the ⇒Claude ones to me.
Run every terminal command from the repo root: `C:\Users\lavis\Documents\PROJECTS\PaidSheet`.

---

## Phase 0 — new email + logins
- New email ⇒Claude: `____________`
- 🧑 Log the three CLIs into the NEW account (each opens a browser):
  ```bash
  supabase login
  vercel login
  gh auth login
  ```

---

## Phase 1 — Firebase / FCM
🧑 https://console.firebase.google.com (new email):
1. **Add project** → name `paidsheet` → you can disable Analytics.
2. Inside it: **Add app → Android**. Package name: `com.paidsheet.app`. Register.
3. **Download `google-services.json`**.
4. Gear icon → **Project settings → Cloud Messaging** → make sure "Firebase Cloud
   Messaging API (V1)" is **Enabled**.
5. **Project settings → Service accounts → Generate new private key** → download JSON.

Give Claude:
- the `google-services.json` file (drop it at repo root or paste contents) ⇒Claude
- the service-account JSON (paste contents; it's secret) ⇒ used in Phase 2

---

## Phase 2 — Supabase
🧑 https://supabase.com/dashboard (new email):
1. **New project** → name `paidsheet-prod`, pick a region near you, set a DB password.
2. Wait for it to finish provisioning.
3. **Project Settings → API**, copy:
   - Project URL `https://____.supabase.co`  ⇒Claude
   - `anon` / public key  ⇒Claude
   - `service_role` key (secret)  ⇒Claude
   - **JWT Settings → JWT Secret** (secret) — this becomes both `JWT_SECRET` (Vercel)
     and stays as Supabase's own secret. ⇒Claude

🧑 Link the CLI to the new project and push the schema (24 migrations, RLS, buckets):
```bash
supabase link --project-ref <NEW_REF>
supabase db push
```

🧑 Deploy the Edge Functions:
```bash
supabase functions deploy notify-new-task
supabase functions deploy notify-bid-placed
supabase functions deploy notify-bid-accepted
supabase functions deploy notify-chat
supabase functions deploy auth-email-hook
supabase functions deploy process-email-queue
```

🧑 Set the function secrets (paste the Firebase service-account JSON path for the first):
```bash
supabase secrets set FCM_SERVICE_ACCOUNT="$(cat service-account.json)"
# SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are auto-provided to functions.
# SMTP_* only needed if you use the email-queue path (Phase 3):
supabase secrets set SMTP_HOST=smtp.gmail.com SMTP_PORT=465 \
  SMTP_USER=<new_email> SMTP_PASS=<gmail_app_password> \
  SMTP_FROM="PaidSheet <<new_email>>"
```

🧑 Database Webhooks (Dashboard → Database → Webhooks) — create FOUR, each
Type = "Supabase Edge Function", Method = POST:
| Table | Event | Function |
|-------|-------|----------|
| tasks | Insert | notify-new-task |
| bids | Insert | notify-bid-placed |
| bids | Update | notify-bid-accepted |
| messages | Insert | notify-chat |

- Keep old data? Default = **empty/fresh**. If you want it copied, tell Claude
  (extra `pg_dump` from old → `psql` into new).

---

## Phase 3 — SMTP (OTP login emails)
Simplest = a Gmail App Password on the new email:
1. 🧑 Turn on 2-Step Verification on the new Google account.
2. 🧑 https://myaccount.google.com/apppasswords → create one → 16-char password.
3. Values (used in Vercel Phase 4 and optionally Supabase Phase 2):
   - `SMTP_HOST=smtp.gmail.com`
   - `SMTP_PORT=465`  (code default is 587; Gmail SSL uses 465 — set it explicitly)
   - `SMTP_USER=<new_email>`
   - `SMTP_PASS=<the 16-char app password>`  ⇒ secret
   - `SMTP_FROM=PaidSheet <<new_email>>`

Note: real OTP delivery still needs Gmail to accept the recipient. The app only
sends to `@dtu.ac.in` addresses — that's fine with Gmail SMTP.

---

## Phase 4 — Vercel (backend API)
🧑 https://vercel.com (new email): create a project (or let the CLI create it).
🤖 Claude runs from `backend/`:
```bash
cd backend
vercel link          # choose the new account/project (creates backend/.vercel)
vercel --prod        # first deploy → prints the new URL
```
New API URL ⇒Claude: `https://____________.vercel.app`

🧑 Vercel → Project → Settings → Environment Variables (Production), add:
```
SUPABASE_URL                = https://<NEW_REF>.supabase.co
SUPABASE_SERVICE_ROLE_KEY   = <service_role key>
JWT_SECRET                  = <Supabase JWT Secret from Phase 2>
SMTP_HOST                   = smtp.gmail.com
SMTP_PORT                   = 465
SMTP_USER                   = <new_email>
SMTP_PASS                   = <gmail app password>
SMTP_FROM                   = PaidSheet <<new_email>>
```
Then redeploy so the vars take effect:
```bash
cd backend && vercel --prod
```

---

## Phase 5 — GitHub
🧑 Create a new empty repo under the new account (no README), e.g. `PaidSheet`.
🤖 Claude:
```bash
git remote set-url origin https://github.com/<new_user>/PaidSheet.git
git push -u origin store-readiness   # and/or main
```

---

## Phase 6 — repo edits  🤖 Claude (once values are in)
- `frontend/.env` → new `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_URL`
- `android/app/google-services.json` → replaced with the new file
- `supabase/config.toml` → `project_id = "<NEW_REF>"`
- `project.config.json` + `PROJECT.md` → new repo, Vercel, Supabase values
- `frontend/src/lib/appLinks.ts` `SUPPORT_EMAIL` + `backend/public/privacy.html` → new email
- memory files (prod-db-reconcile, vercel-deploy-gotchas) → new IDs

---

## Phase 7 — rebuild the Android app
🤖 Claude:
```bash
npm run build
npx cap sync android
```
🧑 Generate a NEW release keystore (keep this file + passwords safe forever):
```bash
keytool -genkey -v -keystore paidsheet-release.jks -keyalg RSA -keysize 2048 \
  -validity 10000 -alias paidsheet
```
🤖 Claude wires the keystore into `android/` signing config, then you build:
```bash
cd android && ./gradlew bundleRelease   # AAB for Play, or assembleRelease for APK
```

---

## Phase 8 — verify
🤖 `npm run context` (must show all-new IDs, zero drift).
🧑 Install the built APK and smoke-test: OTP login → post task → place bid →
accept bid → chat → confirm a push notification arrives.

---

## Phase 9 — decommission old (ONLY after Phase 8 passes)
Delete: Supabase `fejexfahfricnzefcljv`, Vercel `paidsheet` (org `lavish6`),
Firebase `paidsheet-993e8`, GitHub `lavishtodoornottodo/PaidSheet`.
