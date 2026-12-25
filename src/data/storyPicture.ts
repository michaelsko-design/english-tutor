import { getStoryArt } from '../themes/themeArt';
import type { MissionNode } from './curriculum';
import type { MissionExerciseStep } from './missionExercises';

/** The regular units, whose missions have a picture per level. The holiday packs have no story pictures. */
const ILLUSTRATED_MISSION = /^g\d+-u[1-4]-m[1-3]$/;

/**
 * Stories still without a picture: their first drawing was wrong (sheets 33 to 36 of
 * scripts/art/storyPictureList.json draw them again). Remove an id once its file is in public/art/stories.
 */
const STORIES_TO_DRAW = new Set([
  'g1-u1-m3-master', 'g1-u2-m1-explorer', 'g1-u2-m1-master', 'g1-u2-m2-master',
  'g1-u3-m2-master', 'g1-u4-m3-master', 'g2-u1-m1-explorer', 'g2-u2-m1-explorer',
  'g2-u4-m2-explorer', 'g2-u4-m3-master', 'g3-u3-m2-master', 'g4-u2-m2-master',
  'g4-u4-m3-explorer', 'g5-u2-m1-explorer', 'g5-u4-m3-master', 'g6-u1-m3-master',
  'g6-u3-m3-master', 'g6-u4-m1-explorer', 'g6-u4-m1-master', 'g6-u4-m2-master',
  'g6-u4-m3-explorer', 'g6-u4-m3-master', 'g7-u3-m3-master', 'g8-u1-m1-master',
  'g8-u2-m1-explorer', 'g8-u2-m3-explorer', 'g8-u2-m3-master', 'g9-u2-m1-master',
  'g10-u1-m1-master', 'g10-u1-m2-explorer', 'g10-u3-m1-master', 'g11-u4-m1-explorer',
  'g11-u4-m2-explorer', 'g12-u1-m2-master', 'g12-u2-m3-explorer', 'g12-u3-m1-master',
]);

/** The picture of an Explorer or Master story, or null while it isn't drawn */
function getLevelStoryArt(missionId: string, level: 'explorer' | 'master'): string | null {
  return STORIES_TO_DRAW.has(`${missionId}-${level}`) ? null : getStoryArt(missionId, level);
}

/**
 * The picture of a step's story, or null. Every level reads a story of its own and has a picture
 * drawn for it: Challenger's is the mission's own file, Explorer's and Master's
 * (scripts/art/storyPictureList.json) carry the level's name.
 */
export function getStepStoryArt(mission: MissionNode, step: MissionExerciseStep): string | null {
  const seed = mission.drillSeed;
  if (step.type !== 'story-unseen' || !seed || !ILLUSTRATED_MISSION.test(mission.id)) return null;
  switch (step.contextPassageEn) {
    case seed.story.passageEn:
      return getStoryArt(mission.id);
    case seed.tiers?.explorer.story.passageEn:
      return getLevelStoryArt(mission.id, 'explorer');
    case seed.tiers?.master.story.passageEn:
      return getLevelStoryArt(mission.id, 'master');
    default:
      return null;
  }
}
