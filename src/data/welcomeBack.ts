import { LearnerProfile } from '../types/learner';

export const WELCOME_BACK_DIAMONDS = 20;

/**
 * What grades 1–2 hear (Feature 47): fixed, gender-neutral plural, the number as a word, so one clip
 * serves everyone. Update them (and re-render the clips) if `WELCOME_BACK_DIAMONDS` changes.
 */
export const TOMORROW_CHEST_SPOKEN_HE = 'חוזרים מחר? התיבה תיפתח ובתוכה עשרים יהלומים!';
export const WELCOME_BACK_SPOKEN_HE = 'ברוכים השבים! מחכה לכם מתנה על שחזרתם ללמוד: עשרים יהלומים.';

/**
 * The day-2 "welcome back" gift, for a new learner who finished one active day and now returns on a
 * later one (the next day or after a gap), for the whole of that return day. Learners with more than one active day are not new, and a
 * claimed gift is never offered again. Dates are local calendar days (`utils/dates.ts`).
 */
export function isWelcomeBackDue(profile: LearnerProfile, todayStr: string): boolean {
  if (profile.hasClaimedWelcomeBack) return false;
  const { totalActiveDays, streakLastDateStr } = profile.stats;
  if (!streakLastDateStr) return false;
  // Back after the first day, before playing today
  if (totalActiveDays === 1) return streakLastDateStr < todayStr;
  // ...or after a mission on that return day (it counts as the second active day): a learner who
  // taps Play before the card still gets the chest promised on day 0, until that day ends
  return totalActiveDays === 2 && streakLastDateStr === todayStr;
}

/**
 * The day-0 side of the same gift: a new learner on their first active day, the gift not yet claimed.
 * Once the day's goal is met, the victory screen and home show it as a closed chest that opens
 * tomorrow (the welcome-back card), so the first day ends with a reason to come back. It never
 * locks play. Derived from existing stats only: no profile field, so no sync or rules change.
 */
export function isTomorrowChestWaiting(profile: LearnerProfile, todayStr: string): boolean {
  if (profile.hasClaimedWelcomeBack) return false;
  const { totalActiveDays, streakLastDateStr } = profile.stats;
  return totalActiveDays === 1 && streakLastDateStr === todayStr;
}

/** The chest's line, gender-neutral plural, shared by the victory screen and the home card */
export function getTomorrowChestLineHe(currencyNameHe: string): string {
  return `חוזרים מחר? התיבה תיפתח ובתוכה ${WELCOME_BACK_DIAMONDS} ${currencyNameHe} 💎`;
}

/** The one-time gems for coming back; the same profile once they were paid. */
export function applyWelcomeBack(profile: LearnerProfile): LearnerProfile {
  if (profile.hasClaimedWelcomeBack) return profile;
  return {
    ...profile,
    hasClaimedWelcomeBack: true,
    stats: { ...profile.stats, diamonds: profile.stats.diamonds + WELCOME_BACK_DIAMONDS },
  };
}
