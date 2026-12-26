# V5's opening shot in Google Flow

Same way of working as the others.

**Settings:** Video, Omni Flash (video to video), **9:16**, 720p. Upload `clips/v05_hook.mp4`, select its full length (6 s), paste the prompt.
No pictures needed. If 9:16 is not offered for video to video, stop and say so.

**Takes:** one. Check the number of credits Flow shows. Download at 1080p into `from_flow/`.
If Flow refuses, note its message and don't reword the prompt.

The calendar is blank on purpose: Flow garbles writing, so the numbers, "מבחן" and the app screen are added to its take.

## Prompt
> Make this look like a shot from a big-budget family film, real footage filmed with a cinema camera in a teenager's room in the late afternoon. A large paper wall calendar with a bright orange top band and small silver spiral rings hangs on a teal blue painted wall. Its page is a grid of seven columns and five rows of completely empty white paper squares with thin grey lines. Right at the start a thick glossy red ring lands on the calendar around one empty square in the bottom row, the third square from the left, like a magnet snapping on. Then five thick glossy green check mark magnets fly in one after another and snap onto five squares: the first in the row above the ring, one square to its left, then four in the bottom row, from the far right square towards the ring. When the last one is on, the red ring lifts off the paper a little, flips over once around its upright axis like a coin, and lands on the same square with its other side to the camera: this side is green. Below the calendar a modern black smartphone with softly rounded corners stands upright on a small white stand on a wooden desk, with a stack of exercise books on the left and a cream cup with three pencils on the right. After the ring has turned green the phone's screen lights up, and the camera moves down and in until the phone fills the picture. Real paper with a slight texture, real glossy enamel magnets with small reflections, painted wall with fine texture, warm sunlight from the left, real soft shadows, shallow depth of field. The calendar stays flat and still and all its squares stay completely empty from the first frame to the last: no numbers, letters, words or marks on the paper or on the orange band. Only the ring and the five check marks lie on it. The ring is red until it flips and green afterwards. The phone's front is one clean sheet of glass with no notch and no camera hole. Its screen stays completely blank: black at first, then an even soft white glow, with no picture, icons or writing on it. The wall above the calendar stays empty. No people, no hands, no other objects, no writing anywhere. Keep the calendar's place and grid, the number of check marks and their squares, the order and moments in which they land, the flip of the ring, the phone and its rounded shape, the camera movement and the timing exactly the same.

## What gets checked
The calendar against ours (`hooks/v05-flow/info.json`: `quads` is its grid, `corners` the phone's screen), empty squares, five check marks on the right days
(25, 27, 28, 29, 30), the ring red then green, a blank phone screen.

Rebuild: `node marketing/social/hook3d/renderHook.mjs --video v05 --flow` (blank, for Flow) or without `--flow` (with print and app, for a preview).
Scene: `sceneCalendar.js`, shared parts: `kit.js`. The print to lay on the take: `hooks/v05-flow/label-0.png`.
