import { getStoryArt } from '../themes/themeArt';
import type { MissionNode } from './curriculum';
import type { MissionExerciseStep } from './missionExercises';

/** The regular units, whose missions have a picture per level. The holiday packs have no story pictures. */
const ILLUSTRATED_MISSION = /^g\d+-u[1-4]-m[1-3]$/;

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
      return getStoryArt(mission.id, 'explorer');
    case seed.tiers?.master.story.passageEn:
      return getStoryArt(mission.id, 'master');
    default:
      return null;
  }
}
