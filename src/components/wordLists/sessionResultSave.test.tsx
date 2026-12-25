import React, { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WORD_LIST_HIGH_SCORE_BONUS_DIAMONDS,
  WORD_LIST_REPEAT_XP,
  WORD_LIST_REWARD_DIAMONDS,
  WORD_LIST_REWARD_XP,
  buildWordListSteps,
  createWordList,
  type WordListStep,
} from '../../data/customWordLists';
import {
  QUICK_REVIEW_DIAMONDS,
  QUICK_REVIEW_XP,
  buildQuickReviewList,
  buildQuickReviewSteps,
} from '../../data/quickReview';
import { buildDeckSteps } from '../../data/wordDecks/deckSession';
import { FIXTURE_DECK } from '../../data/wordDecks/fixtures';
import { answerCorrectly } from '../../test/drillAnswers';
import { makeProfile, TEST_THEME } from '../../test/fixtures';
import type { LearnerProfile, MissedWord } from '../../types/learner';
import { muteVoiceForSession } from '../../utils/voiceStepsPref';
import { QuickReviewSession } from '../quickReview/QuickReviewSession';
import { WordDeckSession } from '../wordDecks/WordDeckSession';
import { WordListsHub } from './WordListsHub';

/**
 * The three screens on the word-list engine save a finished session when its result opens, so a
 * reload there keeps it. The saved profile comes back as a prop here, as it does in the app.
 */

const SESSION_TEST_TIMEOUT_MS = 30_000;
const FULL_DIAMONDS = WORD_LIST_REWARD_DIAMONDS + WORD_LIST_HIGH_SCORE_BONUS_DIAMONDS;

const LIST = createWordList(
  'Unit 3 words',
  [
    { textEn: 'apple', translationHe: 'תפוח', kind: 'word' },
    { textEn: 'school', translationHe: 'בית ספר', kind: 'word' },
    { textEn: 'happy', translationHe: 'שמח', kind: 'word' },
  ],
  new Date('2026-10-20T10:00:00'),
  'l1'
);
const MISSED: MissedWord[] = [
  { wordEn: 'apple', translationHe: 'תפוח', missedOn: '2026-01-01' },
  { wordEn: 'bread', translationHe: 'לחם', missedOn: '2026-01-01' },
];

const profile = makeProfile({ gradeId: 'grade-4', preferredTier: 'challenger', customWordLists: [LIST] });

interface ScreenProps {
  profile: LearnerProfile;
  onUpdateProfile: (updated: LearnerProfile) => void;
  onSaveNow: () => void;
}

interface Case {
  name: string;
  steps: WordListStep[];
  xp: number;
  diamonds: number;
  Screen: React.FC<ScreenProps>;
  open?: (user: ReturnType<typeof userEvent.setup>) => Promise<void>;
}

/** Remounts a session per run, as DashboardView does with its run ids */
function useRun() {
  const [run, setRun] = useState(1);
  return { run, retry: () => setRun((n) => n + 1), close: () => setRun(0) };
}

const DeckScreen: React.FC<ScreenProps> = (props) => {
  const { run, retry, close } = useRun();
  if (run === 0) return null;
  return (
    <WordDeckSession key={run} deck={FIXTURE_DECK} theme={TEST_THEME} onSpeakEnglish={() => {}} onRetry={retry} onClose={close} {...props} />
  );
};

const ReviewScreen: React.FC<ScreenProps> = (props) => {
  const { run, retry, close } = useRun();
  if (run === 0) return null;
  return (
    <QuickReviewSession key={run} words={MISSED} theme={TEST_THEME} onSpeakEnglish={() => {}} onRetry={retry} onClose={close} {...props} />
  );
};

