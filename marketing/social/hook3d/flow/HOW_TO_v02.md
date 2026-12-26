# V2's opening shot in Google Flow

Same way of working as V1 (`HOW_TO.md`) and V3.

**Settings:** Video, Omni Flash (video to video), **9:16**, 720p. Upload `clips/v02_hook.mp4`, select its full length (4.5 s), paste the prompt.
No pictures needed. If 9:16 is not offered for video to video, stop and say so.

**Takes:** one. About 14 credits; check the number Flow shows. Download at 1080p into `from_flow/` as `v02_1.mp4`.
If Flow refuses, note its message and don't reword the prompt.

The timer's face is blank on purpose: Flow garbles writing, so the "5 דקות" is added to its take, like the app screen.

## Prompt
> Make this look like a shot from a big-budget family film, real footage filmed with a cinema camera in a bright study room in the afternoon. On a real oak desk stands a tall, wobbly tower of exactly twelve real thick hardcover textbooks in different plain colours, each with two thin cream bands on its spine and real paper pages. A small world globe on a brass stand is behind it on the left and a white ceramic cup with four coloured pencils is behind it on the right. A round, glossy orange kitchen timer with a steel button on top and two little steel feet flies in from the right and hits the tower. The ten upper books burst apart and fly off to the left, out of the picture, heavy and real, their pages fluttering a little; the blue book and the red book at the bottom do not move. The timer drops onto the desk on the right, bounces once and stands still, its round face to the camera. Then a modern black smartphone with softly rounded corners, standing on a small white stand, drops from above onto the blue book, bounces slightly and stands still. The phone's screen lights up, its glow falls on the desk, and the camera moves in close to the phone. Real cloth and cardboard book covers, real wood grain, warm sunlight from the left, real soft shadows, shallow depth of field, a plain pale blue wall behind. The timer's face stays completely plain and blank, one even cream colour, with no numbers, marks, hands or pictures. The book covers and spines have no letters or pictures. The phone's front is one clean sheet of glass with no notch and no camera hole. Its screen stays completely blank: black at first, then an even soft white glow, with no picture, icons or writing on it. The wall above stays empty. No people, no hands, no other objects, no writing anywhere. Keep the books, the path of the timer and where it stands, the phone and its rounded shape, the camera movement and the timing exactly the same.

## What gets checked
The camera, the phone and the timer against ours (`hooks/v02-flow/info.json`: `corners` is the phone's screen once it stands, `quads` the timer's face),
a blank face and screen, two books left under the phone, nothing added.

Rebuild: `node marketing/social/hook3d/renderHook.mjs --video v02 --flow` (blank, for Flow) or without `--flow` (with the "5" and the app, for a preview).
Scene: `sceneTimer.js`, shared parts: `kit.js`. Its 109 frames are the video's first 109 at 30 fps, so Flow sees the shot a fifth slower and no frame has to be blended.
