# Ad 1 "The game": what changed against the 20-second v2

Source: `marketing/ad/englishvibe-ad-20s-he-v2.mp4` (`ad.html`, `adTimeline.js`, `renderAd.mjs` in `marketing/ad/`, all left as they were). This folder holds changed copies: `ad.html`, `adTimeline.js`, `renderAd.mjs`.

Render (from the repository root, no dev server needed, no paid API): `node marketing/ad/game/renderAd.mjs` (all four), or `--cut 20|10 --format 916|45` for one, `--stills 2.2,5` for PNG checks.

## Check of v2 against the shared rules

| Rule | v2 | Now |
|---|---|---|
| Captions readable with no sound | Passed (86px, on every scene) | Same captions, 84px |
| Top 14% of 9:16 clear of text | Failed: the caption box sat at y 110–450; the limit is 269 | Captions at y 300–590 |
| Bottom 20% of 9:16 clear of text | Failed: the streak pill, the days row, the grades panel, the report tiles, "Vibe +23" and unit names all went below y 1536 | All text ends by y 1536; only mascots and confetti use the bottom zone |
| First 2 seconds hold the hook | Passed: name and tagline on the cover, then "אנגלית? הכי כיף כשזה משחק!" from 0.7 s | Unchanged |
| End card shows the free line | Failed: no free line | "מתחילים חינם, ללא צורך בכרטיס אשראי" as a gold pill under the tagline, from 18.25 s |

## Changes in the 20-second version

- Narration, sound effects, caption wording, scene order and scene timing are the same as v2 (same takes: `v2-1-1`, `v2-2-3`, `v2-3-2`, `v2-4-3`, `v2-5-name-1`, `v2-5-tag-1`).
- Every scene is laid out again between y 300 and y 1536: cards, option rows, the chest, the days row, the grades panel, the exam list and the report are a little smaller and sit lower; mascots stand below them.
- Map scene: three unit landmarks, not four, and the map scrolls sooner (7.65–9.6 s, was 7.65–12.5 s), so each unit pops between the caption and the grades panel. The fourth unit used to pop under the caption. A unit's name fades as it scrolls into the bottom zone. One "star" sound fewer.
- End card: the free line is added. The badge "נושאים ודקדוק לפי משרד החינוך" is removed, because the shared rules allow the curriculum claim only in its exact wording (it stays, exact, as the caption of the map scene). The two other badges stay.
- 4:5 (1080×1350): the same layout, showing y 240–1590 of the 9:16 frame. Mascots that stand in the bottom zone in 9:16 are smaller and moved up beside the cards, so nothing is cut.

## The 10-second cut

- 0–3.0 s cover and hook with the quiz, 3.0–5.1 s spelling game, 5.1–7.05 s diamond chest with the streak (the streak row plays 0.5 s earlier), 7.05–10 s end card.
- End card: icon, name, tagline, free line and the three mascots; no badges. The free line shows from 8.2 s.
- Narration: lines 1 and 2, then the name and the tagline, from the same takes. No new narration was rendered.

## Left as it was, for the owner to decide

- The scenes are the drawn re-creations of app screens that v2 already used, not captures from the running app (the brief says not to redesign the ad).
- The report card keeps the sample line "נועה · כיתה ד׳ · השבוע" and sample numbers (5/7, 15, 19), and the streak pill keeps "12 ימים ברצף!". They are demo data inside a screen, as in v2; the shared rules forbid invented people and results, so the owner may want the name removed.
- The free line is shown, not spoken: no narration take of it exists, and no new one was rendered.
