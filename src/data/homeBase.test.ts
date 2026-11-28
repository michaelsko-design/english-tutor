import { describe, expect, it } from 'vitest';
import {
  getFirstLaunchSteps,
  getHomeGreetingHe,
  getMapPeek,
  getPlayLabelHe,
  getQuestRings,
  getReadyQuestCount,
  getRingDash,
} from './homeBase';
import { ANCHOR_QUEST, ROTATING_QUESTS } from './dailyQuests';

/** The three classic quests: a mission, voice words, 3 stars */
const DAILY_QUESTS = [ANCHOR_QUEST, ...ROTATING_QUESTS.slice(0, 2)];
import { CurriculumUnit, MissionNode } from './curriculum';
import { DailyActivityCounters } from '../types/learner';

const counters = (overrides: Partial<DailyActivityCounters> = {}): DailyActivityCounters => ({
  dateStr: '2026-10-18',
  missionsCompletedToday: 0,
  voiceWordsPracticedToday: 0,
  threeStarMissionsToday: 0,
  ...overrides,
});

const makeUnit = (unitNumber: number, missionCount = 3): CurriculumUnit =>
  ({
    unitNumber,
    titleHe: `יחידה ${unitNumber}`,
    badgeEmoji: '🏰',
    missions: Array.from({ length: missionCount }, (_, i) => ({ id: `u${unitNumber}-m${i + 1}` }) as MissionNode),
  }) as CurriculumUnit;

describe('getQuestRings', () => {
  it('gives one ring per quest in order, empty at the start of the day', () => {
    const rings = getQuestRings(DAILY_QUESTS, counters(), []);

    expect(rings.map((r) => r.id)).toEqual(DAILY_QUESTS.map((q) => q.id));
    expect(rings.every((r) => r.ratio === 0 && r.state === 'progress')).toBe(true);
  });

  it('fills a ring partway and caps it at the target', () => {
    const rings = getQuestRings(DAILY_QUESTS, counters({ voiceWordsPracticedToday: 1, missionsCompletedToday: 4 }), []);
    const voice = rings.find((r) => r.id === 'quest-voice-words')!;
    const mission = rings.find((r) => r.id === 'quest-daily-mission')!;

    expect(voice).toMatchObject({ current: 1, target: 2, ratio: 0.5, state: 'progress' });
    expect(mission).toMatchObject({ current: 1, target: 1, ratio: 1, state: 'ready' });
  });

  it('marks a claimed quest as claimed even when its counter was reset', () => {
    const rings = getQuestRings(DAILY_QUESTS, counters(), ['quest-three-stars']);

    expect(rings.find((r) => r.id === 'quest-three-stars')!.state).toBe('claimed');
  });
});

describe('getReadyQuestCount', () => {
  it('counts only completed, unclaimed quests', () => {
    const counts = counters({ voiceWordsPracticedToday: 1, missionsCompletedToday: 4 });
    const rings = getQuestRings(DAILY_QUESTS, counts, []);
    expect(getReadyQuestCount(rings)).toBe(rings.filter((r) => r.state === 'ready').length);
    expect(getReadyQuestCount(rings)).toBeGreaterThan(0);
    const claimed = getQuestRings(DAILY_QUESTS, counts, DAILY_QUESTS.map((q) => q.id));
    expect(getReadyQuestCount(claimed)).toBe(0);
  });

  it('is zero when nothing is done', () => {
    expect(getReadyQuestCount(getQuestRings(DAILY_QUESTS, counters(), []))).toBe(0);
  });
});

describe('getRingDash', () => {
  it('leaves the given share of the ring drawn', () => {
    const { circumference, offset } = getRingDash(0.25, 10);

    expect(circumference).toBeCloseTo(2 * Math.PI * 10);
    expect(offset).toBeCloseTo(circumference * 0.75);
  });

  it('clamps the ratio to 0..1', () => {
    expect(getRingDash(2, 10).offset).toBe(0);
    expect(getRingDash(-1, 10).offset).toBeCloseTo(2 * Math.PI * 10);
  });
});

