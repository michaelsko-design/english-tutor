import { describe, expect, it } from 'vitest';
import { isEverySlotFilled, placeLetter, spellSlots } from '../utils/letterSlots';
import type { ProficiencyTier } from '../types/learner';
import { CURRICULUM_WITH_ALL_PACKS } from './curriculum/packs/all';
import { getExercisesForMission, type MissionExerciseStep } from './missionExercises';

const TIERS: ProficiencyTier[] = ['explorer', 'challenger', 'master'];
const SALTS = [0, 1, 2];

interface PlayedStep {
  label: string;
  grade: string;
  tier: ProficiencyTier;
  step: MissionExerciseStep;
}

const STEPS: PlayedStep[] = Object.entries(CURRICULUM_WITH_ALL_PACKS).flatMap(([grade, pack]) =>
  pack.units
    .flatMap((unit) => unit.missions)
    .flatMap((mission) =>
      TIERS.flatMap((tier) =>
        SALTS.flatMap((salt) =>
          getExercisesForMission(mission, tier, 'girl', salt).map((step) => ({
            label: `${mission.id} ${tier} ${step.id} "${step.targetSentenceEn}"`,
            grade,
            tier,
            step,
          }))
        )
      )
    )
);

/** Spells the word by tapping its letters, as the magnets do: one slot per letter of the word */
function canSpell(target: string, tiles: string[]): boolean {
  const slotCount = target.split('').filter((ch) => /[A-Za-z0-9]/.test(ch)).length;
  let slots: (number | null)[] = [];
  for (const letter of target) {
    const idx = tiles.findIndex((tile, i) => tile.toLowerCase() === letter.toLowerCase() && !slots.includes(i));
    if (idx === -1) return false;
    slots = placeLetter(slots, slotCount, idx);
  }
  return isEverySlotFilled(slots, slotCount) && spellSlots(slots, tiles).toLowerCase() === target.toLowerCase();
}

const toWords = (text: string) => text.toLowerCase().replace(/[.!?",]/g, ' ').split(/\s+/).filter(Boolean);

function canBuildSentence(target: string, chips: string[]): boolean {
  const left = chips.flatMap(toWords);
  return toWords(target).every((word) => {
    const idx = left.indexOf(word);
    if (idx !== -1) left.splice(idx, 1);
    return idx !== -1;
  });
}

describe('every build step of every grade, pack and tier can be finished', () => {
  it('spelling: the tiles fill the word and spell it', () => {
    const spelling = STEPS.filter(({ step }) => step.letterTiles);
    expect(spelling.length).toBeGreaterThan(0);
    const stuck = spelling.filter(({ step }) => !canSpell(step.targetSentenceEn ?? '', step.letterTiles!));
    expect(stuck.map(({ label }) => label)).toEqual([]);
  });

  it('sentences: the chips hold every word of the sentence', () => {
    const sentences = STEPS.filter(({ step }) => step.scrambledWords);
    expect(sentences.length).toBeGreaterThan(0);
    const stuck = sentences.filter(({ step }) => !canBuildSentence(step.targetSentenceEn ?? '', step.scrambledWords!));
    expect(stuck.map(({ label }) => label)).toEqual([]);
  });
});
