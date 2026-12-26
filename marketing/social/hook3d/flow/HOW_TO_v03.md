# V3's opening shot in Google Flow

Same way of working as V1 (`HOW_TO.md`).

**Settings:** Video, Omni Flash (video to video), **9:16**, 720p. Upload `clips/v03_hook.mp4`, select its full length (4.7 s), paste the prompt.
No pictures needed. If 9:16 is not offered for video to video, stop and say so.

**Takes:** one. About 14 credits; check the number Flow shows. Download at 1080p into `from_flow/` as `v03_1.mp4`.
If Flow refuses, note its message and don't reword the prompt.

The boxes are blank on purpose: Flow garbles Hebrew, so the day letters and ticks are added to its take, like the app screen.

## Prompt
> Make this look like a shot from a big-budget family film, real footage filmed with a cinema camera in a bright, sunny home kitchen in the morning. On a real pale stone kitchen counter a modern black smartphone with softly rounded corners stands upright on a small white stand on top of a wooden block. In front of it stands a straight row of exactly seven real wooden boxes with softly rounded edges, painted plain cream, all the same size, their smooth flat fronts facing the camera. A white ceramic mug of coffee stands behind them on the right, and a wooden chopping board leans on the wall. One after another, from right to left, five of the boxes make a small quick hop and turn bright orange; the third box from the right and the last box on the left stay cream and do not move. Then a ribbon of warm golden light with tiny sparks rises from each of the five orange boxes, curves through the air and flows into the phone, the phone's screen lights up, its glow falls on the counter, and the camera moves in close to the phone. Real painted wood, real ceramic, soft morning sunlight from the left, real soft shadows, shallow depth of field, a sage green tiled wall behind. The fronts of all seven boxes stay completely plain and blank, one even colour, with no letters, numbers, marks, pictures or patterns. The phone's front is one clean sheet of glass with no notch and no camera hole. Its screen stays completely blank: black at first, then an even soft white glow, with no picture, icons or writing on it. The wall above stays empty. No people, no hands, no candles, no flames, no other objects, no writing anywhere. Keep the number of boxes, their places, which boxes turn orange and when, the paths of the light, the phone and its rounded shape, the camera movement and the timing exactly the same.

## What gets checked
The camera and the boxes against ours (`hooks/v03-flow/info.json`: `corners` is the phone's screen, `quads` the seven box fronts, day א׳ first), seven boxes
with the third from the right and the leftmost cream (the report shows the same week), blank boxes and screen, nothing added.

Rebuild: `node marketing/social/hook3d/renderHook.mjs --video v03 --flow` (blank, for Flow) or without `--flow` (with letters and the app, for a preview).
Scene: `sceneReport.js`, shared parts: `kit.js`. Its 112 frames are the video's first 112 at 30 fps, so Flow sees the shot a fifth slower and no frame has to be blended.
