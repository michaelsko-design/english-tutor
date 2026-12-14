import { describe, expect, it } from 'vitest';
import { grade1Curriculum } from './curriculum/elementary/grade1';
import { grade4Curriculum } from './curriculum/elementary/grade4';
import { grade8Curriculum } from './curriculum/middleSchool/grade8';
import { GRADE_1_PHONICS_LESSONS } from './curriculum/lessons/grade1Phonics';
import { getExercisesForMission } from './missionExercises';
import { getSuggestedMission } from './milestones';
import { getLessonCards, shouldAutoShowLesson } from './miniLessons';
import { FIRST_RUN_STEP_COUNT, getFirstRunSteps, hasVoiceStep, isShortFirstRun } from './firstMission';

const firstGrade1Mission = getSuggestedMission(grade1Curriculum.units, {}).mission;
const firstGrade4Mission = getSuggestedMission(grade4Curriculum.units, {}).mission;
const firstGrade8Mission = getSuggestedMission(grade8Curriculum.units, {}).mission;

describe('the first mission of a grade 1–3 learner', () => {
  it('is the A, B, C letters mission (grades 1–3 all practise grade 1 first)', () => {
    expect(firstGrade1Mission.id).toBe('g1-u11-m1');
    expect(firstGrade1Mission.phonics).toMatchObject({ kind: 'letters', letters: ['A', 'B', 'C'] });
  });

  it('is short on the very first run: three steps, every letter once, no voice step', () => {
    const steps = getFirstRunSteps(getExercisesForMission(firstGrade1Mission, 'explorer', 'girl'));
    expect(steps).toHaveLength(FIRST_RUN_STEP_COUNT);
    expect(hasVoiceStep(steps)).toBe(false);
    const letters = steps.map((step) => step.id);
    expect(new Set(letters).size).toBe(FIRST_RUN_STEP_COUNT);
  });

  it('numbers the step badges out of three, not five', () => {
    const steps = getFirstRunSteps(getExercisesForMission(firstGrade1Mission, 'explorer', 'girl'));
    expect(steps.map((step) => step.badgeLabelHe.match(/\d+\/\d+/)?.[0])).toEqual(['1/3', '2/3', '3/3']);
  });

  it('keeps all five steps on a later play', () => {
    const steps = getExercisesForMission(firstGrade1Mission, 'explorer', 'girl');
    expect(steps).toHaveLength(5);
    expect(hasVoiceStep(steps)).toBe(true);
  });

  it('opens on the letter cards: no idea card and no quick try on the first run', () => {
    const lesson = GRADE_1_PHONICS_LESSONS['g1-u11-m1'];
    expect(getLessonCards(lesson, { isFirstRun: true })).toEqual(['examples']);
    expect(getLessonCards(lesson)).toEqual(['idea', 'examples', 'try']);
  });

  it('does not show the lesson again once the mission has stars', () => {
    expect(shouldAutoShowLesson(0)).toBe(true);
    expect(shouldAutoShowLesson(1)).toBe(false);
  });
});

describe('the first mission of a grade 4+ learner', () => {
  it.each([
    ['grade 4', firstGrade4Mission],
    ['grade 8', firstGrade8Mission],
  ])('%s first run is three non-voice steps with badges 1/3..3/3', (_label, mission) => {
    for (const tier of ['explorer', 'challenger'] as const) {
      const fullSteps = getExercisesForMission(mission, tier, 'girl');
      expect(fullSteps).toHaveLength(5);
      expect(hasVoiceStep(fullSteps)).toBe(true);

      const shortSteps = getFirstRunSteps(fullSteps);
      expect(shortSteps).toHaveLength(FIRST_RUN_STEP_COUNT);
      expect(hasVoiceStep(shortSteps)).toBe(false);
      expect(shortSteps.map((s) => s.type)).not.toContain('voice-speak');
      expect(shortSteps.map((s) => s.badgeLabelHe.match(/\d+\/\d+/)?.[0])).toEqual(['1/3', '2/3', '3/3']);
    }
  });
});

describe('isShortFirstRun', () => {
  it('shortens any non-Boss mission on the first run across grades 1–12', () => {
    expect(isShortFirstRun(firstGrade1Mission, true)).toBe(true);
    expect(isShortFirstRun(firstGrade4Mission, true)).toBe(true);
    expect(isShortFirstRun(firstGrade8Mission, true)).toBe(true);
    expect(isShortFirstRun(firstGrade1Mission, false)).toBe(false);
    expect(isShortFirstRun(firstGrade4Mission, false)).toBe(false);
  });

  it('never shortens a Boss mission', () => {
    const bossMission = { ...firstGrade4Mission, isBoss: true };
    expect(isShortFirstRun(bossMission, true)).toBe(false);
  });
});
