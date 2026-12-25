import { describe, expect, it } from 'vitest';
import { CURRICULUM_BY_GRADE } from '../test/curriculum';
import type { ProficiencyTier } from '../types/learner';
import type { MissionNode } from './curriculum';
import { getExercisesForMission } from './missionExercises';
import { getStepStoryArt } from './storyPicture';

const SEEDED_MISSIONS: MissionNode[] = Object.values(CURRICULUM_BY_GRADE)
  .flatMap((pack) => pack.units)
  .flatMap((unit) => unit.missions)
  .filter((mission) => mission.drillSeed);

const getStoryPictures = (mission: MissionNode, tier: ProficiencyTier) =>
  getExercisesForMission(mission, tier, 'girl', 0)
    .map((step) => getStepStoryArt(mission, step))
    .filter((src) => src !== null);

describe('getStepStoryArt', () => {
  it('gives the picture to the story it was drawn for (Challenger), in every mission', () => {
    for (const mission of SEEDED_MISSIONS) {
      expect(getStoryPictures(mission, 'challenger'), mission.id).toEqual([`/art/stories/${mission.id}.webp`]);
    }
  });

  it.each(['explorer', 'master'] as const)('gives no picture to the %s stories, which are other stories', (tier) => {
    const withPicture = SEEDED_MISSIONS.filter((mission) => getStoryPictures(mission, tier).length > 0);
    expect(withPicture.map((mission) => mission.id)).toEqual([]);
  });
});
