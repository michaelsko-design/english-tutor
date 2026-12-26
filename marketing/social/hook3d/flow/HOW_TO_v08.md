# V8's opening shot in Google Flow

Same way of working as V1 to V4.

**Settings:** Video, Omni Flash (video to video), **9:16**, 720p. Upload `clips/v08_hook.mp4`, select its full length (6 s), paste the prompt.
No pictures needed. If 9:16 is not offered for video to video, stop and say so.

**Takes:** one. Check the number of credits Flow shows. Download at 1080p into `from_flow/`.
If Flow refuses, note its message and don't reword the prompt.

The phone's screen is blank on purpose: the real app is added to Flow's take.

## Prompt
> Make this look like a shot from a big-budget family film, real footage filmed with a cinema camera in a bright child's bedroom in the morning. A modern black smartphone with softly rounded corners lies flat on its back on a round mint green rug with a cream edge, on a warm wooden floor. Right from the start sparkling blue cut diamonds rain down from above, one after another, onto the phone, and each one sinks into its glass like into water with a small flash of light. The dark screen lights up with an even soft white glow. Then a miniature room unfolds out of the glowing screen like a pop-up book: first a wooden floor opens, then the back wall and the left wall fold up, with pink and cream striped wallpaper, a white window with blue sky, a small shelf with a gold cup and books, and a round clock. Then the furniture pops up one piece after another: a purple and pink bed with a white pillow, a cream wardrobe with a pink top, a small desk with a glowing lamp and a blue globe, a pink sofa, a brown teddy bear and a yellow ball. The finished miniature room stands on the phone for a moment. Then the whole room shrinks quickly back down into the screen, and the camera swings up over the phone and comes down until the phone fills the picture, seen straight from above. In the background, out of focus, a row of coloured toy boxes stands along a wall. Real materials in the miniature room, like a finely handmade dollhouse: painted wood, real fabric, paper wallpaper, soft plush. The diamonds are clear blue glass with sharp facets and bright reflections. Warm sunlight from the left, real soft shadows, shallow depth of field. The phone's front is one clean sheet of glass with no notch and no camera hole. Its screen stays completely blank: black at first, then an even soft white glow, with no picture, icons or writing on it. At the end nothing is left on the phone or on the rug. No people, no hands, no other objects, no writing, letters or numbers anywhere; the clock has a plain empty face. Keep the number of walls and pieces of furniture, their places and colours, the order in which they appear, the phone and its rounded shape, the camera movement and the timing exactly the same.

## What gets checked
The phone against ours (`hooks/v08-flow/info.json`, `corners` is its screen; it counts from the moment the camera is above it), a blank screen,
the room and its furniture, nothing left lying on the phone at the end.

Rebuild: `node marketing/social/hook3d/renderHook.mjs --video v08 --flow` (blank, for Flow) or without `--flow` (with the app, for a preview).
Scene: `sceneRoom.js`, shared parts: `kit.js`.
