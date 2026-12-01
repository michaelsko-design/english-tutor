import { describe, expect, it } from 'vitest';
import { grade1Curriculum } from './curriculum/elementary/grade1';
import { GRADE_1_PHONICS_LESSONS } from './curriculum/lessons/grade1Phonics';
import { getExercisesForMission } from './missionExercises';
import { getSuggestedMission } from './milestones';
import { getLessonCards, shouldAutoShowLesson } from './miniLessons';
import { FIRST_RUN_STEP_COUNT, getFirstRunSteps, hasVoiceStep, isShortFirstRun } from './firstMission';

const firstGrade1Mission = getSuggestedMission(grade1Curriculum.units, {}).mission;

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

describe('isShortFirstRun', () => {
  it('shortens only a letters mission on the first run', () => {
    expect(isShortFirstRun(firstGrade1Mission, true)).toBe(true);
    expect(isShortFirstRun(firstGrade1Mission, false)).toBe(false);
  });

  it('keeps a grade 4+ first mission whole', () => {
    const grade4Like = { ...firstGrade1Mission, phonics: undefined };
    expect(isShortFirstRun(grade4Like, true)).toBe(false);
  });
});
