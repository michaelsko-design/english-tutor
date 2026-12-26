# Social posts: how they are made

Media for the Facebook page and @englishvibe.il, from the owner's media brief. Pilot (2026-12-25): V1, V3, P1, P2 in `out/`; post texts in `posts.md`.

1. Capture the real app at 3x against the emulators (never the live project), into `shots/`:
   `npx firebase emulators:exec --only auth,firestore --project demo-english-vibe "npx playwright test -c marketing/social/capture/playwright.social.config.ts"`
   (add a spec name to run one). The report must be captured on a Friday or Saturday.
2. Render: `node marketing/social/renderSocial.mjs --only v01` (or `v03`, `p1`, `p2`; `--stills 1,8 --out <dir>` for checks). No dev server, no paid API. It fails when a text leaves the area Reels keeps clear, or is covered.

Files: `videos.js` (storyboards), `player.js` (draws a moment), `video.html` / `images.html` (layouts), `brand.css` (the Facebook cover's look). A new video is a new capture spec plus an entry in `videos.js` and in `VIDEOS` (`renderSocial.mjs`).

## What is demo data
- The learner "נועה" is invented. Her report was written into the emulator: 5 of 7 days, 9 sessions, only missions a free account can play. The app computed everything else.
- The voice step: the browser's speech recognition was scripted to "hear" the right word. The app's scoring and screen are real, but nobody spoke.
- One wrong answer was given on purpose (93%).
- Every piece says "צילום מהאפליקציה, פרופיל לדוגמה".
- Taps, rings, captions and the cat were added on top. Captures are cropped and scrolled, not edited.

## Differences from the brief
- A practice session takes up to 5 of the list's words, so nothing says "the whole list".
- The report has no graph. Phones show "שיתוף הדוח" (the share sheet, where WhatsApp is one choice).
- The report shows its dates (20/12-26/12): capture it again if it is posted much later.
- Sound: the approved one-take narration, the app's own effects, Flow's own sound in the opening, and (V2, asked for by the owner 2026-12-25) an upbeat hip-hop beat.
- Music is made by `music/makeBeat.py <video>` from nothing but numbers (no samples, no licence, free): give a video its length, drop, end-card moment and number of bars (about 95 beats a minute), then `music: { file, volume }` in its storyboard. It steps back under the voice (12-18 dB below it in the speech range) and rises between sentences. Never use downloaded tracks without a checked licence. Every video gets its OWN tune, never a shared one (owner, 2026-12-25: watching them all in a row must not be boring): V2 hip-hop (approved), V3 disco-funk, V1 bouncy trap with a music box; a new video needs a new entry in `STYLES`. All three are approved and in `approved/`. The versions without music: `out/no-music/`.

## Filmed opening and cream look (V1, 2026-12-25; replaces what is said above about the purple look and "no narration")
- Look: `looks.css`, cream by default (owner's choice). V3, P1 and P2 were moved to it on 2026-12-25 (V1's picture was approved that day).
- Opening: our 3D clip (`hook3d/scene.js`, `renderHook.mjs --flow`) -> Google Flow, run by the owner (`hook3d/flow/HOW_TO.md`) ->
  `python hook3d/finishTake.py <take>` (from this folder: covers the notch, lays the real app on the phone, 24 to 30 fps) -> `renderSocial.mjs --only v01`.
- One take of each prompt was enough; take B1 (sparks) is used. The block and whoosh sounds are the take's own.
- The opening is AI-generated, realistic-looking video: turn on the AI label when posting to Facebook and Instagram.
- Narration: three reused takes from the word-list ad, plus new lines from `voice/socialVoBatch.ts` (batch API only, one take per line, paid: owner's OK first). The owner listens before a line goes into a video. `v1-spell-1-fast.mp3` is take 1 at 1.15x.
- App screens: V1 shows whole captures in a phone of real proportions (`isPhone` in `videos.js`), which starts exactly where the filmed phone ends and shrinks into place. The owner rejected the cropped card, so V3, P1 and P2 use whole phones too. V3's report scrolls inside the phone (`scroll` on a shot: the tall capture moves under the phone capture's fixed header; the app's own limit is 497). V3 still opens with text and the cat; a filmed opening is the next step.
- Re-recording only the typing: `TYPE_ONLY=1` before the capture command writes `shots/wordlist-typing/`; copy its `type-*.jpg` into `shots/wordlist/` and its `typeFrames`, `saveBox` and `sheets` into that `meta.json`, then run `finishTake.py` (the phone shows `type-000`) and render.
- One take for a whole clip (`v1-full`, `v3-full`), never line by line: the lines came out with different voices and pace (owner, 2026-12-25).
- V1's scenes follow its approved recording (`v1-full-1.mp3`, 15 s): `sentences()` in `videos.js` places each sentence and changes only the pauses. Record first, then set the scene times from the measured pauses.
- Exciting voice: the owner wants fast, excited narration in all coming clips. `style` on a line in `voice/socialVoBatch.ts` (Google's `speechMetadata.style`, works in batch). First used for `v1-full`. A line that is still slow: `ffmpeg -af atempo=1.15`.
- New sound under an approved picture: `renderSocial.mjs --only v01 --sound-only` (seconds, the picture is copied as it is). The effects are lowered while the narrator speaks.
- V3 was approved on 2026-12-25 (`out/v03-weekly-report.mp4`, 16.6 s). Its take is finished by `python hook3d/finishReport.py hook3d/flow/from_flow/v3_take1_8f4414b7_1080p.mp4` (from this folder; needs `hooks/v03-flow` and `hooks/v03-labels`, see its top): it adds the letters, ticks and app, and repairs what Flow got wrong (it painted other days than the report shows and sent a light from Saturday; its lights stood on the boxes like candle flames for five frames, which are cut). A test: add `<folder> 74,80,90` for only those take frames. Titles above a filmed phone take a `size` in `videos.js`.
- **Every video gets a filmed opening** (owner, 2026-12-25): 3D clip, one Flow take, finished here; never text and stickers alone. Each has its own idea that is understood at a glance.
- **`approved/` holds only the final versions the owner approved** (videos and images), copied there from `out/` under a clear name right after the approval.
- V3's opening (2026-12-25): seven boxes א׳ to ש׳, five turn orange with a tick like the report's week, their light wakes the phone. Candles were rejected (Hanukkah), flower pots too (nobody reads them as days): show the thing itself, not a symbol of it. Clip and prompt: `hook3d/flow/clips/v03_hook.mp4`, `hook3d/flow/HOW_TO_v03.md`. New openings start from `hook3d/kit.js` (phone, lamp, lens, landing) plus an entry in `OPENINGS` (`renderHook.mjs`); record the narration first and take the times from it.

## Openings of the remaining videos (ideas, each needs the owner's yes before it is built)

- **V2, 5 minutes a day**: a wobbly tower of thick workbooks fills the desk; an orange kitchen timer set to 5 slides in and knocks it over; the phone lands beside it with today's mission. The "5" is added here, not by Flow.
- **V4, gaps in middle school**: a staircase of books marked ה׳, ו׳, ז׳ whose last step is as high as a wall, a school bag stuck in front of it; the missing steps slide in and the bag hops up.
- **V5, test coming**: a wall calendar with one day circled in red and "מבחן"; the days before it fill with ticks one by one, and the red circle turns green.
- **V6, speaking**: the word hello written in a notebook; its letters stand up from the page and jump into a microphone, which lights up green.
- **V7, can't read yet**: headphones land on a closed picture book; it opens and its pictures pop up as the sound waves come out.
- **V8, the room**: diamonds fall on a phone lying flat; a small furnished room unfolds out of its screen like a pop-up book.

## V2 plan

Screens: `capture/captureMission.spec.ts` → `shots/mission-explorer/` (V2, P3, P7) and `shots/mission-challenger/`; demo learner מאיה, grade 5 (the brief names nobody for this grade). For quick tries in a row, run the emulators and dev server on 5179 and set `CAPTURE_REUSE=1`.
Scenes: opening → `home` (today's mission) → `step1-0`/`step1-ok` (rabbit picture) → `step2-0..5`/`step2-ok` (sentence) → `victory` (3 stars, 24 diamonds) → `victory-gift` → `room-final` (robot on the shelf) → end card. Narration: take 1 (`v2-full-1.mp3`) was turned down by the owner: flat ending, and it named the robot, while the prize is a different one each time. Take 2 (`v2-full-2.mp3`, approved 2026-12-25) says "ומקבלים פרס!" with a rising finish. Never name one prize in the narration; the robot is only what the screens show. The opening is timed so "זה הכול!" falls on the phone's landing (1.38 s). Leave a longer pause before the second sentence.
Opening: `hook3d/sceneTimer.js`, `flow/HOW_TO_v02.md`; Flow's take `v02_5e6c2e52` (the timer comes half a second later than ours) is finished by `hook3d/finishTimer.py`: the "5" follows the timer's face, the button on top stays steel, the app on the phone.
Video: `out/v02-daily-mission.mp4`, 17.4 s, storyboard `v02-daily-mission` in `videos.js`. Approved with music 2026-12-25, copied to `approved/`.
Do not show `step5-0`: the picture carries the text of another level's story.

## P3 and P7

Built 2026-12-25 from `shots/mission-explorer/` (`images.html`); approved 2026-12-25, copies in `approved/`.

## V4 plan (started 2026-12-25)

Learner איתי, grade 8. `capture/capturePlacement.spec.ts` -> `shots/placement/` and `shots/placement-map/` (also for P5).
Scenes: opening -> `test-intro` -> `test3-0`/`test3-ok` ("proud", he knows it) -> `test4-0`/`test4-ok` (too hard: "לא יודע") -> `result` (grade 7 instead of 8) -> `lesson-idea` (the little -s) -> `lesson-try-0`/`lesson-try-ok` -> the map with a finished unit -> end card.
Not Past Simple, the brief's example: in grade 7 it is unit 3, and only units 1-2 are free. The little -s is mission 1 of grade 7, where the test really sends him, and it is free.
The test's answers were scripted to settle on grade 7 (5 of 10); the app worked out the result. Later progress on the map was written into the demo profile.
Opening: `hook3d/sceneStairs.js`, `flow/HOW_TO_v04.md`. Narration `v4-full-1.mp3` approved 2026-12-25. Flow take 2, finished by `hook3d/finishStairs.py`. Tune: `dembow` in `music/makeBeat.py`.
Video: `out/v04-closing-gaps.mp4`, 18.6 s, storyboard `v04-closing-gaps` in `videos.js`. Approved with the raccoon 2026-12-25, copied to `approved/`. P5 (`p5-level-test` in `images.html`, from `test4-0` and `result`) approved the same day. Mascot rule (owner, 2026-12-25): a piece that shows the older learners' dark design gets its raccoon, not the pink cat: `mascot: 'teen'` in the storyboard, pictures in `shots/mascot/` (`capture/captureMascot.spec.ts`).

## P4 + V8 plan (started 2026-12-25)

Screens: `capture/captureRoom.spec.ts` -> `shots/room/`, demo learner מאיה (grade 5), like V2, whose `mission-explorer/victory` V8 uses. Pink cat, not the raccoon (young design).
Before the shop's holiday items: the bought card stands low in the picture, so the menorah stays out. Never use the girl or boy avatar in the room: the clothes hang apart from the head.
P4: `p4-my-room` in `images.html`, approved 2026-12-25 with the headline "ומעצבים חדר אישי" (owner's wording), in `approved/`.
V8 scenes: opening -> `room-0` -> `victory` (24 diamonds) -> `shop-bike` -> `say-0`/`say-1`/`say-ok` (says "bike") -> `room-1` -> `shop-fox` -> `room-2` (the fox lives there) -> end card.
Opening: `hook3d/sceneRoom.js`, `flow/HOW_TO_v08.md`. Narration `v8-full` in `voice/socialVoBatch.ts`: take 1 said "prit" (wrong niqqud: singular is פָּרִיט), take 2 `v8-full-2.mp3` sent 2026-12-25; approved. `out/v08-room.mp4` approved 2026-12-25, in `approved/`. A last sentence is cut at the END of its file, never at the first quiet spot: the soft "f" of "בכיף" was lost once. Flow take `v8_296cd120` is good, finished by `hook3d/finishRoom.py` -> `hooks/v08-film` (115 frames). Storyboard `v08-room` (16 s) and tune `music/v08-beat.wav` (electro swing) are ready; stills checked.

## P6 + V5 plan (started 2026-12-25)

Screens: `capture/captureExam.spec.ts` -> `shots/exam/`, demo learner איתי (grade 8, dark design, so the raccoon). Exam Thursday 31.12, study days 25 and 27-30 (no Saturday), mock score 92%. Recapture if posted long after December (the dates, also on the calendar in `hook3d/sceneCalendar.js`).
Only the first practice day is free: P6 and V5 (picture and post) must say the full plan is Pro.
P6: `p6-certificate` in `images.html`, approved 2026-12-25, in `approved/`.
V5 scenes: opening -> `setup-1`/`setup-2` (date, units) -> `plan-0` -> `day-0-0`/`day-0-ok` -> `plan-done` -> `result` (92%) -> `certificate` -> end card.
Opening: `hook3d/sceneCalendar.js`, `flow/HOW_TO_v05.md`. Narration `v5-full` in `voice/socialVoBatch.ts`: owner's wording, sent to record 2026-12-25; the owner listens before it goes in. Then its own tune.

V5 built 2026-12-25 (`out/v05-exam.mp4`, 15.9 s), waits for the owner (video and narration `vo/v5-full-1.mp3`).
Flow's take `v5_e406e577` had a sixth check mark (on the 17th) and the ring fell off instead of turning green: `hook3d/finishExam.py` repairs both, no second take needed. It also lays on the print (`label-0.png`) and the app.
Its tune: `garage` in `music/makeBeat.py`, the drop on the ring's flip. The end card's Pro line: `endNote` in the storyboard.
