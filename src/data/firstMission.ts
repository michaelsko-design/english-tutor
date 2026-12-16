import type { MissionNode } from './curriculum/types';
import type { MissionExerciseStep } from './missionExercises';

/**
 * The very first mission of a new learner (grades 1–12, onboarding audit step 4 + metrics
 * 2026-12-14): right after the welcome chest they play their first non-Boss mission cut short to
 * three steps with no voice step, so the first win comes fast from real answers and never hits
 * the browser's mic prompt. The mini-lesson opens on the examples/letter cards (no idea card, no
 * quick try). Replays and Boss missions keep all five steps.
 */
export const FIRST_RUN_STEP_COUNT = 3;

/** Any non-Boss mission is cut short on its very first run across all grades (1–12). */
export function isShortFirstRun(mission: MissionNode, isFirstRun: boolean): boolean {
  return isFirstRun && !mission.isBoss;
}

/** "שלב 2/5" in a step's badge */
const BADGE_STEP_NUMBER = /\d+\/\d+/;

/**
 * The first three non-voice steps of the mission, for its very first run; the badges are
 * renumbered sequentially out of the short run ("שלב 1/3"…"שלב 3/3").
 */
export function getFirstRunSteps<T extends Pick<MissionExerciseStep, 'type' | 'badgeLabelHe'>>(steps: readonly T[]): T[] {
  const withoutVoice = steps.filter((step) => step.type !== 'voice-speak');
  const source = withoutVoice.length > 0 ? withoutVoice : steps;
  const picked = source.slice(0, FIRST_RUN_STEP_COUNT);
  const total = picked.length;
  return picked.map((step, idx) => ({
    ...step,
    badgeLabelHe: step.badgeLabelHe.replace(BADGE_STEP_NUMBER, `${idx + 1}/${total}`),
  }));
}

/** Whether the run has a step to say aloud (a run without one earns no voice-word credit). */
export function hasVoiceStep(steps: readonly MissionExerciseStep[]): boolean {
  return steps.some((step) => step.type === 'voice-speak');
}
