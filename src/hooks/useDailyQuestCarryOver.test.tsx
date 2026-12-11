import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE } from '../data/defaultProfile';
import { resetDiamondFlights } from '../services/diamondFlight';
import type { LearnerProfile } from '../types/learner';
import { useDailyQuestCarryOver } from './useDailyQuestCarryOver';

const FRIDAY_NOON = new Date(2026, 11, 11, 12);
const THURSDAY = '2026-12-10';

const thursdayUnclaimed: LearnerProfile = {
  ...DEFAULT_PROFILE,
  isOnboarded: true,
  stats: { ...DEFAULT_PROFILE.stats, diamonds: 10 },
  claimedDailyQuestIds: [],
  dailyCounters: {
    dateStr: THURSDAY,
    missionsCompletedToday: 1,
    voiceWordsPracticedToday: 0,
    threeStarMissionsToday: 0,
    kindCounts: { 'word-game': 1 },
    questIds: ['quest-daily-mission', 'quest-word-game'],
  },
};

const setup = (start: LearnerProfile, isReady = true) => {
  let current = start;
  const onUpdateProfile = vi.fn((next: LearnerProfile) => {
    current = next;
  });
  const hook = renderHook(
    (p: { isReady: boolean }) =>
      useDailyQuestCarryOver({
        isReady: p.isReady,
        countersDateStr: current.dailyCounters.dateStr,
        getLatestProfile: () => current,
        onUpdateProfile,
      }),
    { initialProps: { isReady } }
  );
  return { hook, onUpdateProfile, latest: () => current };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FRIDAY_NOON);
});

afterEach(() => {
  resetDiamondFlights();
  vi.useRealTimers();
});

describe('useDailyQuestCarryOver', () => {
  it("pays yesterday's uncollected quests once the profile is ready", () => {
    const { hook, onUpdateProfile, latest } = setup(thursdayUnclaimed, false);
    expect(onUpdateProfile).not.toHaveBeenCalled();

    hook.rerender({ isReady: true });

    expect(latest().stats.diamonds).toBe(10 + 20 + 15);
    expect(latest().dailyCounters.dateStr).toBe('2026-12-11');
    expect(hook.result.current.carriedDiamonds).toBe(35);

    act(() => hook.result.current.dismiss());
    expect(hook.result.current.carriedDiamonds).toBe(0);
  });

  it('pays only once, even when the app comes back to the screen', () => {
    const { hook, onUpdateProfile } = setup(thursdayUnclaimed);
    hook.rerender({ isReady: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(onUpdateProfile).toHaveBeenCalledTimes(1);
  });

  it('leaves a profile from today alone', () => {
    const today = { ...thursdayUnclaimed, dailyCounters: { ...thursdayUnclaimed.dailyCounters, dateStr: '2026-12-11' } };
    const { onUpdateProfile, hook } = setup(today);

    expect(onUpdateProfile).not.toHaveBeenCalled();
    expect(hook.result.current.carriedDiamonds).toBe(0);
  });
});
