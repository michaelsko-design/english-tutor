import { describe, expect, it } from 'vitest';
import { makeProfile } from '../test/fixtures';
import type { LearnerProfile } from '../types/learner';
import { getReminderAskCount, recordReminderAsk } from './reminderAsk';

const TODAY = '2026-11-20';

function profileWith(overrides: Partial<LearnerProfile>, stats: Partial<LearnerProfile['stats']> = {}): LearnerProfile {
  const base = makeProfile();
  return { ...base, ...overrides, stats: { ...base.stats, ...stats } };
}

describe('getReminderAskCount', () => {
  it('derives the count of a profile from before the count existed', () => {
    expect(getReminderAskCount(profileWith({}))).toBe(0);
    expect(getReminderAskCount(profileWith({ reminderDeclinedAtStr: '2026-11-18' }))).toBe(1);
    expect(getReminderAskCount(profileWith({ reminderDeclinedAtStr: '2026-11-18', hasSeenReminderReask: true }))).toBe(2);
    expect(getReminderAskCount(profileWith({ reminderAskCount: 1, hasSeenReminderReask: true }))).toBe(1);
  });
});

describe('recordReminderAsk', () => {
  it('counts the ask and keeps the decline day only for a "not now"', () => {
    const declined = recordReminderAsk(profileWith({}), TODAY, true);
    expect(declined).toMatchObject({ reminderAskCount: 1, reminderLastAskedAtStr: TODAY, reminderDeclinedAtStr: TODAY });
    const accepted = recordReminderAsk(profileWith({ reminderAskCount: 1 }), TODAY, false);
    expect(accepted.reminderAskCount).toBe(2);
    expect(accepted.reminderDeclinedAtStr).toBeUndefined();
  });

  it('does not change the profile it was given', () => {
    const profile = profileWith({});
    recordReminderAsk(profile, TODAY, true);
    expect(profile.reminderAskCount).toBeUndefined();
  });
});
