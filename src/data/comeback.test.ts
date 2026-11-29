import { describe, expect, it } from 'vitest';
import { getComebackBestHe, isComebackDue } from './comeback';
import { DEFAULT_PROFILE } from './defaultProfile';
import { LearnerProfile, LearnerStats } from '../types/learner';
import { inflectHebrew } from '../utils/hebrewGender';
import { COMEBACK_SPOKEN_HE } from './comeback';

// 2026-10-15 is a Thursday, 10-18 Sunday, 10-19 Monday
function learner(stats: Partial<LearnerStats>, profile: Partial<LearnerProfile> = {}): LearnerProfile {
  const base = DEFAULT_PROFILE;
  return { ...base, isShabbatObserver: false, ...profile, stats: { ...base.stats, ...stats } };
}

describe('isComebackDue', () => {
  const ended = { streakDays: 5, streakLastDateStr: '2026-10-15' };

  it('shows for a learner back after 3+ days whose streak ended', () => {
    expect(isComebackDue(learner(ended), '2026-10-19')).toBe(true);
  });

  it('waits until 3 days have passed', () => {
    expect(isComebackDue(learner(ended), '2026-10-17')).toBe(false);
  });

  it('stays away while the streak is still alive (Shabbat observer, or a shield)', () => {
    expect(isComebackDue(learner(ended, { isShabbatObserver: true }), '2026-10-18')).toBe(false);
    expect(isComebackDue(learner({ ...ended, streakShieldsBought: 3 }), '2026-10-19')).toBe(false);
  });

  it('needs a best streak worth naming and a first practice', () => {
    expect(isComebackDue(learner({ streakDays: 2, streakLastDateStr: '2026-10-15' }), '2026-10-19')).toBe(false);
    expect(isComebackDue(learner({ streakDays: 2, streakLastDateStr: '2026-10-15', bestStreak: 4 }), '2026-10-19')).toBe(true);
    expect(isComebackDue(learner({ streakDays: 0 }), '2026-10-19')).toBe(false);
  });
});

describe('comeback copy', () => {
  it('names the best streak and is the same for a girl and a boy', () => {
    expect(getComebackBestHe(6)).toBe('השיא שלכם: 6 ימים ברצף 🔥');
    expect(inflectHebrew(COMEBACK_SPOKEN_HE, 'boy')).toBe(COMEBACK_SPOKEN_HE);
    expect(inflectHebrew(COMEBACK_SPOKEN_HE, 'girl')).toBe(COMEBACK_SPOKEN_HE);
  });
});
