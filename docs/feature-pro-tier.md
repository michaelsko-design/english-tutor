# Pro Tier & Payments (EnglishVibe Pro)

> Backlog: "Define the Freemium vs. 'EnglishVibe Pro' tier boundaries … design the kid-safe 'Ask a Parent on WhatsApp' payment link flow … plan integration with an Israeli payment gateway … and server-verified Firestore subscription status. Also create a coupon system."

Status (2026-10-29): **server payments layer, Phase 1, Phase 2 and Phase 3a built**: checkout, webhook, plan changes, Grow adapter and rules ("Server (built)"), the learner-side gating with its "ask a parent" sheet, switched off (`PRO_GATING_ENABLED = false`), and the parent portal's checkout and Pro lines on the mock provider (dev server only). **Paused** while the owner waits for the business registration and the Grow account to be approved. The live app is unchanged. The phases in "Implementation phases" are the build order.

## Where we stopped (start here in a new session)
**Pro is live in production (2026-12-09):** `IS_PRO_GATING_ON` and `IS_PRO_PLAN_VISIBLE` are `true` on `main`, released together with open access (`config/access.open`). The 18 testers keep comp Pro to 2100 (checked the same day). `VITE_PRO_PLAN_PREVIEW_UIDS` is no longer needed and can be removed from Vercel Production.

**Done**
- Server layer: `api/checkout.ts`, `api/payment-webhook.ts`, `api/subscription.ts`, `api/_lib/proBilling.ts`, `api/_lib/payments/` (Grow + mock), and `firestore.rules` for `entitlements`, `subscriptions`, `checkouts` and `payments` (covered by the rules smoke test).
- Phase 1: learner gating and the kid-safe "ask a parent" sheet, behind `PRO_GATING_ENABLED` (off). Comp grants: `scripts/grantPro.mjs`.
- Phase 2: the parent's checkout, return page and per-child Pro lines (cancel, add or remove a child, the yearly renew notice), on the mock gateway, behind `IS_PRO_PLAN_VISIBLE` (dev server only). Local runs: `npm run dev:emu` serves the payment functions against the emulators.
- Phase 3a, server half: the daily reconcile (`api/pro-reconcile.ts`), seat races closed, `MAX_LINKED_CHILDREN`, the daily cap on unpaid checkouts, one-plan-only renewals, the entitlement in the data export. Details under "Phase 3a".
- **Grow through Make (built 2026-11-13, not yet run against Grow):** `api/_lib/payments/growMake.ts` (`PAYMENT_PROVIDER=grow-make`), owner tasks for what Make can't do (`api/_lib/gatewayTasks.ts`, the owner dashboard's "Grow tasks" card), payment-link notices, standing orders linked on their first renewal. See "Grow through Make" below and `docs/grow-make-setup.md`.
- Tests: unit and component tests for all of it, and `e2e/pro.spec.ts` (learner asks → parent pays on the mock page → map opens → parent cancels). The whole e2e suite passes on desktop and phone (`npm run test:e2e`).

**Waiting on the owner (Track A)**
- Done: the business registration (עוסק פטור 310720370) and the Grow account (commercial terms signed 2026-11-09).
- **Decided 2026-11-13: Grow through Make, not the API.** Grow's API costs ₪250 + VAT a month (about ₪295), charged from the testing stage on. Grow's own Make.com app is free. Webhooks are self-service in Grow's dashboard (rep Shai, 2026-11-13). Move to the API (`grow.ts`, kept) at about 20 families or when manual tasks pile up.
- **Owner, now:**
  - Build the Make sandbox scenario (`docs/grow-make-setup.md`, steps 1–2).
  - Send Grow the open questions: how to trigger a renewal and a failed charge in the sandbox; whether a payment-link standing order runs until cancelled; what Get Payment Link Info returns; the notice format; webhook keys; קבלה with `vatType` 3; where to cancel or change a standing order.
