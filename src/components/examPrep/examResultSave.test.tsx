import React, { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadExamBank } from '../../data/examBank';
import {
  CERTIFICATE_BONUS_DIAMONDS,
  EXAM_REPEAT_REWARD_XP,
  EXAM_SESSION_REWARD_DIAMONDS,
  EXAM_SESSION_REWARD_XP,
  MOCK_EXAM_REWARD_DIAMONDS,
  MOCK_EXAM_REWARD_XP,
  addDays,
  buildExamPlan,
  buildMockExamSteps,
  buildSessionSteps,
  getUnitOptions,
  toLocalDateStr,
  type ExamSessionStep,
} from '../../data/examPrep';
import { preloadCurriculum } from '../../test/curriculum';
import { answerCorrectly, answerWrongly } from '../../test/drillAnswers';
import { makeProfile, TEST_THEME } from '../../test/fixtures';
import type { ExamPrepPlan, LearnerProfile } from '../../types/learner';
import { ExamPrepHub } from './ExamPrepHub';

vi.mock('../../hooks/useProAccess', () => ({ useProAccess: () => ({ isPro: true, isGatingOn: true }) }));

await preloadCurriculum();

/**
 * A finished exam day is saved when its result opens, so a reload there keeps it. The saved
 * profile comes back as a prop here, as it does in the app.
 */
const SESSION_TEST_TIMEOUT_MS = 40_000;
const TODAY = toLocalDateStr(new Date());
const PLAN = buildExamPlan({
  gradeId: 'grade-5',
  examDateStr: addDays(TODAY, 4),
  unitNumbers: [getUnitOptions('grade-5')[0].unitNumber],
  skills: ['vocabulary', 'grammar'],
  todayStr: TODAY,
  isShabbatObserver: false,
  createdAt: new Date().toISOString(),
});
/** Every practice day done: the mock is next */
const MOCK_READY_PLAN: ExamPrepPlan = {
  ...PLAN,
  days: PLAN.days.map((day) =>
    day.kind === 'mock' ? day : { ...day, completedAt: new Date().toISOString(), scorePercent: 90 }
  ),
};

type User = ReturnType<typeof userEvent.setup>;

function renderHub(examPrep: ExamPrepPlan) {
  const profile = makeProfile({ gradeId: 'grade-5', preferredTier: 'challenger', examPrep });
  const calls: string[] = [];
  const saves: LearnerProfile[] = [];
  const App: React.FC = () => {
    const [current, setCurrent] = useState(profile);
    return (
      <ExamPrepHub
        profile={current}
        theme={TEST_THEME}
        onSpeakEnglish={() => {}}
        onUpdateProfile={(updated) => {
          calls.push('update');
          saves.push(updated);
          setCurrent(updated);
        }}
        onSaveNow={() => calls.push('saveNow')}
      />
    );
  };
  render(<App />);
  return { profile, calls, saves };
}

async function startNextDay(user: User): Promise<void> {
  await user.click(screen.getByRole('button', { name: /^הכנה למבחן/ }));
  await user.click(within(screen.getByRole('region', { name: 'הכנה למבחן' })).getAllByRole('button')[0]);
}

async function play(user: User, steps: ExamSessionStep[], isRight = true): Promise<void> {
  await screen.findByRole('progressbar', { name: 'התקדמות' }, { timeout: 10_000 });
  for (const step of steps) {
    if (isRight || !step.options) await answerCorrectly(user, step);
    else await answerWrongly(user, step);
    await user.click(screen.getByRole('button', { name: /לשאלה הבאה|לתוצאות/ }));
  }
}

const mockSteps = async (profile: LearnerProfile) =>
  buildMockExamSteps(MOCK_READY_PLAN, profile.preferredTier, profile.gender, 0, await loadExamBank('grade-5'));

describe('an exam-prep result', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('of a practice day is saved once, at once, when it opens; the button only leaves', async () => {
    const user = userEvent.setup();
    const { profile, calls, saves } = renderHub(PLAN);
    const steps = buildSessionSteps(
      PLAN, PLAN.days[0], profile.preferredTier, profile.gender, 0, await loadExamBank('grade-5')
    );
    await startNextDay(user);
    await play(user, steps);

    expect(calls).toEqual(['update', 'saveNow']);
    expect(saves[0].examPrep?.days[0].completedAt).toBeTruthy();
    expect(saves[0].stats.xp).toBe(profile.stats.xp + EXAM_SESSION_REWARD_XP);
    expect(saves[0].stats.diamonds).toBe(profile.stats.diamonds + EXAM_SESSION_REWARD_DIAMONDS);
    // The day is already marked done behind it: the screen still shows what this session paid
    expect(screen.getByText(`+${EXAM_SESSION_REWARD_XP}`)).toBeInTheDocument();
    expect(screen.getByText(`+${EXAM_SESSION_REWARD_DIAMONDS}`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'שמירה וחזרה לתוכנית' }));
    expect(screen.queryByRole('dialog', { name: 'תוצאות' })).not.toBeInTheDocument();
    expect(calls).toEqual(['update', 'saveNow']);
  }, SESSION_TEST_TIMEOUT_MS);

  it('of a passed mock still offers and opens the certificate, with its bonus paid once', async () => {
    const user = userEvent.setup();
    const { profile, calls, saves } = renderHub(MOCK_READY_PLAN);
    await startNextDay(user);
    await play(user, await mockSteps(profile));

    expect(calls).toEqual(['update', 'saveNow']);
    expect(saves[0].examPrep?.certificateEarnedAt).toBeTruthy();
    expect(saves[0].stats.diamonds).toBe(
      profile.stats.diamonds + MOCK_EXAM_REWARD_DIAMONDS + CERTIFICATE_BONUS_DIAMONDS
    );
    await user.click(screen.getByRole('button', { name: /לתעודה שלי/ }));
    expect(await screen.findByRole('dialog', { name: 'תעודת מוכנות למבחן' })).toBeInTheDocument();
    expect(calls).toEqual(['update', 'saveNow']);
  }, SESSION_TEST_TIMEOUT_MS);

  it('of a failed mock stays saved when a new mock starts, which pays only the repeat XP', async () => {
    const user = userEvent.setup();
    const { profile, calls, saves } = renderHub(MOCK_READY_PLAN);
    const steps = await mockSteps(profile);
    await startNextDay(user);
    await play(user, steps, false);
    expect(saves[0].stats.xp).toBe(profile.stats.xp + MOCK_EXAM_REWARD_XP);
    expect(saves[0].examPrep?.certificateEarnedAt).toBeUndefined();

    await user.click(screen.getByRole('button', { name: /סימולציה חדשה/ }));
    expect(calls).toEqual(['update', 'saveNow']);
    await play(user, steps, false);

    expect(calls).toEqual(['update', 'saveNow', 'update', 'saveNow']);
    expect(saves[1].stats.xp).toBe(profile.stats.xp + MOCK_EXAM_REWARD_XP + EXAM_REPEAT_REWARD_XP);
    expect(saves[1].stats.diamonds).toBe(profile.stats.diamonds + MOCK_EXAM_REWARD_DIAMONDS);
    expect(screen.getByText(`+${EXAM_REPEAT_REWARD_XP}`)).toBeInTheDocument();
  }, SESSION_TEST_TIMEOUT_MS);
});
