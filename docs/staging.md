# Staging: test every change before production

Production is the `main` branch on Vercel plus the Firebase project `english-tutor-il-7`.
Staging is the `staging` branch on Vercel (a Preview deployment) plus its own Firebase project
`english-tutor-staging` (alias `staging` in `.firebaserc`). Staging has its own accounts and data, so
nothing tried there touches real learners. Staging builds show an amber **STAGING** label
(`src/components/StagingBadge.tsx`, from `VITE_FIREBASE_PROJECT_ID`).

## Everyday flow

1. Commit the work on `main` (don't push `main` yet: that deploys production). Bring it onto `staging` without leaving `main`, in a scratch worktree:
   ```bash
   git fetch origin
   git worktree add --detach ../stg origin/staging
   git -C ../stg merge --no-ff refs/heads/main -m "Merge main (<what>) into staging"
   git -C ../stg push origin HEAD:staging
   git worktree remove ../stg
   ```
   (Work on another branch the same way: merge that branch instead of `main`.)
2. Vercel builds the staging site (Preview); `gh api repos/{owner}/{repo}/commits/<sha>/status --jq .state` says when it's `success`. Test it there: sign in with a staging account, play the change on a phone.
3. Firestore rules changed? Deploy them to staging first: `npx firebase deploy --only firestore --project staging`, test, and deploy to production (`--project default`) only together with the release, before the push.
4. Happy with it: release to production by pushing `main` (`git push origin main`). `staging` is never merged into `main`: it only carries the merge commits of what `main` already has.
5. Production broke anyway: Vercel dashboard → Deployments → previous production deployment → **Instant Rollback**.

Admin scripts (`setAccess`, `createInvite`, `grantPro`, `resetLearnerPin`, `allowExisting`) act on
production unless `FIREBASE_TARGET=staging` is set (with the staging service-account key in
`GOOGLE_APPLICATION_CREDENTIALS`); each prints the project it is about to use.

`scripts/staging/seedFunnelTest.ts` (staging only; refuses any other project) writes marked test learners (`seed-funnel-*`) for the owner dashboard's Funnel tab, runs the real owner-stats handler before and after, and checks the change; `clean` removes them. It uses the Firebase CLI login: `NPM_GLOBAL_ROOT="$(npm root -g)" npx vite-node scripts/staging/seedFunnelTest.ts run` (or `clean`). It was on `staging` only until 2026-12-21; now it is on `main` too.

Pro is on in every build since the Pro launch (2026-12-09, `IS_PRO_GATING_ON = true` on `main`), so the old staging-only commit `2d7446ec` no longer matters: when merging `main` into `staging`, take `main`'s `proTier.ts`.

What staging does not run: the Vercel crons (production only), real payments (Grow sandbox only).
Read-aloud clips come from the same R2 bucket as production (read only).

## One-time setup

Done (2026-11-13, through the Firebase MCP):
- [x] Firebase project `english-tutor-staging` (Spark plan), web app `EnglishVibe Staging Web`
- [x] Firestore `(default)` in `eur3`, rules + indexes deployed from this repo
- [x] `.firebaserc` alias `staging`

Left (Firebase console, project `english-tutor-staging`):
- [x] Authentication → Sign-in method: Email/Password, Anonymous and Google enabled (2026-11-13)
- [x] Authentication → Settings → Authorized domains: staging branch URL added (2026-11-13)
- [x] Service-account key generated (kept outside the repo; also the `GOOGLE_APPLICATION_CREDENTIALS` key for admin scripts on staging)
- [x] `config/access` = open on staging (2026-11-13), so any staging account can use the app. To test the tester gate itself: `FIREBASE_TARGET=staging node scripts/setAccess.mjs --closed`, then `... allowExisting.mjs --apply <you>`

Left (Vercel project `english-tutor`, Settings → Environment Variables, **Preview** only, branch `staging`):
- [x] The six `VITE_FIREBASE_*` (staging web app config), `FIREBASE_PROJECT_ID`, `FIREBASE_PROJECT_NUMBER` (added 2026-11-13 with `vercel env add <NAME> preview staging`; `VITE_FIREBASE_API_KEY` as `--type config`, it is public by design)
- [x] `FIREBASE_SERVICE_ACCOUNT_JSON` = the staging key, Preview branch `staging` (2026-11-13; checked: the staging funnel counter wrote to `english-tutor-staging`)
- [x] The live `FIREBASE_SERVICE_ACCOUNT_JSON` narrowed to Production only, so other preview branches can't reach live data
- [ ] `OWNER_UID` (Preview, branch `staging`): your uid in the staging project, only needed for the owner dashboard (`/?owner`) on staging. Sign in on staging with Google first, then the uid is in Firebase → Authentication
- [x] Payments (2026-11-16), all set for Preview on branch `staging`:
  - `PAYMENT_PROVIDER=grow-make`, `GROW_MAKE_WEBHOOK_URL` and `GROW_MAKE_API_KEY` (the Make sandbox scenario, `docs/grow-make-setup.md`);
  - its own `PAYMENT_WEBHOOK_SECRET`;
  - `APP_ORIGIN` = the staging URL;
  - Protection Bypass for Automation was already on.
- [x] `APPCHECK_ENFORCE` and `VITE_APPCHECK_SITE_KEY` are Production only, so App Check is off on staging
- [x] Production variables unchanged (only the live service-account key was narrowed from Production+Preview to Production)
- [x] `staging` branch created on GitHub from `main` (2026-11-13); branch URL `english-tutor-git-staging-clear-shield.vercel.app`
- [x] Badge code on `staging` (ae9b3529); the build has it switched on

Optional:
- Custom domain for the `staging` branch (Vercel → Domains → assign to Git branch `staging`).
- Keep Vercel Deployment Protection on Previews, so only you (and people you share a link with) can open staging.
- GitHub branch protection on `main`, so production changes only through a merged pull request.

Google sign-in: `vercel.json` proxies `/__/auth/*` to the production auth domain. Staging uses
`english-tutor-staging.firebaseapp.com` directly as its auth domain, so the proxy is not used there.
If Google sign-in on staging fails in Safari (third-party storage), add a host-conditioned rewrite for the staging host.