describe('getHomeGreetingHe', () => {
  const base = { name: 'נועה', bossGate: null, missionsToday: 0, isFirstMission: false, isDailyGoalDone: false };

  it('greets by name in gendered Hebrew', () => {
    expect(getHomeGreetingHe({ ...base, gender: 'girl' })).toBe('היי נועה! מוכנה למשימה של היום?');
    expect(getHomeGreetingHe({ ...base, gender: 'boy', name: 'איתי' })).toBe('היי איתי! מוכן למשימה של היום?');
  });

  it('falls back to a gendered nickname without a name', () => {
    expect(getHomeGreetingHe({ ...base, gender: 'girl', name: '  ' })).toContain('אלופה');
    expect(getHomeGreetingHe({ ...base, gender: 'boy', name: '' })).toContain('אלוף');
  });

  it('invites a first-timer to the first adventure', () => {
    expect(getHomeGreetingHe({ ...base, gender: 'boy', isFirstMission: true })).toContain('בוא נתחיל');
  });

  it('names the missing Boss stars on a replay suggestion', () => {
    const bossGate = { required: 4, earned: 1, missing: 3, isMet: false };

    expect(getHomeGreetingHe({ ...base, gender: 'girl', bossGate })).toContain('עוד 3 ⭐');
  });

  it('cheers after a mission today', () => {
    expect(getHomeGreetingHe({ ...base, gender: 'girl', missionsToday: 2 })).toContain('כל הכבוד נועה');
  });

  it('closes the day kindly after the daily goal, without asking for one more mission', () => {
    const bossGate = { required: 4, earned: 1, missing: 3, isMet: false };
    const greeting = getHomeGreetingHe({ ...base, gender: 'boy', missionsToday: 3, isDailyGoalDone: true, bossGate });

    expect(greeting).toBe('כל הכבוד נועה! סיימת את היעד של היום 🌙 נתראה מחר!');
    expect(greeting).not.toContain('עוד משימה');
  });
});

describe('getPlayLabelHe', () => {
  it('plays the next mission or replays for stars, by gender', () => {
    expect(getPlayLabelHe('girl', false)).toBe('בואי נשחק!');
    expect(getPlayLabelHe('boy', false)).toBe('בוא נשחק!');
    expect(getPlayLabelHe('girl', true)).toBe('שפרי כוכבים');
    expect(getPlayLabelHe('boy', true)).toBe('שפר כוכבים');
  });
});

describe('getMapPeek', () => {
  const units = [makeUnit(1), makeUnit(2)];

  it('points at the first unit with a mission without stars', () => {
    const peek = getMapPeek(units, { 'u1-m1': 3, 'u1-m2': 2, 'u1-m3': 1, 'u2-m1': 1 });

    expect(peek).toEqual({
      unitNumber: 2,
      unitTitleHe: 'יחידה 2',
      unitEmoji: '🏰',
      starsEarned: 7,
      starsPossible: 18,
      missionsCompleted: 4,
      missionsTotal: 6,
    });
  });

  it('gives the current unit its drawn picture from the missions’ grade', () => {
    const unit = { ...makeUnit(13), missions: [{ id: 'g1-u31-m1' } as MissionNode] };

    expect(getMapPeek([unit], {})?.unitPictureId).toBe('map-autumn-winter-holidays');
  });

  it('stays on the last unit once every mission has stars, and ignores other grades', () => {
    const progress = Object.fromEntries(units.flatMap((u) => u.missions.map((m) => [m.id, 3])));
    const peek = getMapPeek(units, { ...progress, 'other-grade': 3 });

    expect(peek).toMatchObject({ unitNumber: 2, starsEarned: 18, missionsCompleted: 6 });
  });

  it('returns null for a grade without units', () => {
    expect(getMapPeek([], {})).toBeNull();
  });
});

describe('getFirstLaunchSteps', () => {
  const idle = { hasSeenWelcomeGift: true };

  it('is just the greeting for a learner who has not seen the chest', () => {
    expect(getFirstLaunchSteps({ hasSeenWelcomeGift: false })).toEqual(['greeting']);
  });

  it('has no app tour and no placement test: those are tips on the home screen now', () => {
    const everything = getFirstLaunchSteps({
      hasSeenWelcomeGift: false,
      isOfferingFirstLesson: true,
      isOfferingFirstMission: true,
      isOfferingFirstWin: true,
    });
    expect(everything).not.toContain('tour');
    expect(everything).not.toContain('placement');
  });

  it('puts the first lesson (grades 1-2) right after the greeting', () => {
    expect(getFirstLaunchSteps({ hasSeenWelcomeGift: false, isOfferingFirstLesson: true })).toEqual(['greeting', 'firstLesson']);
  });

  it('starts the first mission (grade 3+) right after the greeting', () => {
    expect(getFirstLaunchSteps({ hasSeenWelcomeGift: false, isOfferingFirstMission: true })).toEqual(['greeting', 'firstMission']);
  });

  it('shows the first win after the lesson or the mission', () => {
    expect(getFirstLaunchSteps({ ...idle, isOfferingFirstWin: true })).toEqual(['firstWin']);
    expect(getFirstLaunchSteps({ ...idle, isOfferingFirstLesson: true, isOfferingFirstWin: true })).toEqual(['firstLesson', 'firstWin']);
  });

  it('is empty once everything was done', () => {
    expect(getFirstLaunchSteps(idle)).toEqual([]);
  });
});

