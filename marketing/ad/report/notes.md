# Ad 4 (report): notes

Render: `node marketing/ad/report/renderReport.mjs` (opens `report.html` from disk; no dev server, no emulators). The script fails if the font or an image did not load, if copy leaves the card or runs under the bottom strip, or if a card has more than 12 words.

## Claims and their sources

| Claim (as used) | Where | Backed by |
|---|---|---|
| A weekly report for parents ("דוח שבועי להורים") | cards 1–2, ad text | `src/site/siteContent.ts:89` (plan feature, in the free and the Pro plan); screen `src/components/progressReport/WeeklyReportScreen.tsx` |
| The report shows practice days, new missions, stars ("ימי תרגול, משימות חדשות וכוכבים") | card 2, ad text | `WeeklyReportScreen.tsx:146` (ימי תרגול), `:148` (משימות חדשות), `:149` (כוכבים חדשים); all three are visible in the crop on card 2 |
| No advertisements ("בלי פרסומות") | card 3, ad text | `src/site/siteContent.ts:132` (FAQ "זה בטוח לילדים?"). Also: no ad-network script or origin (googlesyndication, doubleclick, adsbygoogle, admob) in `index.html`, `home/index.html`, `vercel.json`, `package.json` or `src/` (grep, no hits) |
| No open chat ("בלי צ׳אט פתוח") | card 3, ad text | `src/site/siteContent.ts:132` |
| No free text between children | ad text only | `src/site/siteContent.ts:132`; `src/data/friends.ts:21-29` (six preset reactions); `firestore.rules:64-66` (only those six are accepted), `:32` (avatar is emoji only) |
| Under 13 the friends area is off until a parent turns it on | card 3 ("מתחת לגיל 13: חברים רק באישור הורה"), ad text (FAQ wording) | `src/site/siteContent.ts:132`; `src/data/friends.ts:95` (`PARENT_APPROVAL_AGE = 13`), `:101-107` (off by default under 13), `:109-123` (turning it on records the parent's approval); tests `src/data/friends.test.ts:300-313` |
| Grades 1–12 ("מכיתה א׳ ועד י״ב") | card 4 | `src/site/siteContent.ts:116` |
| "מתחילים חינם, ללא צורך בכרטיס אשראי" (exact) | card 4, ad text | `src/site/siteContent.ts:22` (`FREE_START_LINE_HE`) |
| Runs in the browser, no download | ad text B | `src/site/siteContent.ts:124` |
| Tagline "לומדים אנגלית בכיף!" | ad text | shared rules in `marketing/ad-briefs.md` |

Not used: prices, the curriculum claim, any quote, user count or result.

## Screens and art

- The report on cards 1 and 2 is `public/site/screens/parent-report.webp`, the landing site's own capture (`scripts/site/captureScreens.spec.ts:130`, a new grade-4 learner in the emulators). Card 1 shows its top part in the phone frame; card 2 is a crop of the same file on the four tiles ימי תרגול / תרגולים / משימות חדשות / כוכבים חדשים. Nothing is redrawn or edited.
- The mascot on card 4 is `public/art/cozy-studio/companion-wave.webp`, the one on the landing page's hero.
- The two crossed-out icons on card 3 are plain drawn icons (megaphone, speech bubble), not app screens.

## Unverified, and things the owner should decide

1. **The capture is thin for an ad.** The seeded learner played one mission on one day, so the report reads 1/7 practice days, 1 practice, 1 new mission, 2 stars. It is true to the app, but a week with several active days would sell the report better. I did not capture a new one (the emulators were off limits for this task).
2. **The capture is low resolution.** Enlarged on card 2 it is soft; labels and numbers are readable at phone size, but not crisp. A new capture at a higher device scale factor would fix this.
3. **The learner's name "נועה" is visible on card 1.** It is the seeded emulator learner (the app's own default example name, `SettingsView.tsx:113`), not a real child.
4. **"Parent turns it on" is not verified end to end.** The code records a parent's approval when the friends area is turned on for a learner under 13 (`friends.ts:109-123`), and the switch is in the app's settings (`src/components/settings/SettingsView.tsx:114-116`). I did not check how the settings confirm that it is a parent who approves (for example a parent PIN), and I did not run the app. The ad says no more than the landing FAQ says.
5. **"No advertisements"** rests on the FAQ and on a grep for ad networks, not on a review of every third-party script.
6. **Only 1:1 was made**, as the brief for this ad asks (1080×1080). The shared rules also list 4:5 for stills; say if the carousel should have it too.
7. **Swipe direction.** The cards are numbered "1 / 4" … "4 / 4" in the bottom strip rather than with dots, because the carousel's swipe direction on a Hebrew phone was not checked.
8. Not checked on a real phone or in Ads Manager's preview; character limits were counted by hand.
