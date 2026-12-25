import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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

/** The regular units have a picture per level; the holiday packs have no story pictures. */
const ILLUSTRATED_MISSIONS = SEEDED_MISSIONS.filter((mission) => /^g\d+-u[1-4]-m[1-3]$/.test(mission.id));
const TIERS: ProficiencyTier[] = ['explorer', 'challenger', 'master'];

/** What each picture was drawn for: all Explorer and Master ones, and the redrawn Challenger ones (ids without a level) */
const DRAWN: { id: string; passage: string }[] = JSON.parse(
  readFileSync(join(process.cwd(), 'scripts/art/storyPictureList.json'), 'utf8')
);

const getStoryPictures = (mission: MissionNode, tier: ProficiencyTier) =>
  getExercisesForMission(mission, tier, 'girl', 0)
    .map((step) => getStepStoryArt(mission, step))
    .filter((src) => src !== null);

describe('getStepStoryArt', () => {
  it('gives every level of a regular mission the picture of its own story', () => {
    expect(ILLUSTRATED_MISSIONS).toHaveLength(144);
    for (const mission of ILLUSTRATED_MISSIONS) {
      const pictures = TIERS.map((tier) => getStoryPictures(mission, tier));
      expect(pictures, mission.id).toEqual([
        [`/art/stories/${mission.id}-explorer.webp`],
        [`/art/stories/${mission.id}.webp`],
        [`/art/stories/${mission.id}-master.webp`],
      ]);
    }
  });

  it('only asks for picture files that exist', () => {
    const pictures = ILLUSTRATED_MISSIONS.flatMap((mission) => TIERS.flatMap((tier) => getStoryPictures(mission, tier)));
    expect(pictures).toHaveLength(432);
    expect(pictures.filter((src) => !existsSync(join(process.cwd(), 'public', src)))).toEqual([]);
  });

  it('asks for no picture in the holiday missions, which have none', () => {
    const others = SEEDED_MISSIONS.filter((mission) => !ILLUSTRATED_MISSIONS.includes(mission));
    expect(others.length).toBeGreaterThan(0);
    expect(others.flatMap((mission) => TIERS.flatMap((tier) => getStoryPictures(mission, tier)))).toEqual([]);
  });

  it('shows a picture only with the story it was drawn for (a rewritten story needs a new picture)', () => {
    const stories = new Map(
      ILLUSTRATED_MISSIONS.flatMap((mission) =>
        [
          [mission.id, mission.drillSeed?.story.passageEn],
          [`${mission.id}-explorer`, mission.drillSeed?.tiers?.explorer.story.passageEn],
          [`${mission.id}-master`, mission.drillSeed?.tiers?.master.story.passageEn],
        ] as const
      )
    );
    const drawnIds = new Set(DRAWN.map(({ id }) => id));
    expect(drawnIds.size).toBe(DRAWN.length);
    expect([...stories.keys()].filter((id) => /-(explorer|master)$/.test(id) && !drawnIds.has(id))).toEqual([]);
    expect(DRAWN.filter(({ id, passage }) => stories.get(id) !== passage).map(({ id }) => id)).toEqual([]);
  });
});
