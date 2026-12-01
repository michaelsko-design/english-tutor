import type { MissionNode } from './curriculum/types';
import type { MissionExerciseStep } from './missionExercises';

/**
 * The very first mission of a grade 1–3 learner (onboarding audit step 4, 2026-11-30): right after the
 * welcome chest they play the A, B, C letters mission (grades 1–3 all practise grade 1 first), cut short
 * so the first win comes fast and from real answers. The mini-lesson opens on the letter cards (no idea
 * card, no quick try), then three steps: hear, case, picture, one letter each. The voice step is left
 * out, so a first run never meets the browser's mic prompt. A later play is the whole mission.
 */
export const FIRST_RUN_STEP_COUNT = 3;

/** Only a letters mission is cut short; a grade 4+ first mission keeps its five steps. */
export function isShortFirstRun(mission: MissionNode, isFirstRun: boolean): boolean {
  return isFirstRun && mission.phonics?.kind === 'letters';
}

/** "שלב 2/5" in a step's badge */
const BADGE_STEP_NUMBER = /(\d+)\/\d+/;

/** The first steps of the mission, for its very first run; the badges count out of the short run ("שלב 2/3"). */
export function getFirstRunSteps<T extends Pick<MissionExerciseStep, 'badgeLabelHe'>>(steps: readonly T[]): T[] {
  return steps.slice(0, FIRST_RUN_STEP_COUNT).map((step) => ({
    ...step,
    badgeLabelHe: step.badgeLabelHe.replace(BADGE_STEP_NUMBER, `$1/${FIRST_RUN_STEP_COUNT}`),
  }));
}

/** Whether the run has a step to say aloud (a run without one earns no voice-word credit). */
export function hasVoiceStep(steps: readonly MissionExerciseStep[]): boolean {
  return steps.some((step) => step.type === 'voice-speak');
}
