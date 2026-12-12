import type { LearnerProfile } from '../types/learner';

/**
 * The daily-reminder ask's record on the profile (§4.27). Since 2026-12-12 (owner decision) the ask
 * comes up at sign-up and at every later login until the reminder is on, with no cap
 * (hooks/useLoginReminderAsk.ts); "not now" stays easy and is never hidden. The count and the last
 * day are kept for the owner dashboard and the sync (`mergeLearnerProfiles`: higher count, later day).
 * The browser and the reminder state are checked by the ask itself (hooks/useReminderAskFlow.ts).
 */

/** How many times the learner was asked; profiles from before the count derive it from the old fields */
export function getReminderAskCount(profile: LearnerProfile): number {
  if (typeof profile.reminderAskCount === 'number') return profile.reminderAskCount;
  if (profile.hasSeenReminderReask) return 2;
  return profile.reminderDeclinedAtStr ? 1 : 0;
}

/** Records one ask (whatever the answer); a "not now" also keeps the day it was declined. */
export function recordReminderAsk(profile: LearnerProfile, todayStr: string, isDeclined: boolean): LearnerProfile {
  return {
    ...profile,
    reminderAskCount: getReminderAskCount(profile) + 1,
    reminderLastAskedAtStr: todayStr,
    ...(isDeclined ? { reminderDeclinedAtStr: todayStr } : {}),
  };
}
