import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildWordListSteps, createWordList } from '../../data/customWordLists';
import { answerCorrectly, answerWrongly } from '../../test/drillAnswers';
import { makeProfile, TEST_THEME } from '../../test/fixtures';
import { muteVoiceForSession } from '../../utils/voiceStepsPref';
import { WordListSessionRunner } from './WordListSessionRunner';

const profile = makeProfile({ gradeId: 'grade-4', preferredTier: 'challenger' });
const list = createWordList(
  'Unit 3 words',
  [
    { textEn: 'apple', translationHe: 'תפוח', kind: 'word' },
    { textEn: 'school', translationHe: 'בית ספר', kind: 'word' },
    { textEn: 'happy', translationHe: 'שמח', kind: 'word' },
    { textEn: 'I like my school.', translationHe: 'אני אוהבת את בית הספר שלי.', kind: 'sentence' },
  ],
  new Date('2026-10-20T10:00:00'),
  'list-test'
);
// Math.random is pinned to 0 below, so the runner's salt is 0
const steps = buildWordListSteps(list, profile.gender, 0);

function renderSession() {
  const handlers = { onFinish: vi.fn(), onLeave: vi.fn(), onClose: vi.fn() };
  render(
    <WordListSessionRunner list={list} profile={profile} theme={TEST_THEME} onSpeakEnglish={() => {}} {...handlers} />
  );
  return handlers;
}

/** These play a whole session click by click: slow when many test files run at once */
const SESSION_TEST_TIMEOUT_MS = 20_000;

describe('WordListSessionRunner', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('has meaning, spelling, sentence and voice steps', () => {
    expect(new Set(steps.map((s) => s.type))).toEqual(
      new Set(['meaning-match', 'spelling-magnet', 'sentence-builder', 'voice-speak'])
    );
  });

  it('practices the whole list and saves the result', async () => {
    const user = userEvent.setup();
    const { onFinish, onLeave } = renderSession();

    for (const step of steps) {
      await answerCorrectly(user, step);
      await user.click(screen.getByRole('button', { name: /לשלב הבא|לתוצאות/ }));
    }

    // Saved as the result opens, before any button: a reload there keeps the session
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onLeave).not.toHaveBeenCalled();
    const [answers] = onFinish.mock.calls[0];
    expect(answers).toHaveLength(steps.length);
    expect(answers.filter((a: { isSkipped: boolean }) => !a.isSkipped).every((a: { isCorrect: boolean }) => a.isCorrect)).toBe(true);
    expect(answers.filter((a: { isSkipped: boolean }) => a.isSkipped)).toHaveLength(
      steps.filter((s) => s.type === 'voice-speak').length
    );

    await user.click(screen.getByRole('button', { name: 'שמירה וחזרה לדשבורד' }));
    expect(onLeave.mock.calls).toEqual([['lists']]);
    expect(onFinish).toHaveBeenCalledTimes(1);
  }, SESSION_TEST_TIMEOUT_MS);

  it('a wrong first try is not scored as correct even after fixing it', async () => {
    const user = userEvent.setup();
    const { onFinish } = renderSession();
    const [first, ...rest] = steps;

    await answerWrongly(user, first);
    await answerCorrectly(user, first);
    await user.click(screen.getByRole('button', { name: 'לשלב הבא' }));
    for (const step of rest) {
      await answerCorrectly(user, step);
      await user.click(screen.getByRole('button', { name: /לשלב הבא|לתוצאות/ }));
    }

    expect(onFinish.mock.calls[0][0][0]).toMatchObject({ type: first.type, isCorrect: false });
  });

  it('omits voice-speak steps when voice is muted for the session', async () => {
    muteVoiceForSession();
    const user = userEvent.setup();
    const { onFinish } = renderSession();
    const nonVoiceSteps = steps.filter((s) => s.type !== 'voice-speak');

    for (const step of nonVoiceSteps) {
      await answerCorrectly(user, step);
      await user.click(screen.getByRole('button', { name: /לשלב הבא|לתוצאות/ }));
    }

    expect(onFinish).toHaveBeenCalledTimes(1);
    const [answers] = onFinish.mock.calls[0];
    expect(answers).toHaveLength(nonVoiceSteps.length);
    expect(answers.some((a: { type: string }) => a.type === 'voice-speak')).toBe(false);
  }, SESSION_TEST_TIMEOUT_MS);
});
