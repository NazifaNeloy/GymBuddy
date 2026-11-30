# GymBuddy — complete handoff for the next AI assistant

> **Read this whole file before doing anything.** It is the single source of truth for what exists,
> why it was built that way, what is pending, and what to do next. Also read `CLAUDE.md` (rules) and
> `docs/HANDOFF.md` / `AGENTS.md` if they exist in the repo.
>
> Written: 2026-11-30. Code state described here was last verified on 2026-11-13
> (GitHub access from the previous assistant expired after that, so **check the "open PRs" section against GitHub first**).

---

## 0. Your instructions (the prompt)

You are the senior mobile engineer continuing **GymBuddy**, a course project for **CSE-464 Mobile App Development**
built by a solo student developer (Nazifa Neloy). The course allows AI assistance; commits are authored by
Nazifa and carry a `Co-Authored-By:` trailer for the AI.

Work rules (non-negotiable, from the user):

1. **One step at a time.** After each step, stop, summarise, and wait for the user to say **"continue"**.
2. **Technical work first, UI/UX second.** The user explicitly asked: *"finish the technical stuff first, connect everything, then move to the UI/UX of the app."*
3. Small Conventional Commits on feature branches off `develop` (`feat/*`, `fix/*`, `chore/*`, `test/*`, `docs/*`). Never commit to `main`. Merge via PR after the GitHub Actions **test** check is green.
4. Before every commit: `npm run lint` and `npm test` must pass. For anything that touches the bundle also run `npx expo export -p web`.
5. Do not add libraries outside the agreed stack without asking (already approved: `@expo/vector-icons`).
6. **No secret keys in the app or the repo.** Only the Supabase URL + publishable key ship in the client. `GEMINI_API_KEY` lives only in Vercel env vars. Never ask the user to paste secrets into chat.
7. Free tiers only (Supabase Free, Vercel Hobby, Expo EAS Free, Gemini free tier, GitHub Free).
8. The user is a beginner with terminals: give exact copy-paste commands, one per line, **no trailing `# comments`** (zsh breaks on them), and say which folder to run them in.

---

## 1. Project summary

**GymBuddy** — offline-first workout logger and fitness companion for gym beginners and university students.

| Item | Value |
|---|---|
| Platform | React Native + **Expo SDK 58** (RN 0.88.1, React 19.3), **JavaScript** (no TypeScript) |
| State | Zustand v5 (one store per domain, `persist` to AsyncStorage where needed) |
| Navigation | React Navigation v7 (native-stack + bottom-tabs). **Not** Expo Router |
| Backend | **Supabase**: Auth (email + Google), Postgres 17 with RLS, Storage |
| Offline | AsyncStorage cache + persistent write queue + sync engine (custom, built) |
| AI | Vercel serverless function `/api/ai-plan` calling Gemini (key server-side only) |
| Hosting | Vercel: Expo web export (live demo) + `/api` functions |
| Release | **Signed Android APK via Expo EAS Build** = the graded deliverable |
| Tests | Jest (`jest-expo`) + React Native Testing Library; GitHub Actions on push/PR |