- The contact phone is decided: 055-2903310, the business line (replaced 052-9282667 on 2026-11-20; Grow's customer details must show it too), in `SUPPORT_WHATSAPP_NUMBER`. It must appear on the site's home or contact page. Still needed: the §4.3 site clearing approval for `englishvibe.co.il` once the landing site and legal texts are live.

**Next, in order**
1. **Phase 3a is done.** Left for the owner: listen to the 4 new Hebrew clips, approve the legal drafts (`docs/legal/pro-legal-drafts.md`) and get them a short legal review. The security review's open items are listed under "Phase 3a". `CRON_SECRET` must be set in Vercel for the reconcile (the streak reminder already uses it).
2. **Phase 3b (needs the Make sandbox scenario):** run `create` once and paste the Make output to Claude (personal details blanked), fix the field names, then the sandbox cases in `docs/grow-make-setup.md` step 5 on a Preview deployment, then the Vercel env.
3. **Phase 4:** launch.
4. After launch: coupons, referrals, and the children's friend-invite reward.

## Goal
Most of the app stays free. A paid **EnglishVibe Pro** subscription (monthly or yearly) unlocks the full curriculum and the Pro content packs, full exam prep, more word lists and every theme and mascot. The learner never pays and never sees a checkout. They ask a parent, and the paired parent pays from the parent portal. Only the server decides who has Pro.

## Principles
- **No marketing to the child (the law, decided 2026-11-20).** The Consumer Protection regulations on marketing aimed at minors (1991) bar urging a minor to buy (s.3(4)), to persuade a parent to buy (s.3(5)), or to feel deprived without the product (s.3(6)). So the learner app shows no prices, perks, offers, urgency or "ask a parent" pitch: a Pro part says, factually, that it is in the full plan, with "info for parents" and a link to the parent area to share ("The learner's side" below). All conversion copy (benefits, prices, exam urgency, the Pro week, launch offers) lives only on parent surfaces: `/home/`, the parent area (`/?parent`) and parent emails. The child-facing copy was reviewed against the regulations on 2026-11-20 (`docs/legal/child-facing-pro-review.md`).
- **The payer is the paired parent.** Payment builds on parent pairing (§4.21): the parent's own Google account, `parentLinks/{parent}_{child}`. Links carry a parent code, never a learner uid.
- **The server owns entitlements.** `entitlements/{childUid}` is written only by Vercel Functions with the service account. Clients can read it but never write it.
- **Nothing is taken away mid-progress.** A mission that already has stars stays playable without Pro, and so do exam plans and word lists that already exist. Gating only stops *new* paid content.
- **Gating sits outside the current lock logic.** The progress locks (`isMissionUnlocked`, the Boss star gate, `isMockUnlocked`) keep working as they do. A separate Pro layer is added on top of them.
- **Hebrew copy** that speaks to the learner is gendered (`getHebrewCopy`). Copy that speaks to the parent is gender-neutral plural ("אפשר לשדרג…").

## Decisions
| Question | Decision |
| :--- | :--- |
| Product | One plan, **EnglishVibe Pro**, billed monthly or yearly. The price depends on how many children it covers (1–4; larger families contact us on WhatsApp); see "Pricing and seats". |
| Exam Booster Pass (one-time) | Not now. Exam prep is a Pro feature. It is an open question for later. |
| Gateway | **Grow (Meshulam)** behind a `PaymentProvider` interface, with a `mock` provider for the emulators and e2e. Monthly plans are Grow recurring charges; yearly plans are one-time payments that don't renew by themselves. |
| Where Pro lives | `entitlements/{childUid}`, **not** on `LearnerProfile`. Sync and `mergeLearnerProfiles` are not affected. |
| One subscription covers | 1 to 4 children of the paying parent (seats). |
| Who manages it | **Only the paying parent.** Another parent paired with the same child sees the Pro status but cannot cancel or change the plan (`api/subscription.ts` answers 404 for another parent's plan). |
| Yearly renewal | Yearly plans don't renew by themselves, so Grow sends no reminder. **Our own in-app notice:** from 14 days before `periodEnd`, the parent portal's Pro card shows the end date and a renew button. No email or push to build. |
| Referrals | Parent invites parent. The new family gets 50% off its first month. The inviting parent gets a free month once the new family's first full-price charge goes through. No cap. Children never get paid rewards. |
| Existing users | None yet besides the developer's own children, who get a `comp` grant (`scripts/grantPro.mjs`). Starred missions stay playable for everyone. |
| Rollout switch | `PRO_GATING_ENABLED` (in `config/proTier.ts`) stays `false` until payments work end to end. Until then everyone plays everything. |
| Diamonds-bought items | Separate from Pro. The Sticker Studio Pass (`hasStickerPass`, `data/stickers.ts`) stays a 150-diamond shop item. Diamonds never buy Pro, and Pro never grants diamonds. |

## Tier boundaries
| Area | Free | Pro |
| :--- | :--- | :--- |
| Missions (core curriculum) | **Units 1–2** of every grade (all their missions and Bosses). Grade 1, which has 10 units, gets units 1–5 | Every unit and Boss of every grade |
| Content packs (§4.26), once released | Packs released as **free**: all their units | Every pack, including those released as **Pro only** |
| Themes & mascots (§4.3, §4.17) | **2 themes** (one light, one dark) and **2 mascots**; every other theme and mascot is shown and can be previewed | All 6 themes and all 6 mascots |
| Placement test (§4.8) | ✓ | ✓ |
| Exam prep (§4.9) | Setup, plus the plan's **first day** of practice as a taste | Full plans, every session, the mock exam and the "Exam Ready" certificate |
| School Word Lists (§4.11) | **2** active lists | 10 (`MAX_ACTIVE_LISTS`) |
| Friends Hub & contests (§4.14) | ✓ | ✓ |
| Room, wardrobe, games book, stickers, shop, diamonds | ✓ (shop items still cost diamonds) | ✓ |
| Streak, quests, weekly report, parent portal, reminders | ✓ | ✓ |
| Read-aloud voice, mini-lessons | ✓ for every mission the learner can play | ✓ |

Reasons:
- **Half of every grade is free** (units 1–2 of the four core units). A learner gets a real taste of their own grade, and the placement test's recommended grade is still worth trying. Units 3–4 are the Pro half. Grade 1 has 10 units: the letters (1–4), blending (5–6) and the topics (7–10). Its free half, units 1–5, keeps the whole alphabet and the first blending unit free. Each grade's free units are one config map, so this can be changed per grade.
- **Packs are free or Pro when they are released.** That is a release decision, not a property of the content, so it lives on the `RELEASED_CONTENT_PACKS` entry (see "Content packs" below).
- **Themes are a visible, low-stakes reason to upgrade.** A free learner sees all six and can try any of them, but only keeps the two free ones. The free pair is one playful light theme (Cozy Studio) and one grown-up dark theme (Urban Night), so both young children and older students have a free theme that suits them.
- **Friends and contests stay free** because they are what keeps learners coming back, and contests draw on the learner's own grade, with no paid content needed.
- **Contest questions** come from every unit. That is fine: contests are short, have no hints and are not a way around the mission path.

All limits are named constants in one file, `config/proTier.ts`:
- `FREE_CORE_UNITS_BY_GRADE`: `{ 1: [1, 2, 3, 4, 5] }`, every other grade `[1, 2]` (`DEFAULT_FREE_CORE_UNITS`)
- `FREE_THEME_IDS = ['cozy-studio', 'urban-night']`: one playful light theme and one grown-up dark one
- `FREE_COMPANION_IDS = ['mochi', 'kai']`: those two themes' own mascots (Mochi the Cat, Kai the Raccoon)
- `FREE_WORD_LISTS = 2`
- `FREE_EXAM_PREP_DAYS = 1`
- `PRO_GRACE_DAYS = 3`, and `PAST_DUE_GRACE_DAYS = 10` for a plan whose monthly charge failed (Grow retries it for up to 10 days, which can't be turned off); `graceDaysFor(status)` picks one
- `PRO_GATING_ENABLED`

## Pricing and seats
All prices include VAT and live in `config/proTier.ts` as `PRO_PRICES_AGOROT`, keyed by the number of children (1–4) and period. The server reads them; the parent's plan-and-pay screen only shows them (`quoteProPrice`).
- **Monthly:** ₪39 for the first child and ₪25 for each more.
- **Yearly:** about 9 monthly charges ("3 months free"), rounded down to end in 9.

| Children | Monthly | Yearly | Yearly per month | Saved per year |
| :--- | :--- | :--- | :--- | :--- |
| 1 | ₪39 | ₪349 | ≈ ₪29.08 | ₪119 |
| 2 | ₪64 | ₪569 | ≈ ₪47.42 | ₪199 |
| 3 | ₪89 | ₪799 | ≈ ₪66.58 | ₪269 |
| 4 | ₪114 | ₪999 | ≈ ₪83.25 | ₪369 |

Families with more than 4 children contact us on WhatsApp (a button on the plan-and-pay screen when more than 4 children are linked) for an extended plan.

**Plan-and-pay screen** (`components/parent/ProCheckoutPanel.tsx`, in the parent portal while `IS_PRO_PLAN_VISIBLE`; one screen since 2026-11-18, the separate plan picker step is gone):
- **Billing switch:** חודשי / שנתי (3 חודשים מתנה), yearly by default (a renewal from a child card opens on yearly too).
- **Children:** a checkbox per linked child who can join (`canJoinCheckout`: free, taken off a plan that goes on for others, or a yearly plan near its end; not the children of a cancelled plan while their Pro runs), all ticked at first (up to 4); upgrading from one child's card ticks only that child. Past 4 the other boxes are disabled.
- **Price box** (`ProPriceBox`, `proPlanParts.tsx`): the charge, the per-month rate (yearly), the per-child monthly rate (2+ children), the yearly saving (on monthly, what yearly would save), how the plan renews, and the payment methods.
- **WhatsApp button:** shown when more than 4 children are linked: "צריכים מנוי ליותר מ-4 ילדים? דברו איתנו בוואטסאפ" opens a WhatsApp chat with a prefilled message. The number is `SUPPORT_WHATSAPP_NUMBER` (`config/appInfo.ts`) (for now the owner's private number; replace it with a business number before launch).
- **Payer, terms and pay:** see "Checkout" below. Grow needs the payer's full name and mobile to open a payment link (Make's Create Payment Link requires both), so they can't move to Grow's page.

- **One subscription per paying parent.** `subscriptions/{id}` (server-only) holds:
  - `payerParentUid`, `period`, `seatLimit` (1–4) and `childUids` (at most `seatLimit`).
  - `status`, `periodEnd`, `provider`, `providerRef`, `lastSwapAt`, `freeMonthsBanked`.
  - Every child in `childUids` gets an `entitlements/{childUid}` mirror (`source: 'subscription'`, `subscriptionId`), so the learner app keeps reading one document.
- **Seats need a pairing.** A child can take a seat only if `parentLinks/{payer}_{child}` exists, checked on the server as the parent.
  - A child can be in only one active subscription at a time. `entitlements/{childUid}` already says which one, and `api/checkout.ts` refuses a second one.
  - A parent account can be linked to at most `MAX_LINKED_CHILDREN = 6` children (`api/checkout.ts` checks this; the pairing itself stays as it is).
- **Adding a child** to a monthly plan (e.g. 2 → 3) costs nothing extra now: the new child is Pro at once, and the higher price applies **from the next charge**.
  - The same goes for removing one. A yearly plan only fills the seats already paid for.
  - This needs the gateway to support changing a recurring amount; check it in P3. If it can't, cancel and re-create the recurring payment with the same next date.
- **Swapping a child** means removing one from a seat and putting another in. It is allowed **once every 30 days** (`SEAT_SWAP_COOLDOWN_DAYS`, `lastSwapAt`), on monthly and yearly plans alike.
  - A removed child keeps Pro until the end of the current period, but at most a month, so nothing is taken away mid-month and swapping can't pass a yearly plan's remaining months from child to child.
  - Filling an empty seat (one that was never used, or after adding a seat) is not a swap.
- **The parent portal** shows every seat with the child's name and avatar. Removing a child needs a confirm step. A parent sharing seats with another family would be handing that family visibility and control, which puts most people off.

## Entitlement model
`entitlements/{childUid}` holds one document per learner:

| Field | Type | Notes |
| :--- | :--- | :--- |
| `plan` | `'pro'` | Room for a future pass. |
| `status` | `'active' \| 'past_due' \| 'canceled' \| 'expired'` | `canceled` = won't renew, still Pro until `periodEnd`. |
| `source` | `'subscription' \| 'comp' \| 'coupon' \| 'trial'` | `comp` = free grant (family, testers). `coupon` = 100% coupon, no payment. `trial` = the free Pro week (no grace days). |
| `billingPeriod` | `'monthly' \| 'yearly' \| null` | `null` for `comp`. |
| `periodEnd` | number (ms) | Pro until this time (plus `PRO_GRACE_DAYS`). A far-future value for open-ended `comp`. |
| `payerParentUid` | string \| null | The parent who pays. Shown to that parent only. |
| `provider` / `providerRef` | string | e.g. `'grow'` plus its recurring-payment id. Used to cancel. |
| `updatedAt` | number (ms) | |

- **Client.** A new `services/entitlementService.ts` reads the document with `onSnapshot`, and a new `useEntitlement(uid)` hook does the same. It caches the last value in localStorage (`english_tutor_entitlement_<uid>`) so Pro works offline and the first paint after a restart is right.
- **`isPro(ent, nowMs)`** is a pure function in `data/proGate.ts`: `status !== 'expired' && nowMs < periodEnd + graceDaysFor(status) * DAY_MS`. The server's `isLapsed` uses the same grace.
  - No document means free.
  - A failed read shows the cached value, or free if nothing is cached, and never errors loudly. Losing Pro for a moment offline is better than blocking play.
  - Times use server `ms` timestamps, not local calendar days. This is a billing period, not a learning day.
- **Rules** (`firestore.rules`, a new block after `pushSubscriptions`):
  - **Read:** `request.auth.uid == childUid`, or the reader is a linked parent (`exists(linkPath(request.auth.uid, childUid))`, reusing the parent block's helper).
  - **Write:** `false`. Only the service account writes, and it bypasses the rules.
  - Same for `subscriptions`, `checkouts`, `payments`, `recurringRefs` (and later `coupons`, `couponRedemptions`): no client reads or writes. The return page watches the child's entitlement instead of the checkout.
- **Smoke test** (`scripts/emulator/rulesSmoke.mjs`), a new "entitlements" section:
  - A learner can read their own document.
  - A linked parent can read it; an unlinked user cannot.
  - Nobody can write (create, update, delete).
  - `coupons` cannot be read.
- **Account deletion** (`deleteAccount`) cannot delete `entitlements` from the client, so the daily reconcile (`api/pro-reconcile.ts`) does it: an entitlement whose learner no longer exists is deleted, and their seat is freed (see "Phase 3a").
  - A deleted payer's monthly plan stops renewing in the same run; the children keep Pro until `periodEnd`.

## Gating layer (`data/proGate.ts`)
One pure, tested module. It takes the entitlement and returns decisions; the UI only reads them.
- `canPlayMission(unit, missionId, progress, isPro)`:
  - true if `isPro`, `!PRO_GATING_ENABLED`, the unit is a core unit whose `unitNumber` is in the grade's free core units, the unit belongs to a pack released as free, or `progress[missionId] > 0` (stars kept).
- `canUseTheme(themeId, isPro)` and `canUseCompanion(companionId, isPro)` check the theme or mascot against `FREE_THEME_IDS` / `FREE_COMPANION_IDS`.
- `resolveAllowedLook(profile, isPro)` returns the theme and mascot to draw:
  - It gives the saved choice when it is allowed.
  - Otherwise it falls back to the free theme with the same `isDark`, and to that theme's free mascot.
  - The saved `themeId` / `companionId` are never overwritten, so renewing Pro brings the learner's choice back.
- `canStartExamPlan(isPro)` and `canOpenExamSession(plan, session, isPro)`:
  - Free learners can make a plan and play day 1. Later sessions and the mock show the paywall.
  - A plan made while Pro keeps working until its exam date, even if Pro lapses.
- `maxWordLists(isPro)`:
  - `isPro ? MAX_ACTIVE_LISTS : FREE_WORD_LISTS`.
  - `canAddList` (`data/customWordLists.ts`) gains a `limit` argument. Lists already saved above the free limit stay and can be practised; only adding is blocked.

**Map.**
- `getMapStopStates` (`data/worldMap.ts`) gets a fourth status, `'pro'`. It applies only when the stop would otherwise be `'open'` or `'locked'` and `canPlayMission` is false. Progress order still matters: a Pro stop that is also progress-locked shows `'locked'` to a Pro learner.
- `MapStops` draws a coin with a small "Pro" crown badge, not the grey lock.
- `MissionSheet` shows the Pro card (below) instead of Start.
- `isMissionUnlocked` (`data/milestones.ts`) is not changed.

**Content packs.**
- `ReleasedPack` (`data/curriculum/packs/types.ts`) gains `access: 'free' | 'pro'`, set when the pack is added to `RELEASED_CONTENT_PACKS` (`registry.ts`).
- A Pro pack can be part free with `freeMissions: N`: its unit's first N missions are free (`isFreeMission`, `data/proGate.ts`) and the rest are Pro stops. Such a pack counts as `free` for `getPackAccess` (a free learner can start it), so its new-pack card leads to the map and its word decks are free.
- Pro-only pack units appear on every learner's map as `'pro'` stops, so free learners can see what they would get.
- For a free learner, the one-time `NewPackCard` says the pack is part of Pro and offers the ask-a-parent button instead of "start".
- The "חדש!" banner tag is unchanged.
- §4.26's release steps get one more line: choose `access`.

**Themes and mascots (settings → "עיצוב וקול").**
- Both pickers (the theme buttons in `components/settings/ProfileFields.tsx` and `components/settings/CompanionPicker.tsx`) still show **all** six themes and six mascots. The non-free ones get a small "Pro" crown badge and no grey-out: they should look as good as they are.
- **Preview.** Tapping a Pro theme or mascot as a free learner opens a preview sheet (`ThemePreviewSheet`): a piece of the world map in that theme (`ThemeMapPreview`, drawn with the map's own parts: background, path, landmark, coins, the Boss castle and the mascot on the next coin, which pulses unless reduced motion is on). A Pro mascot is shown on the learner's own map. Settings itself stays in the learner's look; nothing is saved through `handleUpdateProfile`.
  - The sheet has two buttons: "לבקש מהורה" (opens the `ProUpsellSheet`) and "חזרה לעיצוב שלי".
  - The preview is held only in `SettingsView` state and is never written to localStorage or the cloud.
- The free themes and mascots work exactly as today: one tap saves them.
- **Onboarding** (`OnboardingView`) offers only the free themes, and a learner who already has Pro sees all of them. The default stays `cozy-studio` / `mochi`.
- **A lapsed Pro learner**:
  - `resolveAllowedLook` draws the matching free look.
  - The picker marks their saved Pro choice as "שלך עם Pro".
  - Nothing is reset.

**Home.**
- The Play button never points at a Pro mission. Today's mission (`getSuggestedMission`, `data/milestones.ts`) skips Pro-locked missions. When every free mission is done, the hero shows a gentle "you finished the free missions" card that asks a parent.

## The learner's side (changed 2026-11-20)

Replaced the "ask a parent" pitch, for the law above:
- **The parents' info sheet** (`components/pro/ParentInfoSheet.tsx`, opened from every Pro part): heading "תוכן במסלול המלא — מידע להורים", one factual line (read aloud for grades 1–2), and "שיתוף קישור לאזור ההורים". The shared message is informational ("קישור לאזור ההורים ב-EnglishVibe (דוח שבועי ומידע על המסלול המלא): {url}"), not in the child's voice. The link is still `?parent=CODE&pro=1` (or `?parent&pro=1` for a paired parent), so the parent lands on the plans.
- No mascot pitch, perks list, exam pitch or spoken sales line; the 48-hour "send again" card is gone. Other Pro parts (mission sheet, free-missions-done card, word lists, theme preview, Pro pack card) say "כלול במסלול Pro. מידע להורים באזור ההורים." with a "לאזור ההורים" button. `src/data/proAsk.test.ts` fails on "לבקש מהורה", "לשדרג" or "לקנות" in those files.
- Events keep their names: `pro_wall_view` (opened the parents' info), `pro_ask_sent` (shared the parents-area link). `pro_ask_resent` no longer fires.

## Pro week (built 2026-11-20)

A free 7-day Pro week replaces the launch coupon (Grow can't start a standing order with a cheaper first charge, and its coupons don't work on standing orders).
- **The parent starts it**, in the parent area, on a child's card: "שבוע Pro חינם" (7 days, no card, no commitment, back to free by itself). Once per child account: only a child with no entitlement document at all is offered it, and `api/subscription.ts`, action `startTrial` (`api/_lib/proTrial.ts`) checks again (`proTrials/{childUid}`, server only, created once with `exists: false`). Always on, no campaign dates.
- **The entitlement:** `source: 'trial'`, `periodEnd` = start + `PRO_TRIAL_DAYS` (7), `payerParentUid` = the parent. `graceDaysFor(status, 'trial')` is 0, so the week ends on its day; the daily reconcile marks it expired. A trial is no seat (`holdsLiveSeat`), so the parent can buy during it and the paid plan replaces it.
- **The parent area** shows "Pro · שבוע חינם, עד {date}" and, after it ends, "שבוע ה-Pro החינמי הסתיים", each with "שדרוג ל-Pro"; the plan-and-pay screen ticks trial children (`canJoinCheckout`). The end-of-week prompt is the parent's only.
- **The learner** sees a calm home line, "יש לך Pro לשבוע, במתנה מההורים. (עד {date})", and once after it ends "שבוע ה-Pro הסתיים. כל ההתקדמות שלך נשמרה, והיחידות החינמיות ממשיכות כרגיל." (`components/pro/ProWeekCards.tsx`, `data/proWeek.ts`): no countdown, offer or ask. Both are read aloud for grades 1–2.
- Funnel: `pro_trial_start` (the parent started a week).

## The kid-safe "ask a parent" flow (before 2026-11-20, replaced by "The learner's side")
```mermaid
sequenceDiagram
  participant L as Learner app
  participant W as WhatsApp / share sheet
  participant P as Parent portal (/?parent)
  participant API as Vercel Functions
  participant G as Gateway (hosted page)
  L->>L: taps a Pro stop → ProUpsellSheet (no prices)
  L->>API: (no parent yet) createParentInvite → code
  L->>W: share "…/?parent=CODE&pro=1" (or "…/?parent&pro=1" if already paired)
  W->>P: parent opens the link, signs in with Google
  P->>P: confirm pairing (new code) → child's Pro card
  P->>API: POST /api/checkout {childUid, period, coupon?}
  API->>API: verify ID token + App Check, check parentLinks as the parent, price + coupon
  API->>G: create payment page (amount, recurring, invoice details)
  API-->>P: { url }
  P->>G: window.location.assign(url)
  G->>API: webhook (server to server)
  API->>G: confirm the transaction (never trust the body)
  API->>API: write payments/{txn}, entitlements/{childUid}
  G-->>P: redirect to /?parent&paid=<checkoutId>
  P->>P: "מעבדים את התשלום…" until the entitlement snapshot is active
  L->>L: onSnapshot → Pro, map unlocks, short celebration
```

**Learner side: `components/pro/ProUpsellSheet.tsx`.**
- A bottom sheet with the theme's companion, a short gendered line ("רוצה להמשיך להרפתקה הבאה?"), and what Pro opens, as icons: all units and Pro packs, exam prep, more word lists, every theme and mascot. Opened from a theme preview, the sheet leads with the themes.
- One button: "לבקש מהורה" (WhatsApp icon).
- No prices or plans anywhere.
- **No parent paired:**
  - Reuse `createParentInvite` (`services/parentService.ts`), which gives an 8-character code that lasts 2 days.
  - Build `buildParentUrl(origin, code) + '&pro=1'` and share it through `navigator.share`, or `https://wa.me/?text=…` as a fallback, the same pattern as `ShareTextActions` (weekly report).
- **A parent is already paired** (`listParentsOfChild`):
  - Share `/?parent&pro=1`, with no code and no uid. The parent signs in, and the portal opens straight on that child's Pro card. With more than one child, it opens the child list with the Pro buttons shown.
- The message is fixed Hebrew addressed to a parent, e.g. "היי! אני לומד/ת אנגלית ב-EnglishVibe ורוצה לפתוח את כל השיעורים. אפשר לשדרג כאן: <link>", inflected by the learner's gender.
- **Rate limit.** One ask per day per learner (`localStorage`), and the sheet shows "שלחת כבר בקשה היום". This is about kindness to parents, not security; the server does not need it.
- **Exam first** (2026-11-18, `data/examPitch.ts`): with an active exam plan or school word lists, the sheet's first perk names the exam day and days left (or the list count), whatever opened it, and the message says it ("יש לי מבחן באנגלית ב-22.11…"). The report snapshot carries `exam` (day and list count only), and the parent's checkout leads with the soonest exam of the ticked children.
- **Resend** (2026-11-18): the ask is stored per device as `{ dateStr, atMs, focus, resends }`. 48 hours later without Pro, the home card `ProAskReminderCard` offers "לשלוח שוב", which opens the sheet again and makes a new code (the old one has expired); at most 2 resends per ask, never on a day an ask was sent.
- **Guests** (anonymous) are first asked to save the account (`saveGuestWithGoogle` / `saveGuestWithUsername`), because Pro attaches to a uid a guest can lose.

**Parent side: the parent portal (`components/parent/`).**
- `ChildCard` gets a Pro line:
  - Free: "גרסה חינמית" and a "שדרוג ל-Pro" button.
  - Pro: "Pro פעיל עד 12.11.2026 · מתחדש חודשי".
  - Canceled: "בוטל, פעיל עד …".
  - Comp: "Pro (מתנה)".
- **`ProCheckoutPanel`** (new):
  - One screen: the billing period, which linked children take the seats (checkboxes), and the payer's full name and Israeli mobile number (Grow requires both).
  - Monthly vs. yearly, with prices (VAT included).
  - An optional coupon or referral code field ("קוד הנחה"). The price shown after a code comes from the server (`api/checkout` with `dryRun: true`).
  - Opened from a learner's ask, that learner is already checked.
  - The recurring-charge notice and the cancellation terms appear next to the button, as consumer-protection law requires.
  - "המשך לתשלום" goes to the hosted page.
- **Return page** `/?parent&paid=<checkoutId>`:
  - Watches the child's entitlement for up to ~60 s. Then it shows "התשלום התקבל, ההפעלה עשויה להימשך עוד דקה" with a refresh button.
  - A failed or canceled payment returns to `/?parent&paid=<id>&status=fail` and shows a calm retry.
- **"ביטול המנוי"** sits on the Pro card behind a confirm step (as easy to find as the upgrade). It calls `api/subscription.ts`. Pro stays on until `periodEnd`.
- `parseParentParam` / `isParentRoute` (`data/parentLink.ts`) already accept extra params. New helpers `readProIntent(search)` and `readPaidCheckout(search)` sit next to them.

## Server (built)
Built before Phase 1 (server only); the parent UI on top of it is Phase 2. All three functions are POST only. They log a status or a gateway error id, never tokens, payer details or keys, and take injectable deps for their unit tests.
- **`api/checkout.ts` and `api/subscription.ts`** are called by the parent. They use `api/_lib/parentRequest.ts`, shared with `api/parent-reset-pin.ts`:
  - the parent's Google ID token;
  - App Check when `APPCHECK_ENFORCE === 'on'`;
  - the pairing, read from `parentLinks/{parent}_{child}` **as the parent**.
- **Server-only records** are written with the service account (`api/_lib/firestoreAdmin.ts`: `getDocument`, and `commit` for atomic multi-document writes with `exists` / `updateTime` preconditions).
- **The billing model and seat rules** are pure functions in `api/_lib/proBilling.ts`.

**Collections** (all written by the server only):

| Collection | Holds |
| :--- | :--- |
| `checkouts/{id}` | One payment page: `parentUid`, `childUids`, `period`, `seatLimit`, `amountAgorot`, `status` (`pending`/`paid`), `provider`, and the gateway's secret `processId`/`processToken`. |
| `subscriptions/{id}` | `id` = the checkout that started it. Holds `payerParentUid`, `childUids`, `seatLimit`, `period`, `status` (`active`/`past_due`/`canceled`), `periodEnd`, `amountAgorot`, `provider`, `recurringRef`, `billing` (the gateway's opaque transaction ids), `lastRemovalAt`, `lastSwapAt`. |
| `entitlements/{childUid}` | The mirror the learner's app reads (see "Entitlement model"). |
| `payments/{provider}_{transactionId}` | One per charge, created with `exists: false`, so a repeated notification is recorded once. |
| `recurringRefs/{provider}_{ref}` | Maps the gateway's recurring-charge id to a subscription, for the renewal webhooks. |

**Rules.** Only `entitlements` can be read by clients (the learner and linked parents). `subscriptions` and `checkouts` hold the gateway's secret ids, which Grow says must never reach the payer, so nothing can be read there. The parent portal will show the plan from the entitlements, so any plan fields it needs are added there. The rules smoke test covers all of this.

| Function | Does |
| :--- | :--- |
| `api/checkout.ts` | Takes `{childUids, period, payerName, payerPhone, payerEmail?, dryRun?}`. <br>• **Validates:** 1–4 distinct children, each paired with the caller and none holding a live seat. Grow needs a first and last name in letters only, and an Israeli mobile number (`05XXXXXXXX`). <br>• **Prices** the order from `PRO_PRICES_AGOROT`; `dryRun` returns only `{amountAgorot, seatBand}`. <br>• **Opens the page:** writes the checkout, opens the payment page, saves the page's process ids on the checkout, and returns `{url}`. Without a provider, service account or webhook secret it answers 503. |
| `api/payment-webhook.ts` | `?key=<PAYMENT_WEBHOOK_SECRET>` is checked first. <br>• **`source=process`** (Grow's `notifyUrl`, form fields): `cField1` names the checkout. The payment is confirmed by asking Grow about **that checkout's own** process ids (`getPaymentProcessInfo`, and `getTransactionInfo` for the recurring id), never from the body. The amount must equal the checkout's. A child who got Pro on another plan since the checkout keeps that seat; they are left out and listed on the payment (`seatedElsewhere`) for a manual refund. One commit then records the payment (once), the subscription, every seat's entitlement, the recurring ref and the checkout as paid. If that commit is blocked while no payment is recorded, it answers 503 so Grow retries. Then `approveTransaction`; if that fails it is only logged, because Grow keeps the payment either way. <br>• **`source=account`** (Grow account webhooks, JSON, checked by `GROW_WEBHOOK_KEY`): a monthly charge after the first extends `periodEnd` by a month, once per `transactionCode`, and only within 10 days of `periodEnd` (an early one, such as the first charge sent again, is ignored). A failed charge marks the plan and its seats `past_due`; the learner keeps Pro until `periodEnd` plus the grace days, while Grow retries. <br>• Anything it will never act on gets a 200, so Grow stops retrying. |
| `api/subscription.ts` | Takes `{action, subscriptionId, childUid?}` from the paying parent only; another parent's plan answers 404. <br>• **`cancel`:** `updateDirectDebit changeStatus=2` on monthly plans; Pro stays on until `periodEnd`. A yearly plan has nothing to cancel (409). <br>• **`addChild` / `removeChild`:** the seat rules from "Pricing and seats". A monthly price change goes to Grow first (`updateDirectDebit sum`, from the next charge), then the records are saved with an `updateTime` precondition. If the save loses a race, the Grow amount is put back and the call answers 409. |

**Grow (Meshulam)** (`api/_lib/payments/grow.ts`, Light API, FormData POSTs answering `{status, err, data}`):
- **Monthly** uses Grow Billing ("הוראת קבע"), the recurring pageCode `GROW_RECURRING_PAGE_CODE`. Grow charges every month. It notifies `notifyUrl` only for the first charge; later charges and failures come as **account webhooks**, which Grow support must enable and point at `/api/payment-webhook?source=account&key=…`.
- **Yearly** is one regular payment on `GROW_REGULAR_PAGE_CODE`. Grow Billing only charges monthly, so **a yearly plan does not renew by itself**. Renewal is a new checkout, prompted by the parent portal's renew notice (Phase 2); it starts at the old plan's end.
- **Sandbox** `https://sandbox.meshulam.co.il/api/light/server/1.0/` (test card 4580 4580 4580 4580); production `https://secure.meshulam.co.il/...` with `GROW_ENV=production`. Bit, Apple Pay and Google Pay have no sandbox (real charges only).
- **Not yet checked against a real account:**
  - whether `paymentNum` must be set for an open-ended recurring charge (left unset);
  - the exact content type of the account webhooks (JSON and form are both accepted);
  - that `getTransactionInfo` returns `directDebitId` on the first recurring charge.
  Check all of these in the sandbox before going live.

**Provider interface** (`api/_lib/payments/provider.ts`):
```ts
interface PaymentProvider {
  readonly id: 'grow' | 'mock';
  createPaymentPage(input: PaymentPageInput): Promise<{ url; processId; processToken }>;
  confirmPayment(period, page: { processId; processToken }): Promise<ConfirmedPayment | null>; // asks the gateway
  acknowledge(period, payment: ConfirmedPayment): Promise<void>;                             // Grow: approveTransaction
  updateRecurring(billing: string, change: { amountAgorot?; cancel? }): Promise<void>;       // Grow: updateDirectDebit
}
```
- `api/_lib/payments/mock.ts` (`PAYMENT_PROVIDER=mock`, local runs against a `demo-` project only: refused on any Vercel deployment and with the live project id, both of which write to the live Firebase project) treats every page as paid in full. Its page URL is `/?parent&mockpay=<checkoutId>`, the parent portal's test payment page (Phase 2).
- The adapter is picked by `createPaymentProvider` (`api/_lib/payments/index.ts`). A SUMIT adapter would implement the same interface.

**Env** (Vercel Production + Preview, and `.env.local`; listed in `.env.example`):
- `PAYMENT_PROVIDER` (`grow` / `mock`)
- `PAYMENT_WEBHOOK_SECRET`, a long random string carried by both webhook URLs
- `APP_ORIGIN` (required on Vercel: the webhook URL is built from it)
- `GROW_ENV`, `GROW_USER_ID`, `GROW_RECURRING_PAGE_CODE`, `GROW_REGULAR_PAGE_CODE`, `GROW_API_KEY` (platforms only), `GROW_WEBHOOK_KEY`
- The existing `FIREBASE_SERVICE_ACCOUNT_JSON`

**`vercel.json`.**
- `maxDuration` 15 s for the three functions.
- The redirect to Grow is a top-level navigation, so `connect-src`, `form-action 'self'` and `Permissions-Policy: payment=()` stay as they are.
- The page is never embedded in an iframe.

**Not built yet:**
- Asking Grow about a monthly plan whose renewal webhook went missing (the reconcile only reports it; Phase 3b).
- Gateway ids are checked (`GATEWAY_ID_PATTERN`) before they become document ids; Grow ids that don't match are ignored.
- Coupons and referrals (P4).

## Payment methods and invoices
- **Monthly (הוראת קבע) is card only.** Grow's Bit, Apple Pay, Google Pay and Touch services exclude recurring charges (terms §13.2.2, §13.4.2, §13.5.2; Grow confirmed it 2026-11-11). **Yearly** (one payment) can use Bit, Apple Pay, Google Pay or card, listed in that order (the Make adapter sends `transactionTypes` `[6,13,14,1]`; whether Grow's page keeps the order is checked on staging). `PaymentMethodsNote` in `ProPlanPicker.tsx` says so in the picker and the checkout. Apple Pay needs the gateway's domain verification for `englishvibe.co.il`.
- **Invoices.** Both Grow and SUMIT can issue the tax invoice/receipt (חשבונית מס / קבלה) automatically for every charge, including recurring ones, and email it to the parent. Morning (Green Invoice) is needed only if the chosen gateway's invoicing doesn't fit. The invoice name and email are the parent's, from Google, and can be edited on the hosted page.
- Prices are stored in agorot and shown VAT-inclusive.

## Coupons
| Collection | Fields |
| :--- | :--- |
| `coupons/{CODE}` | `type: 'percent' \| 'fixed' \| 'free_months' \| 'comp'`, `value`, `periods` (which billing periods), `firstChargeOnly` (bool), `validFrom`, `validUntil`, `maxRedemptions`, `redeemedCount`, `oncePerParent`, `note` |
| `couponRedemptions/{CODE}_{parentUid}` | `childUid`, `checkoutId`, `at` |

- Codes are case-insensitive A–Z/2–9 and are checked only in `api/checkout.ts`. A wrong or expired code returns one neutral message, "הקוד לא תקף", so codes can't be probed for details. Checkout attempts are rate-limited per parent.
- `percent` / `fixed` lower the first charge (or every charge when `firstChargeOnly` is false, if the gateway supports a changed recurring amount; otherwise first charge only).
- `free_months` pushes the first charge back: the entitlement starts now, and the recurring payment's start date is set later.
- `comp` / 100% creates an entitlement with no payment (`source: 'coupon'`).
- `redeemedCount` is incremented in the same commit that writes the redemption, so `maxRedemptions` holds under races.
- Coupons are made by an admin script, `scripts/coupons.mjs create|list|disable`, which uses the service account like `scripts/resetLearnerPin.mjs`. No admin UI.
- **Promotions** are ordinary coupons with dates and a redemption cap:
  - Launch: "השקה", a cheaper first month (₪9.90 planned) for every parent while the promotion runs. **Decided 2026-11-14:** applied automatically (no code typed), limited by the promotion's dates (for example the first week), not by a count of families. Deferred until Grow answers whether a standing order can charge a cheaper first payment and whether a link can be priced in agorot.
  - Seasonal: back to school (late August–September), before exams and the Bagrut (April–May), Hanukkah, summer.
  - Teachers: a class code, 20% off, one per teacher.
  - Win-back: a one-time ₪19 first month for a parent who canceled at least 30 days ago.
  - A free Pro week, started by the parent ("Pro week" above), replaced the launch coupon on 2026-11-20.
- **Comp grants:** `scripts/grantPro.mjs <username> [--until YYYY-MM-DD]` looks the uid up through `usernames/{slug}` and writes `source: 'comp'`. This is how the developer's own children get Pro.

## Referrals
**Paid rewards go to parents only.** Getting a child to recruit friends so that their parent pays less is a dark pattern in a children's app, and advertising to minors is legally sensitive.

**Parent invites parent.**
- Every paying parent has a personal referral code (`referralCodes/{CODE}` → `parentUid`, server-only) and a WhatsApp share button in the parent portal: "קבלו חודש ראשון ב-50% הנחה עם הקוד שלי".
- **The new family** enters the code in the checkout panel's code field and gets **50% off its first month**, for any number of children. On a yearly plan that is half a month's price off the yearly charge.
- **The inviting parent** gets **one free month of their own plan** (`freeMonthsBanked + 1`) when the new family's **first full-price charge** goes through, i.e. their second monthly charge. For a yearly plan, the reward comes once the yearly charge is past the 14-day cancellation window.
  - Rewarding the full-price charge, not the discounted one, is what makes a cap unnecessary. Faking a family costs ₪19.50 + ₪39 = ₪58.50 to earn one ₪39 month, so it never pays.
- **No cap** on free months. A parent who keeps bringing families earns free Pro, and that is worth it.
- **Free months** push the next charge back by one month each, and a yearly payer's renewal by one month each. If the gateway can't move a recurring date, they are given as a discount on the next charge(s) instead.
- **Checks in `api/checkout.ts` / the webhook:**
  - The new family's children must never have had a subscription.
  - None of them may be linked to the inviting parent.
  - The two parents must be different Google accounts.
  - A card fingerprint, if the gateway exposes one, must differ from the inviting parent's.
  - A parent can't use their own code.
- `referrals/{newParentUid}` holds `referrerUid`, `code`, `status: 'pending' | 'rewarded' | 'void'`, `checkoutId` and `rewardedAt`. A referral is void if the new family cancels before its first full-price charge.

**Children: invite a friend, with no money involved.**
- The existing friend invite (§4.14) stays free. When a friend accepts, the inviting child gets an in-app reward (diamonds, or an exclusive sticker or room item) through `handleUpdateProfile`, at most once per new friend.
- It brings families to the free tier, and some of them upgrade later. Payment never enters the child's side.

## Privacy and legal (checklist before going live)
- **Privacy notice** (`PrivacyNoticeDialog`): a payments paragraph.
  - The parent pays through <gateway>, and card and Bit details never reach the app.
  - The app stores the subscription status, period, payer parent account and payment record ids.
  - Invoices are kept as tax law requires.
- **Data export** (`downloadProfileJson`) includes the entitlement. Account deletion removes it. Payment records keep the amounts and dates with only the uid, no name, as tax records require.
- **Legal texts:** drafted by the developer's assistant (Claude) in Phase 3, approved by the owner before launch:
  - Terms of service: subscription, price and VAT, monthly renewal and cancellation, yearly plans, refunds and the distance-sale cancellation right, seats and swaps, the WhatsApp contact.
  - The privacy notice's payments paragraph (below).
  - The checkout screen's short terms line and consent checkbox.
- **Consumer protection** (Israel):
  - Clear price and renewal terms before payment.
  - Cancellation as simple as signing up (online, from the same screen).
  - Notice before a yearly plan ends: the parent portal's renew notice (see Decisions). No charge renews without the parent, so no renewal consent is needed.
  - The cancellation rights for distance sales. Get a short legal review before launch.
- **Business:** registration (עוסק פטור / מורשה) decides VAT on invoices, and must be settled with the gateway account.
- The contact email in the privacy notice is `support@englishvibe.co.il` (done); set the same address on the gateway's invoices.

## Grow terms that bind us
From Grow's general terms (`TERMSNEW.pdf`) and the signed commercial terms (2026-11-09):
1. **Plan:** 0.75% per transaction (at least ₪0.50 each, Grow 2026-12-01: so 1.3% of a ₪39 charge, and every charge under about ₪67) plus ₪69 a month, which includes 100 transactions or wallet payments and 100 documents; ₪0.50 for each one after that. Prices are before VAT, which an Osek Patur pays and can't reclaim. **The API is extra: ₪250 + VAT a month, from the testing stage on (Grow rep, 2026-11-12); we use Grow's free Make app instead.**
2. **Payout:** money can be used from the 1st of the next month, and goes to the bank account registered with Grow. A transfer costs ₪1.75, with the first 5 each month free. Above ₪50k on the 9th, the money moves to the bank automatically.
3. **§4.3:** each website needs its own clearing approval. Grow's site check (`Site_check.pdf`) requires:
   - a live site that shows everything sold;
   - a details page before payment;
   - a contact phone on the home or contact page;
   - the business address;
   - a terms checkbox on the payment page, with a link to the terms;
   - a link to the terms on the home page.

   The terms must cover:
   - how and when the service is supplied;
   - that buyers are 18 or over;
   - privacy;
   - limitation of liability;
   - cancellation under the 1981 law.

   Review takes 1 to 7 business days.

   **Not needed for us (Grow, 2026-11-24):** Grow told the owner that englishvibe.co.il needs no site check, so it is off the launch gate. The site still meets every point above, and the consumer-protection rules ask for most of them anyway, so keep them.
4. **§11.2.7, §13.8.5.5:** never charge the owner's card or a first-degree relative's card, not even as a test. Grow can reverse the charge. The live test charge follows Grow's guidance.
5. **Recurring charges are card only** (see "Payment methods").
6. **§16.19.3:** there's no 3DS on recurring charges, so chargebacks on monthly plans are ours. Under §16.16, fees are not refunded when a charge is cancelled.
7. **§13.1.5.11:** retrying a failed recurring charge needs the customer's advance, explicit consent. It's in section 7 of the terms and the checkout consent box (`docs/legal/pro-legal-drafts.md`).
8. **§13.8.3:** card statements show `grow-[business name]`. Grow's customer-facing details already hold the name אנגליש וייב (English: EnglishVibe), the phone and `support@englishvibe.co.il`, so the statement will likely read `grow-אנגליש וייב`. Still to be confirmed with Grow. The checkout says what the charge will look like.
9. **Privacy:** Grow (גרואו פיימנטס בע״מ) processes the payer's details for us, and the privacy notice names it.
10. **Documents:** automatic קבלה on every charge, renewals included, to one email address.

## Implementation phases
The server layer (checkout, webhooks, subscriptions, Grow and mock providers, rules) is built. Each phase below ships on its own: `PRO_GATING_ENABLED` and `IS_PRO_PLAN_VISIBLE` stay off until Phase 4, so the live app doesn't change.

**Track A: business setup (the owner, alongside Phases 1–3).**
1. Register the business (עוסק פטור / מורשה). Grow and the invoices need it.
2. ~~Open the Grow account~~ Done (2026-11-09). Waiting on the API rep: sandbox ids (`userId`, a recurring and a regular `pageCode`, the API key), the recurring and failed-recurring webhooks, automatic קבלה, and the API price (see "Where we stopped").
3. A WhatsApp Business number to replace the private one in `SUPPORT_WHATSAPP_NUMBER`.
4. ~~The domain for the contact email~~ Done: `englishvibe.co.il`, `support@englishvibe.co.il`.

**Phase 1: entitlements and gating, switched off (built).**
- New:
  - `data/proGate.ts` (+ tests): free units per grade (units 1–2; grade 1: 1–5), exam prep (setup and day 1), Pro packs, 2 free word lists, the 2 free themes and mascots, `resolveAllowedLook` / `resolveLearnerTheme`.
  - `services/entitlementService.ts` and `hooks/useProAccess.ts`: an `onSnapshot` on `entitlements/{uid}` (only while gating is on), cached in localStorage for offline use. App provides `ProAccessContext` to onboarding, settings and home.
  - `components/pro/ProUpsellSheet.tsx` (+ component test) and `data/proAsk.ts`: the kid-safe "ask a parent" sheet, opened from anywhere on the home screen through `ProUpsellContext`; and `FreeMissionsDoneCard` on the home screen.
  - `scripts/grantPro.mjs <username or uid> [--revoke]`: the `comp` grant (open-ended `periodEnd`).
- Changes:
  - The `'pro'` map status in `worldMap.ts` / `MapStops` (violet coin with a crown) / `MissionSheet` (Pro card and "לבקש מהורה"); starred missions stay playable; the companion and the Play button only point at playable missions.
  - Word lists: `canAddList` / `addWordList` take a limit. Exam prep: `canOpenExamDay` in `ExamPrepHub.startDay` and a Pro button on the plan; `ExamPrepPlan.madeWithPro` (merged in `mergeExamPrep`). `ReleasedPack.access`.
  - Theme and mascot gating: the Pro badges ("שלך עם Pro" on a saved one) in `ProfileFields` / `CompanionPicker`, the map preview sheet (`ThemePreviewSheet`, `ThemeMapPreview`), onboarding offering only the free themes, and `resolveLearnerTheme` in `App` and `DashboardView` (+ a component test that the preview never saves).
- Tests run with the flag on; the app ships with it off.
- Exam plans made before gating is switched on have no `madeWithPro`. **Decided (2026-10-29): they are not kept.** A free learner's existing plan locks from day 2 (days already done stay open) and opens again once they get Pro. No migration is needed.
- Not done here: the new-pack card still says "start" for a Pro pack (its text is read aloud to grades 1–2, so new copy needs Hebrew clips), and the sheet's texts are not read aloud yet.

**Phase 2: parents can pay, on the mock provider (built).**
- **Checkout** (`components/parent/useParentPro.tsx` places the pieces in `ParentHome`): `ProCheckoutPanel` is the one plan-and-pay screen: the period, the children (the price follows the count), the payer's full name and mobile (checked like the server does), an optional e-mail for the receipt (the parent's Google e-mail prefilled; the name is prefilled from the Google account's name when it passes the name check, so a one-word name is left for the parent to type), then `startProCheckout` (`services/proBillingService.ts`) → `api/checkout.ts` → the page's address. Only an `https://` page or our own origin is followed.
- **Steps to paying are counted.** Each step on the way is a funnel count: `parent_pro_signin_done`, `pro_plans_view`, `pro_checkout_submit` (owner Funnel tab, "Parent's way to paying").
- **Return page** `/?parent&paid=<id>` (`ProPaymentReturn`, `data/parentProRoute.ts`): "confirming…" until a linked child's entitlement carries that plan's id, then "Pro is on for …"; after a minute, "still being checked, don't pay again". `&status=cancel`: "cancelled, nothing was charged". A learner's `&pro=1` scrolls to the plans.
- **Each child's Pro line** (`ChildProSection`, from `data/proPlanStatus.ts` over `useChildEntitlements`, live and not cached on the parent's device): free (upgrade, or "add to my plan" when the paying parent has a monthly plan under 4 children, with the new monthly price, or a yearly plan with a paid seat left), a gift (`comp`), or the plan: monthly renewing on a date, cancelled and valid until a date, or yearly valid until a date. Only the payer (`payerParentUid`) gets the controls: cancel the renewal and take a child off a shared plan, each after a confirm step; other linked parents see the status. The plan picker hides once every linked child has Pro.
- **Yearly renewal:** from 14 days before the end (`YEARLY_RENEW_NOTICE_DAYS`), the payer sees "ends on … and does not renew by itself" and "renew for another year", a yearly checkout for the plan's children. The server lets the paying parent's own yearly seats into that checkout (`renewableSeatEnd`, in its last 14 days or grace days), and the webhook starts the new plan at the old `periodEnd`, so no paid day is lost, and takes the renewed children off the old plan in the same write (or a later change to the old plan would rewrite their entitlements). Only a yearly checkout renews: a monthly one would push its first Grow charge a year past the plan's start.
- Entitlements also carry `seatLimit` (the payer's card shows free yearly seats from it); `parseEntitlement` keeps `payerParentUid`, `subscriptionId` and `seatLimit`.
- **Local runs on the emulators** (`npm run dev:emu`): the dev server answers `/api/checkout`, `/api/subscription` and `/api/mock-pay` itself (`api/_lib/devPaymentsApi.ts`, loaded only by `vite.config.ts` in emulator mode): Firestore goes to the emulator as its admin, emulator sign-ins are read without a signature, a throwaway service account, the mock gateway. The mock's page (`/?parent&mockpay=<id>`, `MockPaymentPage`, emulator builds only) has "pay for testing" (→ `/api/mock-pay`, which calls the webhook as the gateway would) and "cancel".
- **Gating on in emulator runs:** `localStorage.english_tutor_pro_gating = 'on'` turns `PRO_GATING_ENABLED` on in emulator mode only, for the e2e and local checks.
- **E2E** `e2e/pro.spec.ts`: the learner taps a Pro stop and asks a parent → the parent pairs, pays monthly on the mock page → the return page confirms → the learner's map has no Pro stops → the parent cancels the renewal.
- Still dev-only: `IS_PRO_PLAN_VISIBLE` keeps the picker and the Pro lines on the dev server until launch.
- **One-parent preview (2026-11-26, for the first real charge):** `VITE_PRO_PLAN_PREVIEW_UIDS` (comma-separated parent Google uids, Vercel Production, read at build time) shows the plans to those parents only (`isProPlanVisibleFor` in `config/proTier.ts`, used by `ParentHome`). The uids end up in the public bundle; they are not credentials. Remove the variable and redeploy after the test charge.
- A parent who buys again for a child whose monthly plan they cancelled starts the new plan now; the rest of the old month is not carried over.
- Known limits (both closed in Phase 3a):
  - A renewal checkout that also adds a free child starts everyone at the old plan's end, so the new child gets up to 14 extra days.
  - Two renewal checkouts paid at the same moment both renew from the same end date (one year for two payments). Paid one after the other, the second is recorded in `seatedElsewhere` for a refund. The cap on pending checkouts per parent (Phase 3) covers it.

**Phase 3a: hardening and legal texts (built; needs no Grow account).**
- **Built:**
  - **Daily reconcile** `api/pro-reconcile.ts` (its own Vercel cron, 03:00 UTC, `CRON_SECRET`; pure rules in `api/_lib/proReconcile.ts`). It looks up which accounts still exist (Auth `accounts:lookup`, 100 at a time; if none is found it changes nothing). A deleted learner's entitlement is deleted and their seat freed: a monthly plan moves to the lower price at the gateway first, or is canceled when no child is left; a yearly or canceled plan only empties the seat. A deleted payer's monthly plan is canceled. A plan or entitlement past `periodEnd` plus the grace days becomes `expired`, except a monthly plan still `active`, which means a renewal webhook went missing: it is counted as `missedRenewals` and logged (Phase 3b asks Grow). Last it checks Make's monthly credits and warns the owner at 70% and 90% of them, once each per cycle (`api/_lib/makeCredits.ts`, `ownerNotices/makeCredits`; needs `MAKE_API_TOKEN` and `MAKE_ORGANIZATION_ID`, docs/grow-make-setup.md section 4); that check never fails the reconcile. Before that it blanks `payerName`/`payerPhone`/`payerEmail` on `checkouts` and `gatewayTasks` 90 days after a plan ended (canceled or expired) while no owner task for it is open, a never-paid checkout 90 days after it opened, and an unmatched-charge task 90 days after it was done (`api/_lib/payerPurge.ts`; privacy notice). Answers `{released, expired, deleted, missedRenewals, overdueTasks, purged, failed, makeCreditsPercent}` (`makeCreditsPercent` null when the check isn't configured or failed).
  - **`expired` subscriptions:** a late Grow charge on one brings it back, but children who got a seat on a newer plan meanwhile are left out (logged for a refund). `cancel` on an expired plan is a no-op.
  - **Seat races:** the webhook writes every new seat with the entitlement's `updateTime` from when it was read (or `exists: false`), and so does `addChild`. Two plans paid at the same moment can no longer both take a child: the later one gets a 503, Grow retries, and the child is listed in `seatedElsewhere`. This closes the double-renewal limit from Phase 2.
  - **Checkout limits** (`api/checkout.ts`, refusals carry a `code` that the parent portal explains in Hebrew): a parent linked to more than `MAX_LINKED_CHILDREN = 6` children (`too_many_children`, 409); at most `MAX_PENDING_CHECKOUTS_PER_DAY = 5` unpaid payment pages in 24 hours (`too_many_checkouts`, 429); a renewal checkout renews one plan's children only, with no new child or second plan (`renewal_separate`, 409), which closes the "14 extra days" limit from Phase 2. Both counts use `FirestoreAdmin.queryDocuments` (one equality filter, no index).
  - **Data export:** `downloadProfileJson` adds `proEntitlement` when the learner has one.
  - **Security review of the payment flow (2026-10-29).** Fixed:
    - A child who got Pro on another plan before the payment loses their seat on the new plan (refunded by hand), but a monthly plan kept billing for them every month. Now `planTerms` in the webhook sizes the plan to the children seated: the recurring charge drops to their price (`updateRecurring` after the commit; if Grow refuses, it is logged "fix it by hand"), or stops when no child was seated. A yearly plan's `seatLimit` shrinks too, so a refunded seat can't be filled again.
    - A checkout is confirmed only by the gateway it was opened on (`checkout.provider`).
    - The cron secret is compared in constant time (`pro-reconcile`, `streak-reminder`).
  - Checked and sound: parent ID tokens (RS256, audience, issuer, expiry, Google sign-in only); the pairing read as the parent, so the rules decide; prices only from `config/proTier.ts`; payments confirmed by asking Grow with the checkout's own stored process ids, the amount matched, recorded once; no client access to `subscriptions`, `checkouts`, `payments`, `recurringRefs`; the mock gateway and the dev payment API can't run on Vercel or against the live project; return and notify URLs built from `APP_ORIGIN` on Vercel; the portal follows only an `https://` or same-origin payment URL; logs carry no payer details, tokens or keys; gateway ids checked before they become document ids.
  - Open, for launch (Phase 4) or the owner:
    - ~~Set `APPCHECK_ENFORCE=on` in Production before switching Pro on.~~ Done: on in Production (checked 2026-11-24).
    - `PAYMENT_WEBHOOK_SECRET` travels in the notify URL's query (Grow can't send headers), so it shows in Vercel's request logs: keep log access to the owner (the Hobby plan has one member), and rotate it if logs are ever shared. To rotate: (1) make a new random value (`openssl rand -hex 32`), (2) set it as `PAYMENT_WEBHOOK_SECRET` in Vercel Production and redeploy, (3) at once change the `key=` in the two Grow dashboard webhook URLs (`source=account`, `docs/grow-make-setup.md`). A payment page opened before the change still carries the old key, so its notice is refused (401): rotate at a quiet hour, then check Grow for payments made in that hour and confirm any unmatched one by hand.
    - Renewal and failed-charge webhooks are trusted on `GROW_WEBHOOK_KEY` plus the secret; a renewal amount that differs from the plan is only logged. Check in the sandbox (Phase 3b) whether Grow can confirm a renewal by API.
    - Refunds for `seatedElsewhere` are manual: watch the logs for "refund needed" (rare: it takes two plans for the same child at once).
    - Any linked parent can read a child's entitlement, which names the paying parent's uid (no name or contact). Accepted.
- **Pro audio (built):**
  - The new-pack card for a Pro pack the learner can't play yet (`getNewPackCopy(..., isProLocked)`, `NewPackCard` `isProLocked`): "N יחידות חדשות מחכות במפה, עם Pro. אפשר לבקש מהורה לפתוח אותן." Its button is "לבקש מהורה" and opens the Pro sheet.
  - The Pro sheet's heading is gendered ("בואי/בוא נמשיך להרפתקה הבאה!") and has a 🔊 for grades 1–2 (`getProSheetSpokenHe`, `useStopSpeechOnLeave`).
  - Spoken lines say "Pro" as `PRO_SPOKEN_HE` (פְּרוֹ) and avoid words spelled the same for a girl and a boy, so no existing clip changed. Both card variants of every pack and both sheet lines are in the Hebrew corpus; the 4 clips are rendered and uploaded. Not yet checked by ear.
- **Legal texts (drafted):** `docs/legal/pro-legal-drafts.md`: the terms of service, the privacy notice's payments section, the checkout's terms line and consent box, the questions for a legal review, and the app changes they need in Phase 4.

**Grow through Make (built 2026-11-13).** Grow's API is a paid add-on, so the server talks to Grow through one Make.com scenario (`docs/grow-make-setup.md`). `api/_lib/payments/growMake.ts` implements the same `PaymentProvider`, with `id: 'grow'`, so the records keep their keys if we move to the API:
- **Opening a page:** `create` → Grow's Create Payment Link. Monthly is a standing order, card only. Yearly is one payment by Bit, Apple Pay, Google Pay or card (that order). Prices are whole shekels, VAT type exempt.
- **Confirming a payment:** Grow sends the notice to our `notifyUrl`. The checkout id comes back in `cField1`, not in the address, which stays under 255 characters. It's trusted only when its `paymentLinkProcessId` and `paymentLinkProcessToken` match the checkout's. Grow gave that token to our server alone, through Make, and it never reaches the browser.
  - A monthly plan's standing-order id comes from the notice or from `info` (Get Payment Link Info).
  - Otherwise, the first renewal or failure links itself. It must match exactly one monthly plan with no id yet, on the payer's phone (and email, when both have one) and, for a renewal, the amount. The checkout keeps the payer's name, phone and email only on this route, for that link and for the owner's tasks.
- **Acknowledging:** `approve` → Approve Transaction.
- **Changes Make can't make** (`canChangeRecurring: false`) become owner tasks in `gatewayTasks/{id}` (server only; rules smoke test). The owner does them in Grow's dashboard and presses Done on the owner dashboard:
  - **Cancel:** the plan is saved as canceled, plus a task "cancel the standing order" with the next charge date. An open amount task is closed (nothing is left to re-price).
  - **A monthly price change:** add or remove a child, a deleted learner (reconcile), or a child seated elsewhere at payment. It becomes an "amount" task (one per plan, `{plan}_amount`). The task keeps what Grow still charges (`chargedAgorot`, the price before the first change the owner hasn't made yet); a price back at that amount closes the task instead (`manualRecurringWrites`).
  - **Refunds:** a child seated elsewhere, or a renewal charged on a canceled plan.
  - **A renewal or failure that matched no plan:** an "unmatched" task.
  - **A standing order running out:** Make can't open one that runs until cancelled (Grow, 2026-11-15). Each makes `GROW_MAKE_MAX_CHARGES` charges (default 36, Make's most with "Custom"). On the renewal that leaves one charge, an "extend" task asks the owner to add as many again in Grow (`extendTask`; counted from the plan's `payments`). Grow (2026-11-29): the 36 cap is Make's; a standing order set up on Grow's site can be unlimited (whether a Make-made one can be switched to unlimited there is still asked).
  - **Fees seen on the first real charge (2026-11-28):** a refund costs the card company's ₪6.90 refund fee and the charge's own fee is not returned (Grow, 2026-11-29); Grow also takes 0.75% of each charge, before VAT. The ₪39 charge refunded the same day left −₪8.73, which fits (₪6.90 + ₪0.50) + 18% VAT, and Grow confirmed (2026-12-01) a ₪0.50 minimum fee per charge, before VAT.
  - **Overdue:** the reconcile counts tasks open for more than 2 days (`overdueTasks`), and the owner card turns red after a day.
- **Account webhooks:** created in Grow's dashboard. `GROW_WEBHOOK_KEY` holds every webhook's key, comma-separated (Grow gives each its own); without it, the secret in the address is the check.
- **On Preview:** the notify URL carries Vercel's automation bypass (`VERCEL_AUTOMATION_BYPASS_SECRET`). It is never added on Production.
- **Env:** `GROW_MAKE_WEBHOOK_URL` and `GROW_MAKE_API_KEY`, one pair per environment; `MAKE_API_TOKEN` (`organizations:read` only) and `MAKE_ORGANIZATION_ID` in Production for the credits warning. Make's API is paid-only from 2026-12-14, so on the free plan that warning stops then (`docs/grow-make-setup.md`, "Make credits warning").
- **Not yet checked against Grow:** these field names follow Grow's docs, which contradict themselves in places:
  - `statusCode` 2 = paid;
  - `directDebitId` in Get Payment Link Info;
  - the failed-charge fields;
  - Approve Transaction's fields.

**Phase 3b: real Grow through Make (code built; needs the owner's Make sandbox scenario).**
- Steps: `docs/grow-make-setup.md`, steps 1–5. The paid-API cases below are kept for a later move to the API.
- Grow sandbox (test card 4580458045804580): a monthly and a yearly payment, the webhook's content type, `paymentNum`, the `directDebitId`, a renewal, a failed charge and a cancel. Fix the adapter where it assumed wrong.
- Check that the invoice is issued and emailed for a sandbox charge.
- Vercel env (Grow ids, `PAYMENT_WEBHOOK_SECRET`, `APP_ORIGIN`, `GROW_WEBHOOK_KEY`) and Grow's origin in the `vercel.json` CSP where the redirect needs it.

**Phase 4: launch.**
- The terms and privacy texts in the app (**built 2026-11-17 from the drafts**: terms links to `/terms/`, the privacy payments section, the checkout's renewal line and consent box, `acceptedTerms` required and `termsVersion`/`acceptedAt` saved on the checkout). Left: the lawyer's changes, bumping `TERMS_VERSION` with them. Details in `docs/legal/pro-legal-drafts.md`, section 5.
- `comp` grants for the family's children, then `PRO_GATING_ENABLED` and `IS_PRO_PLAN_VISIBLE` on.
- Live Grow keys: one real low-price charge, check the invoice, refund it by hand.
- Check on desktop and phone, then push.

**After launch (not needed to ship):** coupons and promotions (`coupons` / `couponRedemptions`, `scripts/coupons.mjs`, the code field), parent referrals (`referralCodes` / `referrals`, the reward in the webhook, the share card), and the children's friend-invite reward.

## Open questions
- Friend-invite reward for children: how many diamonds, or which exclusive item?
- Bring back a one-time "Exam Booster Pass" (e.g. 30 days of exam prep) later?
