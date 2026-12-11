import { describe, expect, it } from 'vitest';
import { LearnerProfile } from '../types/learner';
import { recordDailyActivity, settleEarlierDayQuests } from './progressRewards';
import { pickDailyQuestIds } from './dailyQuests';

const THURSDAY = '2026-12-10';
const FRIDAY = '2026-12-11';

/** The tester's case: Thursday's word game and contest done, neither collected */
const thursdayProfile: LearnerProfile = {
  isOnboarded: true,
  name: 'Noa',
  age: 10,
  gender: 'girl',
  gradeId: 'grade-5',
  preferredTier: 'challenger',
  themeId: 'cozy-studio',
  isShabbatObserver: false,
  stats: {
    xp: 140,
    level: 1,
    stars: 0,
    maxPossibleStars: 36,
    diamonds: 50,
    streakDays: 2,
    streakLastDateStr: THURSDAY,
    totalActiveDays: 2,
    shabbatShieldActive: false,
    wordsMastered: 0,
    missionsCompleted: 0,
  },
  missionProgress: {},
  unlockedRewardIds: [],
  claimedDailyQuestIds: [],
  dailyCounters: {
    dateStr: THURSDAY,
    missionsCompletedToday: 2,
    voiceWordsPracticedToday: 0,
    threeStarMissionsToday: 0,
    kindCounts: { 'word-game': 1, contest: 1 },
    questIds: ['quest-daily-mission', 'quest-word-game', 'quest-contest'],
  },
  createdAt: '2026-09-01T00:00:00.000Z',
};

describe('settleEarlierDayQuests', () => {
  it("pays an earlier day's finished, unclaimed quests once and starts the new day empty", () => {
    const { profile, carriedDiamonds } = settleEarlierDayQuests(thursdayProfile, FRIDAY);

    // mission 20 + word game 15 + contest 20
    expect(carriedDiamonds).toBe(55);
    expect(profile.stats.diamonds).toBe(105);
    expect(profile.stats.xp).toBe(140 + 30 + 25 + 30);
    expect(profile.stats.level).toBe(2);
    expect(profile.claimedDailyQuestIds).toEqual([]);
    expect(profile.dailyCounters).toEqual({
      dateStr: FRIDAY,
      missionsCompletedToday: 0,
      voiceWordsPracticedToday: 0,
      threeStarMissionsToday: 0,
      // Frozen at once, so a cloud copy still on Thursday can't win the merge and pay twice
      questIds: pickDailyQuestIds(thursdayProfile, FRIDAY),
    });
  });

  it('pays nothing for claimed or unfinished quests', () => {
    const partly: LearnerProfile = {
      ...thursdayProfile,
      claimedDailyQuestIds: ['quest-daily-mission'],
      dailyCounters: { ...thursdayProfile.dailyCounters, kindCounts: { 'word-game': 1 } },
    };

    expect(settleEarlierDayQuests(partly, FRIDAY).carriedDiamonds).toBe(15);
  });

  it('changes nothing on the same day, so a second run pays nothing', () => {
    const settled = settleEarlierDayQuests(thursdayProfile, FRIDAY).profile;
    const again = settleEarlierDayQuests(settled, FRIDAY);

    expect(again.carriedDiamonds).toBe(0);
    expect(again.profile).toBe(settled);
  });

  it('pays nothing when the earlier day froze no quests', () => {
    const noQuests = { ...thursdayProfile, dailyCounters: { ...thursdayProfile.dailyCounters, questIds: undefined } };

    const { profile, carriedDiamonds } = settleEarlierDayQuests(noQuests, FRIDAY);

    expect(carriedDiamonds).toBe(0);
    expect(profile.stats).toBe(noQuests.stats);
    expect(profile.dailyCounters.dateStr).toBe(FRIDAY);
  });
});

describe('recordDailyActivity on a new day', () => {
  it("pays yesterday's unclaimed quests, then counts today's session against today's own quests", () => {
    const session = { missions: 1, voiceWords: 0, threeStarMissions: 0, kind: 'word-list' as const };
    const next = recordDailyActivity(thursdayProfile, session, FRIDAY);
    // The same session with nothing carried over (it may pay the streak reward too)
    const withoutCarry = recordDailyActivity({ ...thursdayProfile, dailyCounters: { ...thursdayProfile.dailyCounters, questIds: [] } }, session, FRIDAY);

    expect(next.stats.diamonds - withoutCarry.stats.diamonds).toBe(55);
    expect(next.dailyCounters.kindCounts).toEqual({ 'word-list': 1 });
    expect(next.dailyCounters.missionsCompletedToday).toBe(1);
    expect(next.dailyCounters.questIds).toEqual(pickDailyQuestIds(thursdayProfile, FRIDAY));
  });
});