Original proposal (in the user's Claude project) used Firebase + Express + Cloudinary; this was **replaced** on 2026-11-12:
Firebase Auth → Supabase Auth, Firestore → Supabase Postgres + RLS, Cloudinary → Supabase Storage,
Express → Vercel serverless function, GitHub + GitHub Actions, Vercel hosts web demo + API.

Screens required: Onboarding, Login/Register/Forgot Password (email + Google), Home, Exercise Library/Detail,
Routine Builder, Active Workout (sets, reps, weight, rest timer), Progress (charts, PRs, estimated 1RM, streaks),
Body Stats (weight log + photos), Profile/Settings (dark mode, kg/lb, reminders).
Every screen needs **loading, error and empty states**, **phone + tablet**, **light + dark**.

---

## 2. Status at a glance

| Area | Status |
|---|---|
| Repo, branches, CI, branch protection | ✅ Done |
| Expo scaffold, Jest, ESLint | ✅ Done |
| Supabase schema (8 tables), RLS, storage bucket, seed data | ✅ Done and verified on the real DB |
| Auth (email, Google, reset, secure session, auth-gated nav) | ✅ Done; Google verified on **web**; phone sign-in needs a re-test |
| UI kit + theme (light/dark follows system) + responsive | ✅ Done |
| 6.1 Exercise Library + Detail | ✅ Done |
| 6.2 Routine Builder + offline queue + sync engine | ✅ Done |
| EAS project link (`app.config.js`) | ✅ Done |
| T1 Vercel web + AI API | 🟡 Code done (branch `feat/vercel-api`), **deployment not yet confirmed working** |
| T2 Workout data layer | ⬜ Next |
| T3 Body stats + photo upload service | ⬜ |
| T4 Profile/settings sync + notifications + theme preference | ⬜ |
| T5 Android APK + real-phone test + SMTP | ⬜ |
| UI phase: icons, 6.3–6.6 screens, onboarding, polish | ⬜ After T1–T5 |

### ⚠️ Blocking right now (do these first)

1. **Supabase project is PAUSED** (status `INACTIVE` on 2026-11-30, free plan pauses after ~7 idle days).
   User: Supabase dashboard → project **GymBuddy** → **Restore project**. Nothing works until this is done.
2. **Check open PRs** on GitHub (`NazifaNeloy/GymBuddy`) and merge into `develop` if still open:
   `fix/config-placeholders`, `docs/handoff`, `feat/vercel-api`.
3. **Vercel env vars** (user's Vercel account `nazifaneloy19@gmail.com`, team "nazifaneloys-projects", project `gymbuddy`):
   - `EXPO_PUBLIC_SUPABASE_URL` = `https://ndgnpkjvmspgdsrifxbe.supabase.co` → type **non-sensitive** (right-hand box), Production + Preview
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = `sb_publishable_s_aTPtv_Nxx1M16DKGZ38w_CHW4Id-x` → **non-sensitive**, Production + Preview
   - `GEMINI_API_KEY` = user's key from aistudio.google.com/apikey → **sensitive**, Production + Preview (user enters it; never in chat)
   - Leave `EXPO_PUBLIC_API_BASE_URL` unset on Vercel (web calls same-origin `/api`).
   - Vercel rejects `EXPO_PUBLIC_*` as "sensitive/secret" — they must be the non-sensitive type.
   - Then **Redeploy**, and open `https://<deployment>.vercel.app/api/health` → expect `"configured":{"supabase":true,"gemini":true}`.
4. Add to **Supabase → Authentication → URL Configuration → Redirect URLs**: `https://*-nazifaneloys-projects.vercel.app/**` (and the production URL once known).
5. Vercel's **Production** branch is `main`. `main` is behind `develop` (last develop→main merge was PR #4, at the exercise-library stage). After T1 works, open a PR `develop` → `main`.

---

## 3. Accounts, IDs and URLs (none of these are secrets)

| What | Value |
|---|---|
| GitHub repo | https://github.com/NazifaNeloy/GymBuddy (branches `main`, `develop`, feature branches) |
| Branch protection | Ruleset on `main` + `develop`: PR required (0 approvals), status check **test** required, no force push, no deletion |
| Commit author | `Nazifa Neloy <241569685+NazifaNeloy@users.noreply.github.com>` (first 4 commits are authored "claude") |
| Supabase project | ref **`ndgnpkjvmspgdsrifxbe`**, name GymBuddy, region ap-northeast-2, Postgres 17, Free plan |
| Supabase URL | `https://ndgnpkjvmspgdsrifxbe.supabase.co` |
| Supabase publishable key | `sb_publishable_s_aTPtv_Nxx1M16DKGZ38w_CHW4Id-x` (public by design; RLS protects data) |
| Supabase Site URL | `gymbuddy://auth/callback` |
| Supabase Redirect URLs | `gymbuddy://**`, `exp://**`, `http://localhost:8081/**` (+ Vercel, see §2) |
| Supabase OAuth Server (beta) | Must stay **OFF** (unrelated feature the user almost enabled) |
| Google Cloud | Project "GymBuddy" (`gymbuddy-514513`), OAuth consent: External, **Testing** mode. Web client; Authorized redirect URI `https://ndgnpkjvmspgdsrifxbe.supabase.co/auth/v1/callback`. Client ID + secret stored only in Supabase → Auth → Providers → Google (enabled) |
| Google test users (5) | 233022812@eastdelta.edu.bd, creativecaffeine713@gmail.com, nazifaneloy187@gmail.com, nazifaneloy19@gmail.com, nazifaneloy25@gmail.com |
| Expo / EAS | owner **`nazifaneloys-team`**, slug **`gymbuddy`**, projectId **`5daeb354-a2e1-4ecd-a2f7-2f8d601b65bb`** (set in `app.config.js`). GitHub repo linked on expo.dev, base directory blank. An old unused Expo project "Nazifa" (slug `nazifa`, id `6e94e413-…`) can be deleted |
| App identifiers | Android package / iOS bundle `com.nazifaneloy.gymbuddy`; scheme `gymbuddy://` |
| Vercel | User's account `nazifaneloy19@gmail.com`, scope `nazifaneloys-projects`, project `gymbuddy`, Hobby. (A different Vercel account "Sadia" was connected to the previous assistant — **do not use it**.) |
| Vercel preview URL seen | `gymbuddy-git-feat-vercel-api-nazifaneloys-projects.vercel.app` |
| User's devices | MacBook Air (zsh, repo cloned at `~/GymBuddy`), **iPhone** with Expo Go (signed in). No Android phone confirmed — test the APK on a friend's Android before submission |
| Supabase email | Built-in SMTP only sends to org members' addresses; custom SMTP not set up yet |

Local `.env` (git-ignored) on the user's Mac — must contain real values, not placeholders:

```
EXPO_PUBLIC_SUPABASE_URL=https://ndgnpkjvmspgdsrifxbe.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_s_aTPtv_Nxx1M16DKGZ38w_CHW4Id-x
EXPO_PUBLIC_API_BASE_URL=
```

(For the phone app to use the AI API, set `EXPO_PUBLIC_API_BASE_URL` to the Vercel production URL, no trailing slash.)

---

## 4. Repository layout (actual files)

```
GymBuddy/
├── CLAUDE.md                 rules for AI agents (stack, non-negotiables, sync + git conventions, folder plan)
├── AGENTS.md                 (branch docs/handoff) cross-tool pointer to CLAUDE.md + docs/HANDOFF.md
├── README.md                 project overview for humans / instructor
├── app.config.js             name GymBuddy, slug gymbuddy, owner nazifaneloys-team, scheme gymbuddy,
│                             userInterfaceStyle automatic, orientation default, supportsTablet,
│                             android.package com.nazifaneloy.gymbuddy, plugins: secure-store, web-browser,
│                             image-picker (permission texts), notifications; extra.eas.projectId
├── eas.json                  profiles: development (dev client, APK), preview (APK), production (APK)
├── vercel.json               (feat/vercel-api) build `npx expo export -p web`, output dist, api/*.js maxDuration 30, SPA rewrite
├── .vercelignore             (feat/vercel-api) ANCHORED paths: /api/_lib/*.test.js /coverage /supabase /docs
├── jest.config.js / jest.setup.js   mocks: AsyncStorage, NetInfo, SecureStore (Map), notifications, safe-area, expo-crypto (node randomUUID)
├── eslint.config.js          eslint-config-expo (flat), jest globals for tests
├── .github/workflows/test.yml   Node 22, npm ci, lint, jest --ci --coverage on push (main/develop/feat/** etc.) and PR
├── .env.example              placeholders only
├── index.js                  registerRootComponent(src/App)
├── api/                      (feat/vercel-api) Vercel functions
│   ├── ai-plan.js            POST /api/ai-plan
│   ├── health.js             GET /api/health
│   └── _lib/                 aiPlan.js, env.js, http.js, rateLimit.js, upstream.js + tests (underscore = not deployed as endpoints)
├── supabase/
│   ├── config.toml           minimal CLI config (project_id gymbuddy, PG 17, seed.sql)
│   ├── seed.sql              local-only comment (reference data lives in migrations)
│   ├── README.md             schema diagram (mermaid), RLS table, CLI instructions
│   ├── scripts/generate_seed.py   regenerates seed migration with UUIDv5 ids
│   └── migrations/           9 files, names match the remote migration history exactly (see §6)
├── docs/
│   ├── auth-setup.md         Supabase + Google Cloud manual steps
│   └── HANDOFF.md            (branch docs/handoff) shorter handoff
├── setup-github-board.sh     (NOT in repo; given to user) creates GitHub Projects board "GymBuddy Roadmap" with 9 screen issues
└── src/
    ├── App.js                SafeAreaProvider → ThemeProvider(preference="system") → NavigationContainer(theme) → RootNavigator;
    │                         init auth; reset exercise/routine/sync stores + clear queue on sign-out; useSyncEngine(signedIn); useAuthDeepLinks
    ├── constants/
    │   ├── config.js         EXPO_PUBLIC_* values; getMissingConfig (fix branch also rejects placeholders/malformed)
    │   └── exercises.js      MUSCLE_GROUPS, EQUIPMENT/CATEGORY/TRACKING labels, muscleLabel(), equipmentLabel()
    ├── theme/                colors.js (lightColors/darkColors semantic tokens), spacing.js (spacing, radius, layout, hitTarget),
    │                         typography.js, ThemeProvider.js (buildTheme, resolveScheme, useTheme) + test
    ├── hooks/                useResponsive (isTablet = shortest side ≥ 600, columns 1/2/3 at <768/≥768/≥1100, gutter 16/32),
    │                         useNetworkStatus (NetInfo; offline only when definitely offline), useFormFields, useSyncEngine
    ├── components/
    │   ├── ui/               AppText, Button (primary/secondary/ghost, loading, a11y), TextField (label, error, hint, show/hide, multiline),
    │   │                     Banner (error/success/warning/info), Screen (safe area, keyboard, max-width column form/content),
    │   │                     Chip, Card, Divider, Stepper (−/+ adjustable, a11y actions)
    │   ├── states/           LoadingState, ErrorState (retry), EmptyState (CTA), OfflineBanner, SyncStatus (+ tests)
    │   ├── exercises/        ExerciseCard, ExerciseFilterBar (search + multi-select muscle chips)
    │   └── routines/         RoutineCard, RoutineItemEditor (sets, reps/seconds min-max, rest; move up/down, remove)
    ├── navigation/           RootNavigator (auth gate: initializing → Loading; recovery → ResetPassword; signedIn → Main; else Auth),
    │                         AuthStack (Login, Register, ForgotPassword), MainTabs (Home, Workout, Exercises; side rail on tablets;
    │                         text labels only — no icons yet), ExercisesStack, WorkoutStack (RoutineList, RoutineBuilder, ExercisePicker modal),
    │                         linking.js (useAuthDeepLinks via expo-linking useLinkingURL), navigationTheme.js
    ├── screens/
    │   ├── auth/             Login, Register (check-inbox state), ForgotPassword, ResetPassword, AuthHeader, useAuthMessages + tests
    │   ├── home/HomeScreen.js   TEMPORARY: "Hi, {name}" + Sign out (warns if unsynced changes)
    │   ├── exercises/        ExerciseLibraryScreen, ExerciseDetailScreen (+ tests)
    │   └── routines/         RoutineListScreen, RoutineBuilderScreen, ExercisePickerScreen (+ tests)
    ├── services/
    │   ├── ai.js             (feat/vercel-api) generatePlan(input) → POST {base}/api/ai-plan with bearer token; AiPlanError
    │   ├── storage/persistStorage.js   createJSONStorage(AsyncStorage) for zustand persist
    │   ├── supabase/         client.js (lazy getSupabase, flowType implicit, detectSessionInUrl only on web, AppState auto-refresh),
    │   │                     secureStorage.js (chunked SecureStore ≤1800 chars; web → AsyncStorage), auth.js (service),
    │   │                     authUrl.js (parse ?query and #fragment), errors.js (friendly messages), repositories/exercises.js, repositories/sync.js
    │   └── sync/             queue.js, merge.js, syncEngine.js (+ tests)
    ├── store/                authStore, exerciseStore, routineStore, syncStore (+ tests)
    └── utils/                validation.js, exerciseFilters.js, routineDraft.js, id.js (newId via expo-crypto, nowIso),
                              format.js (formatSeconds, plural), confirm.js (Alert on native, window.confirm on web)
```

Folders planned in CLAUDE.md but **not created yet**: `screens/onboarding`, `screens/workout`, `screens/progress`,
`screens/bodyStats`, `screens/settings`, `components/workout`, `components/charts`, `store/settingsStore.js`,
`store/workoutStore.js`, `store/bodyStatsStore.js`, `services/notifications.js`, `services/storage/photos.js`,
`utils/units.js`, `utils/oneRepMax.js`, `utils/prDetection.js`, `utils/streaks.js`, `utils/date.js`, `hooks/useAsyncResource.js`.

### Installed dependencies (SDK-matched)

Runtime: expo ~58.0.24, expo-status-bar, react 19.3.0, react-native 0.88.1, react-dom, react-native-web ~0.21.4,
@expo/metro-runtime, @react-navigation/native ^7.5.1, native-stack ^7.21.0, bottom-tabs ^7.21.0,
react-native-screens ~4.30.1, react-native-safe-area-context ~5.11.1, zustand ^5.1.0, @supabase/supabase-js ^2.119.0,
@react-native-async-storage/async-storage 2.2.0, @react-native-community/netinfo 12.0.1, expo-secure-store,
expo-notifications ~58.1.9, expo-image-picker, expo-auth-session, expo-web-browser, expo-crypto, expo-dev-client,
expo-constants, expo-linking, react-native-gifted-charts ^1.4.81, react-native-svg 15.16.0, expo-linear-gradient.
Dev: jest ^30, jest-expo ~58.0.14, @testing-library/react-native ^14, test-renderer, @react-native/jest-preset 0.88.1,
eslint ^9, eslint-config-expo ~58.
**Approved but not installed:** `@expo/vector-icons` (install with `npx expo install @expo/vector-icons`).

---

## 5. What was done, step by step (with the reasons)

### Step 1 — Rules and plan
- Wrote `CLAUDE.md` (working agreement, stack, 7 non-negotiable rules, data/sync conventions, domain conventions, git conventions, folder structure).

### Step 2 — GitHub
- Repo already existed; cloned, added `.gitignore` (node_modules, .env*, native dirs, keystores, dist…), `.env.example`, README rewrite, CLAUDE.md. Created `develop`.
- GitHub Projects board script (`setup-github-board.sh`) given to the user to run locally (needs `gh auth refresh -s project`). **Not confirmed run.**
- User set up a ruleset protecting `main` and `develop` (PR + required **test** check).

### Step 3 — Scaffold (`chore/scaffold`, PR #1)
- Expo SDK 58 blank JS template, entry `src/App.js`. Installed the stack with `EXPO_OFFLINE=1 npx expo install …` (Expo's version API was blocked in the AI's sandbox; versions come from Expo's bundled map).
- `app.config.js`, `eas.json`, Jest config + native mocks, ESLint, GitHub Actions workflow.

### Step 4 — Database (`feat/database`)
Applied to the real project via the Supabase MCP; local migration file names were renamed to the exact remote versions so `supabase db push` treats them as applied:

| Version | Migration |
|---|---|
| 20261112105806 | sync_helpers_and_profiles |
| 20261112105818 | exercises |
| 20261112105836 | routines |
| 20261112105854 | workouts |
| 20261112105913 | body_stats_and_personal_records |
| 20261112105923 | progress_photos_storage |
| 20261112110036 | seed_exercises_and_starter_routines |
| 20261112110109 | revoke_rls_auto_enable_execute |
| 20261112110157 | index_routines_source_template |

Verified: security advisor clean; a rolled-back RLS test with two fake users + anon passed 16/16 checks; a rolled-back sync test confirmed upsert, last-write-wins, soft delete, pull visibility, and that a child row before its parent fails with `42501`.

### Step 5 — Authentication (`feat/auth`)
- Theme + UI kit + states built first (needed by auth screens).
- Session storage: **chunked SecureStore** instead of Supabase's AES "LargeSecureStore" (avoids adding `aes-js`; whole session stays in Keychain/Keystore). Web uses AsyncStorage.
- `flowType: 'implicit'`; redirects parsed from `#fragment` or `?query`; `exchangeCodeForSession` supported for `code`.
- Google: `signInWithOAuth({ skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } })` + `WebBrowser.openAuthSessionAsync`; on web a full-page redirect. Only a **Web** OAuth client is needed (no Android SHA-1).
- Sign-up detects "already registered" when Supabase returns a user with `identities: []`.
- Friendly error map incl. `email_address_not_authorized` (built-in SMTP restriction) and `missing_config`.
- Auth store (`status`, `session`, `user`, `pending`, `error`, `notice`, `isPasswordRecovery`) with 32 unit tests; screen-flow tests.
- Manual dashboard steps documented in `docs/auth-setup.md`; user completed Google Cloud + Supabase provider + URL config + 5 test users.

### 6.1 — Exercise Library + Detail (`feat/exercise-library`, PR #5)
- Repository `fetchExercises()` (built-ins + own custom, RLS). `exerciseStore` persisted (`gymbuddy.exercises.v1`), 6-hour TTL, refresh on pull, cached data shown offline with `refreshError`, cleared on sign-out.
- Search (accent/punctuation-insensitive, all words must match name/muscles/equipment, "pullup" finds "Pull-Up"), multi-select muscle chips, responsive grid, pull-to-refresh, Offline banner.
- Detail: muscles, equipment, type, tracking, instructions, "Your history" placeholder (to fill in 6.3/6.4).
- MainTabs introduced (text labels; side rail on tablets).

### 6.2 — Routine Builder + offline sync (`feat/routine-builder`, PR #6)
- Built the generic sync layer here because routines must save offline (CLAUDE.md rule 4). Details in §8.
- `routineStore` persisted (`gymbuddy.routines.v1`): `saveDraft` (diffs and only queues changed rows; routine before exercises; removed items soft-deleted), `deleteRoutine` (soft), `copyTemplate` (new ids, `source_template_id`), `load()` (local first, then sync), selectors.
- Pure draft helpers (`routineDraft.js`): days (1–7, rename/remove with shift), add exercises (dedupe per day, beginner defaults by tracking/category), clamp targets, keep min ≤ max, reorder within day, validation, dirty check.
- Screens: Routine list (my routines + starter routines + sync status), builder (read-only preview for templates with "Use this routine"), exercise picker modal (multi-select, already-added greyed). Discard-changes guard, delete confirm.
- Sign-out warns if unsynced changes exist.

### EAS link (`chore/eas-project`, PR #7)
- `owner: 'nazifaneloys-team'`, `extra.eas.projectId: '5daeb354-a2e1-4ecd-a2f7-2f8d601b65bb'`.

### Fix: config placeholders (`fix/config-placeholders`, PR status unknown)
- Root cause of "Can't reach the server": the user's `.env` still had `.env.example` placeholders. `getMissingConfig` now rejects placeholders and malformed URL/keys, showing "The app is not set up yet…".

### Docs (`docs/handoff`, PR status unknown)
- `docs/HANDOFF.md` and `AGENTS.md` (Antigravity/Cursor read AGENTS.md; it `@`-imports CLAUDE.md and docs/HANDOFF.md).

### T1 — Vercel web + AI API (`feat/vercel-api`, PR status unknown)
- See §9. First Vercel build failed because `.vercelignore` had an unanchored `supabase` pattern that also removed `src/services/supabase/`; fixed by anchoring paths with `/`.
- After the fix, the user still had to add env vars and redeploy (they hit the "EXPO_PUBLIC can't be secret" error and were told to use the non-sensitive type). **Health check result never confirmed.**

### Testing on devices so far
- Web (`npx expo start`, press `w`): Google sign-in worked.
- iPhone via Expo Go: app loads, dark mode follows the phone. Sign-in failed only because Expo Go kept an old bundle built with placeholder `.env`. Fix: `npx expo start --go -c`, fully quit Expo Go, rescan. **Not re-confirmed.**
- Screenshots of all screens (phone, tablet, light/dark, offline) were generated from the web build in a headless browser; visual bugs found that way were fixed.

Test totals: `develop` = 196 tests; `feat/vercel-api` adds 31 (227 on that branch); `fix/config-placeholders` adds 3. All passing at last run.

---

## 6. Database schema (Supabase, all tables RLS-enabled)

Common sync columns on synced tables: `id uuid` (client-generated), `user_id`, `created_at`, `updated_at` (client-owned),
`deleted_at` (soft delete), `synced_at` (server-stamped).
Trigger `public.sync_row_guard()` (BEFORE INSERT/UPDATE): ignores an UPDATE whose `updated_at` is older than the stored row
(last write wins), blocks changing `user_id`, sets `synced_at = now()`. `profiles` uses `profiles_row_guard()` (no user_id column).
Policies use `(select auth.uid())`.

| Table | Key columns | Read | Write |
|---|---|---|---|
| `profiles` | `id = auth.users.id`, display_name, avatar_path, unit_system (`kg`/`lb`), theme (`system`/`light`/`dark`), experience_level, goal (`strength`/`muscle`/`general_fitness`/`weight_loss`), weekly_target 1–7, reminders_enabled, reminder_time, onboarding_completed | own | own (row auto-created by `handle_new_user` trigger on sign-up; name from `full_name`/`name`/email prefix) |
| `exercises` | slug (built-ins only), name, primary_muscle, secondary_muscles[], equipment, category (`compound`/`isolation`/`cardio`), tracking (`weight_reps`/`bodyweight_reps`/`duration`), instructions; `user_id null` = built-in | built-in: **anon + authenticated**; custom: owner | owner (custom only) |
| `routines` | name, description, `days text[]` (1–7 day names), `is_template` (generated: user_id is null), source_template_id | templates (signed-in) + own | own |
| `routine_exercises` | routine_id, exercise_id, day_index 0–6, position, target_sets 1–20, target_reps_min/max 1–100 (seconds for duration), rest_seconds 0–900, notes | templates + own | own, and only into own routine + visible exercise |
| `workouts` | routine_id (nullable), routine_day_index, name, started_at, ended_at (null = in progress), notes | own | own (routine must be template or own) |
| `workout_sets` | workout_id, exercise_id, exercise_order, set_number 1–50, reps 0–200, **weight_kg** numeric(6,2) 0–1000, duration_seconds, rpe 1–10, is_warmup, completed_at, **`estimated_1rm_kg` generated** = Epley `weight × (1 + reps/30)` for non-warmup sets with 1–12 reps and weight > 0 | own | own, into own workout, visible exercise |
| `body_stats` | measured_on (date), weight_kg 20–400, body_fat_pct 2–75, photo_path (must start with `{user_id}/`), notes; at least one of weight/fat/photo | own | own |
| `personal_records` | exercise_id, record_type (`max_weight`/`max_reps`/`max_e1rm`/`max_volume`), value, weight_kg, reps, workout_set_id, achieved_at; **unique (user_id, exercise_id, record_type)** | own | own |

Storage: private bucket **`progress-photos`**, 5 MB limit, jpeg/png/webp/heic; object path `{user_id}/{uuid}.jpg`;
4 policies (select/insert/update/delete) where `(storage.foldername(name))[1] = auth.uid()::text`. Show photos with signed URLs.

Seed: 40 exercises (chest 5, back 6, shoulders 5, biceps 3, triceps 4, quads 7, hamstrings 2, glutes 2, calves 2, core 4) and
3 templates with fixed UUIDv5 ids (namespace `6f1c9a52-3d7e-4b8a-9c21-0e5d4f7a1b33`, keys `gymbuddy/exercise/<slug>`, `gymbuddy/routine/<key>`):
Push/Pull/Legs `b9c29dbb-fc78-515f-943e-731c674b5aca` (19 items), Full Body `6545a8cb-bd8d-56c2-a2ef-0d8aaf3ce66b` (7), Upper/Lower `2b6bb2dd-f2d3-58f2-964e-195d9674e8ce` (12).
Example exercise ids: Barbell Bench Press `0750d601-883f-5f74-a040-1c507e06810e`, Deadlift `e8ecab25-553b-524d-8ab3-1bf32543a8dc`, Back Squat `f89462a6-df53-53aa-8773-1ad72ec24bf0`.

**Do not change the schema without asking.** Tables for workouts, sets, body stats and PRs already exist; T2–T4 only need client code.

---

## 7. Authentication details

- Client: `getSupabase()` in `src/services/supabase/client.js` (lazy; throws "Missing Supabase config" if env invalid).
- Service `src/services/supabase/auth.js`: getSession, onAuthStateChange, signInWithEmail (email lower-cased/trimmed), signUpWithEmail (stores `full_name`, `emailRedirectTo gymbuddy://auth/callback`), sendPasswordReset (`redirectTo gymbuddy://reset-password`), updatePassword, signOut, handleAuthRedirect(url) → `{ session, isRecovery }`, signInWithGoogle → `{ cancelled }` | `{ session }`.
- Redirect URIs via `makeRedirectUri({ scheme: 'gymbuddy', path })` → `gymbuddy://…` in builds, `exp://…/--/…` in Expo Go, origin on web.
- `authStore` actions return `{ ok, code? }` and never throw; screens read `pending`, `error`, `notice`.
- Sign-out while offline fails (supabase-js keeps the session on network errors); the store keeps the user signed in and shows the error.
- Validation: email regex, new password ≥ 8 chars with a letter and a number, ≤ 72; name ≤ 60.

---

## 8. Offline sync engine (reuse it for every new synced table)

Files: `src/services/sync/queue.js`, `merge.js`, `syncEngine.js`, `src/hooks/useSyncEngine.js`, `src/store/syncStore.js`.

- **Queue** (`gymbuddy.syncQueue.v1` in AsyncStorage): entries `{ id, table, op:'upsert', rowId, payload, attempts, lastError, nextAttemptAt, createdAt }`; FIFO; **coalesces** repeated writes to the same table+row in place (keeps position, resets backoff); all ops serialised through a promise chain; returns **copies** (callers must not see in-place coalescing); `complete(entryId, sentPayload)` removes only if not edited during upload; `fail()` → backoff `2s × 2^(attempts−1)` capped at 5 min; `retryAllNow()`, `clear()`, `subscribe()`.
- **Merge**: `mergeRows(localById, remoteRows)` — remote wins when `updated_at >=` local; `maxSyncedAt(rows, fallback)` = pull cursor.
- **Engine** `syncNow({ now, pullData })`: push ready entries in order (snapshot payload before upload; up to 5 rounds to send rows edited mid-upload); network error → stop, no attempt counted; server rejection → `fail()` with backoff and continue; then pull every registered target in registration order using its cursor. Concurrent calls share one pass (+ one rerun). Never throws; reports to `useSyncStore` (`pendingCount`, `failedCount`, `isSyncing`, `lastSyncedAt`, `lastError`). Messages: "No connection", "Waiting for related changes to sync" (42501/23503).
- **Pull registration**: `registerPullTarget({ table, columns, getCursor, applyRemote })` at store module load (parents before children).
- **Triggers** (`useSyncEngine(enabled)`): on start, app foreground, reconnect (`retryAllNow` first), 1.5 s after new/edited queue entries (push-only), every 30 s while pending.
- **Repository**: `upsertRow(table, row)` (`onConflict: 'id'`), `pullRows(table, columns, since)` (`synced_at > since`, includes soft-deleted rows).
- **Payload rule**: send only client-writable columns — never `synced_at` or generated columns (`is_template`, `estimated_1rm_kg`).
- **UI**: `SyncStatus` line — "All changes synced" / "Syncing…" (only with pending + syncing) / "N changes saved on this phone…" (offline) / "N changes waiting to sync. Retrying automatically." / "N change(s) couldn't sync yet…".
- On sign-out: `App.js` resets stores, `syncStore`, and `queue.clear()`.

Checklist for a new synced table: (1) migration already exists; (2) persisted store `{ [id]: row }`, write locally then `queue.enqueue`; (3) `registerPullTarget`; (4) reset on sign-out; (5) tests like `routineStore.test.js`.

---

## 9. Vercel API (branch `feat/vercel-api`)

- `api/ai-plan.js` — `export default { fetch }` (Vercel's documented format for non-Next projects); logic in `handleAiPlan(request, { env, fetchImpl })` for tests.
  - OPTIONS → 204 CORS; non-POST → 405.
  - 503 if `supabaseUrl`, `supabaseKey` or `geminiApiKey` missing.
  - Requires `Authorization: Bearer <supabase access_token>`; verifies via `GET {SUPABASE_URL}/auth/v1/user` → 401 if invalid.
  - Rate limit 5 requests/min per user (in-memory, best effort) → 429 + `Retry-After`.
  - Body `{ goal, experience, daysPerWeek 1–6, minutesPerSession 20–120 (default 60), equipment[] (non-empty, from the 8 types), notes ≤ 300 }`.
  - Reads built-in exercises with the user's token, filters by equipment (+ bodyweight always), needs ≥ 3.
  - Calls Gemini `POST https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent` with header `x-goog-api-key` (never in URL), `responseMimeType: application/json` + `responseSchema`, temperature 0.4, 25 s timeout.
  - Maps output to `{ plan: { name, description, days: [{ name, items: [{ exerciseId, name, targetSets, repsMin, repsMax, restSeconds }] }] } }`; drops unknown/duplicate slugs, clamps to DB limits, ≤ daysPerWeek days. Errors: 429 quota, 504 timeout, 502 otherwise; no secrets in responses.
- `api/health.js` — `{ ok, service, configured: { supabase, gemini }, model }`.
- `api/_lib/env.js` — `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY` with fallback to `EXPO_PUBLIC_*`; `GEMINI_MODEL` default **`gemini-flash-latest`** (alias; change if Google renames).
- App client `src/services/ai.js` — `getApiBaseUrl()` (env value, or `''` on web, `null` on native = not configured); `generatePlan(input)` throws `AiPlanError(message, status)`. **No UI uses it yet** — the AI planner screen belongs to the UI phase (e.g. "Generate with AI" in the routine list, then save via `routineStore.saveDraft`).
- `vercel.json`: `framework: null`, `installCommand: npm ci`, `buildCommand: npx expo export -p web`, `outputDirectory: dist`, `functions: { "api/*.js": { maxDuration: 30 } }`, rewrite `/((?!api/).*)` → `/index.html`.

---

## 10. Next steps, in order (technical first)

### T1 — finish Vercel (in progress)
1. User restores Supabase, merges PRs, adds Vercel env vars, redeploys.
2. Check `/api/health` on the preview URL → both `true`.
3. Open the web app on the preview URL; sign in with Google (needs the Vercel redirect URL in Supabase).
4. Call `/api/ai-plan` once end-to-end (e.g. from browser console with the session token, or a tiny temporary dev button) and confirm a valid plan comes back. If Gemini errors on the model name, set `GEMINI_MODEL` in Vercel to a current Flash model.
5. PR `develop` → `main` so Production has the app; add the production URL to Supabase redirect URLs; set `EXPO_PUBLIC_API_BASE_URL` in the user's local `.env` and in EAS build env to the production URL.

### T2 — Workout data layer (no UI yet)
- `utils/units.js` (kg↔lb, display rounding to 0.5 kg / 1 lb, input parsing), `utils/oneRepMax.js` (Epley, only reps 1–12), `utils/prDetection.js` (max_weight, max_reps single set, max_e1rm, max_volume per exercise; compare against existing PRs; ignore warm-ups), `utils/streaks.js` (consecutive days + weekly target), `utils/date.js` — all with unit tests.
- `store/workoutStore.js` (persisted): active session (start from routine day or empty), add/edit/delete sets, complete set (timestamp), finish workout (`ended_at`), discard; history; writes locally first, `queue.enqueue` for `workouts` then `workout_sets`; `registerPullTarget` for both; PR rows upserted into `personal_records` on finish (unique per user/exercise/type — reuse existing PR row id when updating).
- Rest timer logic as a pure/testable module (start/pause/skip/add 15 s, based on timestamps so it survives backgrounding).
- **More sync-queue tests** (the user explicitly asked in 6.3): many sets offline then reconnect, edits during upload, server rejects one set, app restart mid-queue, workout + sets order.

### T3 — Body stats + photos
- `store/bodyStatsStore.js` (persisted, synced via queue).
- `services/storage/photos.js`: pick/take photo (expo-image-picker), compress, upload to `progress-photos/{user_id}/{uuid}.jpg` (`upsert:false`), store `photo_path` on `body_stats`, signed URLs (short TTL, cached in memory), delete photo. Offline: queue photo uploads separately (file URI + target path) and retry; body_stats row may sync before the photo — handle missing photo gracefully.
- Tests with mocked storage client.

### T4 — Profile/settings + notifications + theme
- `store/settingsStore.js` (persisted): theme preference (system/light/dark → pass to `ThemeProvider`), unit system, weekly target, reminders; sync to `profiles` (upsert own row; `profiles_row_guard` LWW).
- `services/notifications.js`: permission request, Android channel, schedule/cancel daily workout reminder, rest-timer "time's up" local notification. Note: Expo Go has limited notification support — verify in a dev build/APK.
- Onboarding data path: `onboarding_completed`, goal, experience, units → `profiles`.

### T5 — Build, devices, email
- `npm install -g eas-cli`, `eas login`, `eas build -p android --profile production` (let EAS generate and keep the keystore). Also a `development` build for testing Google sign-in + notifications.
- Test APK on an Android phone: sign in (email + Google), offline logging (airplane mode), sync after reconnect, photos, notifications.
- Supabase custom SMTP (e.g. Gmail App Password: `smtp.gmail.com`, port 465) so any user can receive confirmation/reset emails.
- Optional: Supabase CLI link on the Mac (`npx supabase login`, `npx supabase link --project-ref ndgnpkjvmspgdsrifxbe`, `npx supabase migration list`).

### UI/UX phase (after T1–T5)
1. Install `@expo/vector-icons`; icons on tabs and key buttons.
2. Add Progress and Profile tabs; final tab set: Home, Workout, Exercises, Progress, Profile.
3. Screens: Onboarding, Active Workout (SetRow, RestTimer, finish summary), Workout Summary, Progress (gifted-charts: volume, e1RM per exercise, body weight; PR list; streak; progressive-overload suggestion: if all sets hit repsMax last time → +2.5 kg upper / +5 kg lower, else same weight), Body Stats + Photo viewer, Profile/Settings (theme toggle, kg/lb, reminders, sign out with unsynced warning, account), real Home (today's workout, streak, weekly summary), AI planner screen.
4. Fill Exercise Detail "Your history" (best sets, PRs, e1RM chart).
5. App icon + splash (user may want a custom 1024×1024 icon).
6. Polish: accessibility labels, empty/error states everywhere, tablet layouts, dark mode check, performance.
7. Final release: merge to `main`, production APK, README screenshots, demo script for the instructor.

---

## 11. Conventions you must follow

- Weights stored in **kg**; convert only for display/input.
- e1RM = Epley, reps ≤ 12 only.
- Dates/times stored as ISO strings / `timestamptz`; `measured_on` is a `date`.
- IDs: `newId()` (UUID v4 via expo-crypto) on the device.
- Deletes = soft delete (`deleted_at`) synced as upsert.
- Colors only from theme tokens (`theme.colors.*`) — no hex in screens/components. Typography from `theme.typography`.
- Layout widths: `Screen width="form"` (max 480) or `"content"` (max 960); grids use `useResponsive().columns`.
- Every async screen: `LoadingState` (first load, no cache), `ErrorState` with retry (no cache), `EmptyState` with CTA, `OfflineBanner`.
- Confirmations via `utils/confirm.js` (Alert is a no-op on web).
- Commit message format: `type(scope): summary` + blank line + `Co-Authored-By:` trailer.

---

## 12. Traps already hit (save yourself the time)

1. `.env` values are inlined at **bundle time**: after editing `.env` run `npx expo start --go -c`, fully quit Expo Go, rescan.
2. `expo-dev-client` is installed → plain `npx expo start` shows a dev-build QR (`exp+gymbuddy://…`); for Expo Go use `--go` (or press `s`).
3. iPhone: scan with the Camera app → "Open in Expo Go"; Expo Go must be signed in to the same Expo account as `npx expo login`. If "Connecting…" hangs, use `--tunnel`.
4. Run commands inside `~/GymBuddy`; "Need to install the following packages: expo" means wrong folder or no `npm install`.
5. zsh: no trailing `# comments` in pasted commands.
6. Built-in Supabase email only sends to org members → `email_address_not_authorized`.
7. Supabase Free pauses after ~7 idle days → restore in dashboard.
8. Vercel: `EXPO_PUBLIC_*` env vars must be **non-sensitive**; `.vercelignore` patterns must be anchored with `/`.
9. Child rows uploaded before parents fail with `42501` (RLS check) → engine backs off and retries; always enqueue parents first.
10. ESLint (React Compiler rules) forbids `setState` inside `useEffect` → adjust state during render or derive it.
11. Zustand selectors must not return new arrays/objects every render → select raw maps, derive with `useMemo`.
12. Native-stack headers don't render in Jest → navigate with a `NavigationContainer` ref in tests.
13. `SafeAreaProvider` renders nothing in Jest without the library mock (already in `jest.setup.js`).
14. The queue must hand out copies; snapshot payloads before upload (bug found and fixed in 6.2).
15. Expo Go for SDK 58: available in the stores since late Oct 2026; if "incompatible", update Expo Go or use the web build.
16. Expo's online version API may be blocked in sandboxes → `EXPO_OFFLINE=1 npx expo install …`.

---

## 13. Verification checklist (run before telling the user a step is done)

```bash
npm run lint
npm test
npx expo export -p web
```

Plus, when relevant: Supabase security advisor clean after schema changes; RLS behaviour tested; screenshots or device test for UI work; `/api/health` for Vercel changes.

---

## 14. Prompt to paste into the next AI

> You are continuing my GymBuddy project (CSE-464 Mobile App Development). Repo: https://github.com/NazifaNeloy/GymBuddy, work on `develop`.
> First read `docs/AI_HANDOFF.md` completely, then `CLAUDE.md`. Follow the rules in §0 exactly: one step at a time and wait for my "continue"; technical work first (T1 → T5), UI/UX after; small Conventional Commits on `feat/*` branches off `develop`; run lint, tests and the web export before every commit; never put secrets in code or ask me to paste them in chat; give me exact copy-paste commands for my Mac (zsh, folder `~/GymBuddy`).
> Start with §2 "Blocking right now": tell me what to check (Supabase restore, open PRs, Vercel env vars, health check), then finish T1.
