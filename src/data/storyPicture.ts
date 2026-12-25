import { getStoryArt } from '../themes/themeArt';
import type { MissionNode } from './curriculum';
import type { MissionExerciseStep } from './missionExercises';

/**
 * The picture of a step's story, or null. A mission has one picture, drawn from its Challenger
 * story (`drillSeed.story`), and that story's text can be written into it. Explorer and Master read
 * stories of their own, so they get none.
 */
export function getStepStoryArt(mission: MissionNode, step: MissionExerciseStep): string | null {
  const drawnStory = mission.drillSeed?.story.passageEn;
  const isDrawnStory = step.type === 'story-unseen' && step.contextPassageEn === drawnStory;
  return isDrawnStory ? getStoryArt(mission.id) : null;
}
