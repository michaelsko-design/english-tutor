# EnglishVibe — Developer Cheat Sheet

Hebrew-first, gamified English-learning web app for Israeli students, grades 1–12 (`APP_NAME` in `src/config/appInfo.ts`).
**Full architecture and feature specs: `docs/architecture.md`** (read only the section you need, e.g. `grep -n "^### 4.20" docs/architecture.md`).

## Core Stack
React 18 + TypeScript, Vite 6, Tailwind CSS 3 (`darkMode: 'class'`, set from the theme), Firebase (Auth + Firestore, project `english-tutor-il-7`), Azure Neural TTS (rendered MP3 clips + `/api/tts` Vercel Function), Vitest. Deploy: Vercel; **a push to `main` deploys to production.** Changes are tried on staging first: branch `staging` (Vercel Preview) + Firebase project `english-tutor-staging` (`docs/staging.md`).

## Commands
```bash
npm run dev          # Vite dev server
npm run dev:emu      # Vite against the Firebase emulators (port 5173)
npm run emulators    # Auth 9099 + Firestore 8080, demo project demo-english-vibe (needs Java 21+)
npm test             # Vitest: unit (node) + component tests (jsdom, src/**/*.test.tsx)
npm run test:e2e     # Playwright on desktop + phone against fresh emulators (needs Java 21+, firebase CLI)
npm run lint         # ESLint
npm run typecheck    # tsc -b
npm run build        # tsc -b && vite build  (run test + build before committing)
npm run tts:check    # phrases without a read-aloud clip
npm run tts:render   # English clips in the new sound: plan only; -- --max-chars N renders (owner-approved batch)
npm run tts:upload   # upload clips to the R2 bucket (skips existing; --force replaces, --dry-run counts)
node scripts/emulator/rulesSmoke.mjs   # firestore.rules vs. running emulators
```
Emulator testing: never sign in or create accounts against the live Firebase project. Use the emulator user `emutest` (PIN in gitignored `.claude/test-user-emulator.md`); steps in `docs/architecture.md` §8.

## Essential Rules

**TTS corpus** (any change to English text the app reads aloud):
- **English clips: new sound only (owner decision 2026-11-28; overrides the `tts:render` steps below).** Every English clip is rendered the new way: Azure `en-US-AvaNeural` at 48 kHz, then high-pass 85 Hz + gentle compressor, encoded 44.1 kHz mono at 64 kbps, as `TTS_AUDIO_VERSION` 2 (listening test "G"). Never render English clips with the old Jenny/24 kHz settings, which wastes Azure characters. Built into `npm run tts:render` (`scripts/tts/englishSound.ts`). Azure is on the **free tier, shared with the live `/api/tts` voice** (0.5M characters a month on paper, but 1.2M in November went through), so **each render batch needs the owner's approval first**. `npm run tts:render` alone prints the plan and calls nothing. A batch is `npm run tts:render -- --max-chars <approved>`, live content (`--scope live`) first, unreleased packs later. Then `npm run tts:upload`. The switch to v2 was made 2026-12-02 (`docs/architecture.md` §4.20, "English clip sound"). Gemini Hebrew renders are not affected. There is only one English voice (female); the boy voice was retired.
- Hebrew shown to grades 1–2 is read aloud too (Feature 47): it must be built by the generators `scripts/tts/hebrewCorpus.ts` runs (or added there), and rendered with Gemini's batch API: `npm run tts:render:he -- submit` (`submit general [--skip "<text>"]` sends only the shared lines, not a unit's), then `-- collect` when `-- status` shows it done (needs `GEMINI_API_KEY` in `.env.local`).
- Fixed spoken text must be in `scripts/tts/corpus.ts` (new data file or new `onSpeakEnglish(...)` call on fixed text → add it there). Learner-typed text is not.
- After editing curriculum, mini-lessons, exam banks, vocabulary, room/wardrobe names, voice messages, dream words (the render step is an owner-approved batch, `--max-chars N`): `npm run tts:check` → `npm run tts:render` (needs `AZURE_SPEECH_KEY`/`AZURE_SPEECH_REGION` in `.env.local`) → `tts:check` again → `npm run tts:upload` (clips live in the Cloudflare R2 bucket, not in git or the Vercel deployment; needs `R2_*` in `.env.local`) → commit the new `public/tts/manifest.json`, after the upload, so the app never lists a clip that isn't online. The app reads clips from `VITE_TTS_CLIP_BASE_URL` (set in Vercel Production + Preview and `.env.local`).
- Changing voice/SSML (`api/_lib/azureTts.ts`) means bumping `TTS_AUDIO_VERSION` in `src/services/tts/ttsText.ts` and re-rendering everything. Changing only the Hebrew clips' sound (`scripts/tts/geminiTts.ts`, or the niqqud in `scripts/tts/geminiSpelling.ts`, checked by ear) bumps `HEBREW_AUDIO_VERSION` instead and re-renders with `tts:render:he`. `api/_lib/hebrewPronunciation.ts` (IPA) only shapes the online Azure fallback. A Hebrew word in English text said wrong ("sukkah") goes in `ENGLISH_WORD_IPA` (`azureTts.ts`) without a version bump: `npm run tts:render -- --redo <word> --max-chars <approved>` re-renders only its clips and bumps their revisions, then `npm run tts:upload -- --revised --voice female`. `--redo-exact "<text>"` (repeatable) does the same for exactly that phrase, e.g. one letter clip `"[letter:a]"`.
- A clip re-rendered after it shipped (`npm run tts:render:he -- redo "<text>"`) keeps its file name, so `redo` bumps its revision in `src/services/tts/clipRevisions.ts` (adds `?r=N` to its URL); commit that file, and run `npm run tts:upload -- --force` to replace the clip in R2, or devices keep the old take for a year.
- Lines that open with a shared phrase (`HEBREW_OPENERS` in `ttsText.ts`: "מעולה!", "כל הכבוד!", …) are two clips, the opener and the rest, played one after the other; "מעולה!" has a girl and a boy clip. A new opener is added to that list; `npm run tts:cut:he` makes the opener and rest clips by cutting the clips already rendered whole (no API call), and only what it cannot cut is rendered. Lines that end with a shared sentence (`HEBREW_CLOSERS`: "נסי שוב!", "נסה שוב!", "נסו שוב!", "אמרי את המילה לאט ונסי שוב!", …) are split the same way: the line, then the closer (one picked take each); `npm run tts:cut:he:parts` cuts the line's own clip out of the whole clip. An English word before a shared middle (`HEBREW_SHARED_MIDDLES`: "card היא מילה אחרת מהרשימה.") is its own clip in the same Gemini voice, rendered alone with `npm run tts:render:he -- submit lead` (`submit --only "<text>"`, repeatable, sends only the missing lines that start with that text) (never the Azure voice: the owner's choice).
- Hebrew clips are reviewed by ear with `npm run tts:review:he` (mark good/regenerate, then `tts:render:he -- regenerate` + `collect`, compare, upload with `--force`); commit `scripts/tts/hebrewReview.json`. Phone review (mark only, `docs/hebrew-review-phone.md`): after a render, `redo` or upload run `npm run tts:review:he -- sync` (also takes the phone marks into the JSON).
- All read-aloud goes through `getTtsService().speak(...)`; 🔊 buttons use `useSpeechToggle`; screens that read aloud use `useStopSpeechOnLeave`.

