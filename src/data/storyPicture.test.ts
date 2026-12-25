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

/** What each Explorer and Master picture was drawn for */
const DRAWN: { id: string; passage: string }[] = JSON.parse(
  readFileSync(join(process.cwd(), 'scripts/art/storyPictureList.json'), 'utf8')
);

const hasFile = (src: string) => existsSync(join(process.cwd(), 'public', src));

const getStoryPictures = (mission: MissionNode, tier: ProficiencyTier) =>
  getExercisesForMission(mission, tier, 'girl', 0)
    .map((step) => getStepStoryArt(mission, step))
    .filter((src) => src !== null);

describe('getStepStoryArt', () => {
  it('gives every level of a regular mission the picture of its own story', () => {
    expect(ILLUSTRATED_MISSIONS).toHaveLength(144);
    for (const mission of ILLUSTRATED_MISSIONS) {
      const pictures = TIERS.map((tier) => getStoryPictures(mission, tier));
      const expected = ['-explorer', '', '-master']
        .map((suffix) => `/art/stories/${mission.id}${suffix}.webp`)
        .map((src) => (hasFile(src) ? [src] : []));
      expect(pictures, mission.id).toEqual(expected);
    }
  });

  it('has a picture for every Challenger story and all but the 36 stories waiting for a redraw', () => {
    const countPictures = (tiers: ProficiencyTier[]) =>
      ILLUSTRATED_MISSIONS.flatMap((mission) => tiers.flatMap((tier) => getStoryPictures(mission, tier))).length;
    expect(countPictures(['challenger'])).toBe(144);
    expect(countPictures(['explorer', 'master'])).toBe(288 - 36);
  });

  it('asks for no picture in the holiday missions, which have none', () => {
    const others = SEEDED_MISSIONS.filter((mission) => !ILLUSTRATED_MISSIONS.includes(mission));
    expect(others.length).toBeGreaterThan(0);
    expect(others.flatMap((mission) => TIERS.flatMap((tier) => getStoryPictures(mission, tier)))).toEqual([]);
  });

  it('shows a picture only with the story it was drawn for (a rewritten story needs a new picture)', () => {
    const stories = new Map(
      ILLUSTRATED_MISSIONS.flatMap((mission) =>
        (['explorer', 'master'] as const).map((tier) => [
          `${mission.id}-${tier}`,
          mission.drillSeed?.tiers?.[tier].story.passageEn,
        ])
      )
    );
    expect(DRAWN).toHaveLength(stories.size);
    expect(DRAWN.filter(({ id, passage }) => stories.get(id) !== passage).map(({ id }) => id)).toEqual([]);
  });
});