const CASES: Case[] = [
  {
    name: 'a school word list',
    steps: buildWordListSteps(LIST, profile.gender, 0),
    xp: WORD_LIST_REWARD_XP,
    diamonds: FULL_DIAMONDS,
    Screen: (props) => <WordListsHub theme={TEST_THEME} onSpeakEnglish={() => {}} {...props} />,
    open: async (user) => {
      await user.click(screen.getByRole('button', { name: 'רשימות מילים' }));
      await user.click(screen.getByRole('button', { name: /תרגול/ }));
      await screen.findByRole('progressbar', { name: 'התקדמות' }, { timeout: 10_000 });
    },
  },
  {
    name: 'a Ministry deck',
    steps: buildDeckSteps(FIXTURE_DECK, profile.gender, 0),
    xp: WORD_LIST_REWARD_XP,
    diamonds: FULL_DIAMONDS,
    Screen: DeckScreen,
  },
  {
    name: 'the 1-minute review',
    steps: buildQuickReviewSteps(buildQuickReviewList(MISSED), profile.gender, 0),
    xp: QUICK_REVIEW_XP,
    diamonds: QUICK_REVIEW_DIAMONDS,
    Screen: ReviewScreen,
  },
];

function renderWithSavedProfile(Screen: React.FC<ScreenProps>) {
  const calls: string[] = [];
  const saves: LearnerProfile[] = [];
  const App: React.FC = () => {
    const [current, setCurrent] = useState(profile);
    return (
      <Screen
        profile={current}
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
  return { calls, saves };
}

async function play(user: ReturnType<typeof userEvent.setup>, steps: WordListStep[]): Promise<void> {
  for (const step of steps.filter((s) => s.type !== 'voice-speak')) {
    await answerCorrectly(user, step);
    await user.click(screen.getByRole('button', { name: /לשלב הבא|לתוצאות/ }));
  }
}

describe.each(CASES)('$name result', ({ steps, xp, diamonds, Screen, open }) => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    muteVoiceForSession();
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('is saved once, at once, when it opens; the button only leaves', async () => {
    const user = userEvent.setup();
    const { calls, saves } = renderWithSavedProfile(Screen);
    await open?.(user);
    await play(user, steps);

    const leave = screen.getByRole('button', { name: 'שמירה וחזרה לדשבורד' });
    expect(calls).toEqual(['update', 'saveNow']);
    expect(saves[0].stats.xp).toBe(profile.stats.xp + xp);
    expect(saves[0].stats.diamonds).toBe(profile.stats.diamonds + diamonds);
    expect(saves[0].dailyCounters.missionsCompletedToday).toBe(1);
    // The saved profile already had today's reward: the screen still shows what this session paid
    expect(screen.getByText(`+${xp}`)).toBeInTheDocument();
    expect(screen.getByText(`+${diamonds}`)).toBeInTheDocument();
    expect(screen.queryByText(/פעם ביום/)).not.toBeInTheDocument();

    await user.click(leave);
    expect(calls).toEqual(['update', 'saveNow']);
    expect(leave).not.toBeInTheDocument();
  }, SESSION_TEST_TIMEOUT_MS);

  it('"play again" keeps the first session and pays the second only the repeat XP', async () => {
    const user = userEvent.setup();
    const { calls, saves } = renderWithSavedProfile(Screen);
    await open?.(user);
    await play(user, steps);
    await user.click(screen.getByRole('button', { name: /תרגלי שוב/ }));
    expect(calls).toEqual(['update', 'saveNow']);

    await play(user, steps);
    expect(calls).toEqual(['update', 'saveNow', 'update', 'saveNow']);
    expect(saves[1].stats.xp).toBe(profile.stats.xp + xp + WORD_LIST_REPEAT_XP);
    expect(saves[1].stats.diamonds).toBe(profile.stats.diamonds + diamonds);
    expect(saves[1].dailyCounters.missionsCompletedToday).toBe(2);
    expect(screen.getByText(/פעם ביום/)).toBeInTheDocument();
  }, SESSION_TEST_TIMEOUT_MS);
});