**Mission tiers** (Explorer / Challenger / Master are different questions; `docs/architecture.md` §4.5.1 has the contract and the add-a-mission checklist):
- Every mission's `drillSeed` needs the full `tiers` block (`TierSeeds` in `data/curriculum/types.ts`), including the `core-plus` and `holidays` pack missions; `tierSeedLint.test.ts` enforces it (`REQUIRE_ALL_TIER_SEEDS` stays `true`). Master must not reuse Challenger's sentence, rule or story. Step builders are in `src/data/tierSteps/`.
- Stars are per tier (`missionTierStars`, merged in `mergeLearnerProfiles` via `mergeTierStars`); `missionProgress` stays the best over tiers. Old profiles are credited by `getMissionLadder` (preferred tier and all below).
- New or changed tier Hebrew: review with `npm run review:he-tiers` (import fixes with `-- import <file>`); a pack's lessons, exam bank and decks with `npm run review:pack-he -- <pack id>`; check Challenger distractors with `npm run review:cloze`. Then the TTS release order above.
- Play-test in Playwright inside the emulators: `npx firebase emulators:exec --only auth,firestore --project demo-english-vibe "npx playwright test <spec>"`; rerun once if the first `page.goto` times out.

**Sentence-builder glossary**: every word of a new or changed sentence-builder sentence needs a Hebrew translation for the hint's translate icons: add it to `src/data/wordGlossesExtra.ts` (or the mission vocabulary); `npm test` (`wordGlosses.test.ts`) fails on a missing one. Only people's names are exempt.

**Profile sync**:
- Every local change goes through `App.handleUpdateProfile` (activity log + diamond ledger recorded there).
- **A new `LearnerProfile` field must be added to `mergeLearnerProfiles`** (`services/cloudSync.ts`) or a sync drops it. Dates are local calendar days (`utils/dates.ts`), never UTC.
- Never save before the cloud profile loaded (`isCloudLoadedRef`). Diamonds merge via `diamondLedger`; streaks via `mergeStreakStats`. A change the cloud never got is kept on the device (`services/unsyncedProfile.ts`) and merged back at the next sign-in.
- New Firestore access → update `firestore.rules` and run the rules smoke test. While the app is in the closed early-tester phase (`config/access.open` false), new learner-facing paths must also require `isAllowed()`; the gate, tester tools and the public-launch checklist are in `docs/early-testers.md` and `docs/architecture.md` §4.31.

