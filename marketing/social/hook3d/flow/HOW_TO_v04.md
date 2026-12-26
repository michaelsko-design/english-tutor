# V4's opening shot in Google Flow

Same way of working as V1 (`HOW_TO.md`), V2 and V3.

**Settings:** Video, Omni Flash (video to video), **9:16**, 720p. Upload `clips/v04_hook.mp4`, select its full length (6 s), paste the prompt.
No pictures needed. If 9:16 is not offered for video to video, stop and say so.

**Takes:** one. About 19 credits; check the number Flow shows. Download at 1080p into `from_flow/` as `v04_2.mp4`.
If Flow refuses, note its message and don't reword the prompt.

The book spines are blank on purpose: Flow garbles Hebrew, so "כיתה ה׳", "כיתה ו׳" and "כיתה ז׳" are added to its take, like the app screen.

## Prompt
> Make this look like a shot from a big-budget family film, real footage filmed with a cinema camera in a bright school corridor in the morning. On the polished floor lie three giant hardcover books, stacked like a staircase that climbs away from the camera: a thin blue book at the bottom, a thin green book on it, and on top one very thick red book that rises like a wall. The closed cloth spine of every book faces the camera: the whole front of each book is one smooth plain coloured cloth surface with one thin cream band near each end. No pages are visible on the front of any book. A modern black smartphone with softly rounded corners stands upright on a small white stand on top of the red book. Right from the start a purple school backpack hops like a living thing: from the floor onto the blue book, then onto the green book, then it jumps at the red book, bumps into it and drops back onto the green book. Then two identical yellow books slide in fast, the lower one from the right and the upper one from the left, and stop in front of the red book as the two missing steps. The backpack hops up the lower yellow step, the upper yellow step, and lands on top of the red book, on the left of the phone. The phone's screen lights up, and the camera moves in until the phone fills the picture. A row of blue metal school lockers stands behind, out of focus, under a plain cream wall. Real woven book cloth, real backpack fabric with stitching, heavy and natural movement, warm sunlight from the left, real soft shadows, shallow depth of field. Every book keeps its own colour and its closed spine to the camera from the first frame to the last: the blue book stays blue, the green book stays green, the red book stays red, both new books stay yellow. No book opens, turns around or changes. All spines stay completely plain, with no letters, numbers, marks or pictures. The backpack has no face, no eyes and no logo. The phone's front is one clean sheet of glass with no notch and no camera hole. Its screen stays completely blank: black at first, then an even soft white glow, with no picture, icons or writing on it. The wall above stays empty. No people, no hands, no other objects, no writing anywhere. Keep the number of books, the path of the backpack, when the two yellow books slide in, the phone and its rounded shape, the camera movement and the timing exactly the same.

## What gets checked
The camera, the phone and the spines against ours (`hooks/v04-flow/info.json`: `corners` is the phone's screen, `quads` the three spines, grade 5 first),
blank spines and screen, five books at the end, nothing added.

Rebuild: `node marketing/social/hook3d/renderHook.mjs --video v04 --flow` (blank, for Flow) or without `--flow` (with the grades and the app, for a preview).
Scene: `sceneStairs.js`, shared parts: `kit.js`. Its 145 frames are the video's first 145 at 30 fps, so Flow sees the shot a fifth slower and no frame has to be blended.

**Take 1 (`v4_66ab7a28`) was not used:** the green book turned its pages to the front, the orange step turned green, the red wall turned orange, and Flow
ran a second late, so it ended before the camera reached the phone. For take 2 both steps are the same yellow, the prompt says that the closed spines face
the camera and nothing changes colour, and our clip rests on the phone at its end.

**Take 2 (`v4_take2_74d8d12f`) is used**, finished by `finishStairs.py`: grades on the books, the app on the phone. The bag once reaches the top
of the red book by itself; that part (take frames 44 to 73) is cut out, with the camera lined up on both sides. The blue book shows its page edges to
the front, so its grade is written there in blue ink.
