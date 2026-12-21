import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeProfile, TEST_THEME } from '../../test/fixtures';
import { HebrewAudioContext } from '../../data/hebrewAudio';
import { TomorrowChestCard, TomorrowChestNote } from './TomorrowChestCard';

const TODAY = '2026-11-10';

function setup({ isDailyGoalDone = true, readsHebrewAloud = false, ...overrides }: Record<string, unknown> = {}) {
  const base = makeProfile({});
  const profile = makeProfile({
    stats: { ...base.stats, totalActiveDays: 1, streakDays: 1, streakLastDateStr: TODAY },
    ...overrides,
  });
  render(
    <TomorrowChestCard
      profile={profile}
      theme={TEST_THEME}
      todayStr={TODAY}
      isDailyGoalDone={isDailyGoalDone as boolean}
      readsHebrewAloud={readsHebrewAloud as boolean}
    />,
  );
}

const queryCard = () => screen.queryByRole('region', { name: 'התיבה של מחר' });

describe('TomorrowChestCard', () => {
  it("shows the closed chest once a new learner's first day reached the daily goal", () => {
    setup();
    expect(queryCard()).toBeInTheDocument();
    expect(screen.getByText(/חוזרים מחר\? התיבה תיפתח ובתוכה 20/)).toBeInTheDocument();
  });

  it('never blocks play: it has no button but the read-aloud one', () => {
    setup();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('reads aloud for grades 1–2', () => {
    setup({ readsHebrewAloud: true });
    expect(screen.getByRole('button', { name: 'הקשבה' })).toBeInTheDocument();
  });

  it('waits for the daily goal before it shows', () => {
    setup({ isDailyGoalDone: false });
    expect(queryCard()).not.toBeInTheDocument();
  });

  it('shows nothing after the first day', () => {
    setup({ stats: { ...makeProfile({}).stats, totalActiveDays: 1, streakLastDateStr: '2026-11-09' } });
    expect(queryCard()).not.toBeInTheDocument();
  });

  it('shows nothing once the welcome-back gift was claimed', () => {
    setup({ hasClaimedWelcomeBack: true });
    expect(queryCard()).not.toBeInTheDocument();
  });
});

describe('TomorrowChestNote (the victory screen)', () => {
  it('shows the chest line', () => {
    render(<TomorrowChestNote theme={TEST_THEME} currencyNameHe="יהלומים" />);
    expect(screen.getByText(/חוזרים מחר\? התיבה תיפתח ובתוכה 20/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('reads it aloud for grades 1–2', () => {
    render(
      <HebrewAudioContext.Provider value>
        <TomorrowChestNote theme={TEST_THEME} currencyNameHe="יהלומים" />
      </HebrewAudioContext.Provider>,
    );
    expect(screen.getByRole('button', { name: 'הקשבה' })).toBeInTheDocument();
  });
});