**Hebrew RTL & inflection**:
- `<html lang="he" dir="rtl">`. English text gets `dir="ltr"` + `lang="en"`, or `dir="auto"`, or `<bdi>`; English inside Hebrew strings uses `isolateLtr` / `isolateEnglishRuns` (`utils/bidi.ts`).
- Hebrew addresses the learner by gender (`girl`/`boy`): use `getHebrewCopy` / `inflectHebrew` / the `he` template (`utils/hebrewGender.ts`). Hints, lessons, tour and exam-bank Hebrew are **gender-neutral plural** ("שימו לב", "כדאי…") and must be unchanged by `inflectHebrew` (tests enforce it).
- Minimum text size `text-xs` (12px). Honor reduced motion (`usePrefersReducedMotion`).

**Legal check** (every new feature, change or fix, before it's called done):
- Ask: is it legal? Check it against Israeli law for a paid children's service: Privacy Protection Law + Amendment 13 (what data is collected, from whom, why, how long kept, who it's shared with, children's consent via a parent), Consumer Protection Law (prices, cancellation/refund rights, honest marketing, no dark patterns), Equal Rights for Persons with Disabilities (accessibility), the Spam Law (§30A: messages/emails need consent), and copyright/licences for any content, art, fonts or audio.
- Ask: does it change what the legal pages or documents say? They must stay true to what the app actually does: privacy notice (`src/config/privacyNotice.ts`, shown in-app and on `/privacy/`), terms (`/terms/`), refund policy (`/refunds/`, `docs/legal/Service and Refund Policy.md`), accessibility statement (`/accessibility/`, `docs/legal/accessibility-statement.md`), site facts (`src/site/siteContent.ts`), database definition (`docs/legal/database-definition.md`), Pro drafts (`docs/legal/pro-legal-drafts.md`). New data field, data recipient/processor (new third-party origin too), payment/price/plan change, new message to parents, or new tracking → the matching page needs an update.
- Changing the privacy notice's or terms' text means bumping `PRIVACY_VERSION` + `PRIVACY_UPDATED_HE` or `TERMS_VERSION` (`config/appInfo.ts`).
- Say the result in the wrap-up: "legal: no impact" or what changed / what still needs the owner's decision. No lawyer is involved for now (owner, 2026-11-29): never add lawyer action items; flag anything uncertain as the owner's decision, and never present legal wording as final legal advice.

**Docs update** (after every successful implementation or fix): update the docs it touches — `docs/architecture.md` (the feature's section), any feature/legal doc under `docs/`, this file if a rule or command changed — and `backlog.md` (move finished items to Completed, keep only what is left open, add follow-ups found along the way). Commit the doc changes with the work.

**Owner Dashboard sync**: whenever a new feature or fix is planned or completed, a metrics/launch analysis is done, or marketing/market-research decisions change, update `src/data/ownerCommandCenter.ts` (update `COMMAND_CENTER_UPDATED_AT`, remove or mark completed items from `OWNER_ACTION_ITEMS`, add newly discovered product/marketing action items, and append new launch-review snapshots or template updates) so the Owner Dashboard always stays the single up-to-date command center.

**Conventions**: internal ids keep old names (`english_tutor_*` storage keys, `@peachnote.tutor.local` sign-in domain); don't rename. New third-party origin → add to the CSP in `vercel.json`. New grade of lessons/exam bank → register in both the loader map and the `index.ts` list (see §4.24, §4.9). **New unit (base or content pack) → its map landmark in all six art sets before release** (`scripts/art/missionArtThemes.mjs` + `renderMissionArt.mjs`; §4.17 "Landmarks for a new unit"; `landmarkCoverage.test.ts` fails without them). Content packs (§4.26) are hidden until released: their content follows every rule above (clips rendered now), and releasing one is `RELEASED_CONTENT_PACKS` + the three `RELEASED_PACK_*` maps. Prefer immutable updates; files < 800 lines.

## Efficiency & Subagent Rules
- No broad repo sweeps: `Grep`/`Glob` for the specific symbol first, then `Read` with `offset`/`limit`. Don't read whole curriculum, lesson, exam-bank, or `public/tts` files.
- Don't open `docs/architecture.md` in full; grep for the section heading you need.
- Use subagents only for genuinely large, independent work. Simple lookups, single-file edits and small fixes are done inline.
- In the browser/preview: query targeted DOM selectors (`javascript_tool` with `querySelector`, `find`, `read_page` with `ref_id`) instead of full page or tree dumps; prefer `get_page_text` over screenshots for text checks. Dock tiles can hide under the sticky header: click via `button[aria-label^="..."]`.
- Report changes as concise diffs/`file:line` references, not re-printed files. Don't restate unchanged code.
