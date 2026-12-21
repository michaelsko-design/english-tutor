import { describe, expect, it } from 'vitest';
import { makeProfile } from '../test/fixtures';
import { advanceStreak } from './streak';
import { inflectHebrew } from '../utils/hebrewGender';
import {
  applyWelcomeBack,
  isTomorrowChestWaiting,
  isWelcomeBackDue,
  TOMORROW_CHEST_SPOKEN_HE,
  WELCOME_BACK_DIAMONDS,
  WELCOME_BACK_SPOKEN_HE,
} from './welcomeBack';

const TODAY = '2026-11-10';
const YESTERDAY = '2026-11-09';

const afterFirstDay = (overrides: Record<string, unknown> = {}) =>
  makeProfile({
    stats: { ...makeProfile({}).stats, totalActiveDays: 1, streakDays: 1, streakLastDateStr: YESTERDAY },
    ...overrides,
  });

describe('isWelcomeBackDue', () => {
  it('is due when a learner who played one day returns on a later day', () => {
    expect(isWelcomeBackDue(afterFirstDay(), TODAY)).toBe(true);
  });

  it('is due after a longer gap too, since that is when a welcome back matters most', () => {
    expect(isWelcomeBackDue(afterFirstDay(), '2026-11-20')).toBe(true);
  });

  it('is not due on the day of the first lesson or mission itself', () => {
    expect(isWelcomeBackDue(afterFirstDay(), YESTERDAY)).toBe(false);
  });

  it('is not due for a learner who has not finished a first day yet', () => {
    const fresh = makeProfile({ stats: { ...makeProfile({}).stats, totalActiveDays: 0 } });
    expect(isWelcomeBackDue(fresh, TODAY)).toBe(false);
  });

  it('is not due for learners with more than one active day: it is a new-learner gift', () => {
    const regular = makeProfile({ stats: { ...makeProfile({}).stats, totalActiveDays: 12, streakLastDateStr: YESTERDAY } });
    expect(isWelcomeBackDue(regular, TODAY)).toBe(false);
  });

  it('stays due on the return day after its first mission, so playing before claiming keeps the promised chest', () => {
    const firstDay = afterFirstDay();
    const afterDayTwoMission = { ...firstDay, stats: advanceStreak(firstDay, TODAY) };
    expect(afterDayTwoMission.stats.totalActiveDays).toBe(2);
    expect(isWelcomeBackDue(afterDayTwoMission, TODAY)).toBe(true);
  });

  it('is not due on a third active day: the gift is for the return day', () => {
    const dayTwo = { ...afterFirstDay(), stats: advanceStreak(afterFirstDay(), TODAY) };
    const dayThree = { ...dayTwo, stats: advanceStreak(dayTwo, '2026-11-11') };
    expect(isWelcomeBackDue(dayThree, '2026-11-11')).toBe(false);
  });

  it('is not due again once claimed', () => {
    expect(isWelcomeBackDue(afterFirstDay({ hasClaimedWelcomeBack: true }), TODAY)).toBe(false);
  });
});

describe('applyWelcomeBack', () => {
  it('pays the gems once and marks the gift as claimed', () => {
    const profile = afterFirstDay();
    const paid = applyWelcomeBack(profile);
    expect(paid.stats.diamonds).toBe(profile.stats.diamonds + WELCOME_BACK_DIAMONDS);
    expect(paid.hasClaimedWelcomeBack).toBe(true);
    expect(profile.hasClaimedWelcomeBack).toBeUndefined();
  });

  it('never pays twice', () => {
    const paid = applyWelcomeBack(afterFirstDay());
    expect(applyWelcomeBack(paid)).toBe(paid);
  });

  it('is 20 gems', () => {
    expect(WELCOME_BACK_DIAMONDS).toBe(20);
  });
});

describe('isTomorrowChestWaiting', () => {
  it("waits on a new learner's first day: the gift opens tomorrow", () => {
    expect(isTomorrowChestWaiting(afterFirstDay(), YESTERDAY)).toBe(true);
  });

  it('is not waiting the next day: then the welcome-back gift itself is due', () => {
    expect(isTomorrowChestWaiting(afterFirstDay(), TODAY)).toBe(false);
  });

  it('is not waiting before a first day was played', () => {
    const fresh = makeProfile({ stats: { ...makeProfile({}).stats, totalActiveDays: 0 } });
    expect(isTomorrowChestWaiting(fresh, TODAY)).toBe(false);
  });

  it('is not waiting for learners with more than one active day', () => {
    const regular = makeProfile({ stats: { ...makeProfile({}).stats, totalActiveDays: 12, streakLastDateStr: TODAY } });
    expect(isTomorrowChestWaiting(regular, TODAY)).toBe(false);
  });

  it('is not waiting once the gift was claimed', () => {
    expect(isTomorrowChestWaiting(afterFirstDay({ hasClaimedWelcomeBack: true }), YESTERDAY)).toBe(false);
  });
});

describe('spoken lines for grades 1–2', () => {
  it('say the gift in words, in step with WELCOME_BACK_DIAMONDS', () => {
    // The clips say the number as a word: update both lines (and re-render them) if it changes
    expect(WELCOME_BACK_DIAMONDS).toBe(20);
    expect(TOMORROW_CHEST_SPOKEN_HE).toMatch(/עשרים יהלומים/);
    expect(WELCOME_BACK_SPOKEN_HE).toMatch(/עשרים יהלומים/);
  });

  it('are gender-neutral plural, so one clip serves every learner', () => {
    for (const line of [TOMORROW_CHEST_SPOKEN_HE, WELCOME_BACK_SPOKEN_HE]) {
      expect(inflectHebrew(line, 'girl')).toBe(line);
      expect(inflectHebrew(line, 'boy')).toBe(line);
    }
  });
});
