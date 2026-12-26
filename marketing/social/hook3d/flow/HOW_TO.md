# V1's opening shot in Google Flow

Same way of working as the ClearShield films (`D:/Development/ClearShield_General/FILM_PROCESS.md`): our 3D clip fixes the camera,
the movement and the timing; Flow makes it look filmed. The app screen and the caption are left out on purpose and laid on
afterwards, so Flow never redraws the app.

**Settings:** Video, Omni Flash (video to video), **9:16**, 720p. Upload `clips/v01_hook.mp4`, select its full length, paste one prompt.
No pictures needed. If 9:16 is not offered for video to video, stop and say so.

**Takes:** start with 1 of each prompt (one was enough for V1), more only if the check finds a fault. About 11 credits a take (3.5 s);
check the number Flow shows. Download at 1080p into `from_flow/` as `a_1.mp4`, `a_2.mp4` ... and `b_1.mp4` ...
If Flow refuses, note its message and don't reword the prompt.

## A · real film
> Make this look like real footage filmed with a cinema camera in a warm family home in the evening. On a real oak desk stand a red twin-bell alarm clock showing eight o'clock and a modern black smartphone with softly rounded corners upright on a small white stand. An open school exercise book and a yellow pencil lie beside them. Dozens of small painted wooden alphabet blocks, orange, yellow, teal, pink, purple and blue, each with one white lowercase English letter on every side, pour down from above, hit the desk, bounce and pile up like real heavy wood. Then the phone's screen lights up and all the blocks are pulled off the desk, swirl through the air and disappear into the glowing screen, and the camera moves in close to the phone. Real wood grain, slightly worn paint, soft lamp light from the left, real soft shadows, shallow depth of field, a plain cream wall behind. The phone's screen stays completely blank: black at first, then an even soft white glow, with no picture, icons or writing on it. The wall above stays empty. No people, no hands, no other objects, no other writing anywhere. Keep the number of blocks, their colours, how and when they move, the clock, the phone and its rounded shape, the camera movement and the timing exactly the same.

## B · real film with a touch of magic
> Make this look like a shot from a big-budget family fantasy film, real footage filmed with a cinema camera. On a real oak desk in a cozy home in the evening stand a red twin-bell alarm clock showing eight o'clock and a modern black smartphone with softly rounded corners upright on a small white stand. An open school exercise book and a yellow pencil lie beside them. Dozens of small painted wooden alphabet blocks, orange, yellow, teal, pink, purple and blue, each with one white lowercase English letter on every side, crash down from above, bounce and pile up like real heavy wood, throwing up a little fine dust that catches the lamp light. Then the phone's screen lights up, its glow falls on the desk, and all the blocks lift off, swirl through the air and are drawn into the screen, leaving thin trails of warm golden sparks, and the camera moves in close to the phone. Real wood grain, golden lamp light from the left, real soft shadows, shallow depth of field, a plain cream wall behind. The phone's screen stays completely blank: black at first, then an even soft white glow, with no picture, icons or writing on it. The wall above stays empty. No people, no hands, no other objects, no other writing anywhere. Keep the number of blocks, their colours, how and when they move, the clock, the phone and its rounded shape, the camera movement and the timing exactly the same.

## What gets checked on every take
The camera against ours (`hooks/v01-flow/info.json` has the phone screen's four corners for every frame), the letters (real English letters,
not invented shapes), the clock at eight, a blank screen, nothing added.

Rebuild the clip: `node marketing/social/hook3d/renderHook.mjs --flow` (first time: `npm install` in `marketing/social/hook3d`).
