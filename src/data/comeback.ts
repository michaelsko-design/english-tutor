/**
 * The comeback card (habit audit 2026-11-28, task 3): a learner whose streak ended and who comes back after a
 * few days sees their best streak and an invitation to start a new one, instead of a bare 0. It names what they
 * achieved, never what they lost (no countdown, no warning).
 */
import { LearnerProfile } from '../types/learner';
import { daysBetween } from '../utils/dates';
import { getBestStreak, getCurrentStreak } from './streak';

/** Days since the last practice before the card shows */
export const COMEBACK_MIN_DAYS_AWAY = 3;
/** The smallest best streak worth naming */
export const COMEBACK_MIN_BEST_STREAK = 3;

/** What grades 1–2 hear (Feature 47): fixed, with no number, so one clip serves everyone */
export const COMEBACK_SPOKEN_HE = 'טוב לראות אתכם שוב! בואו נתחיל רצף חדש.';

/** True for a learner back after `COMEBACK_MIN_DAYS_AWAY`+ days whose streak ended and whose best is worth naming. */
export function isComebackDue(profile: LearnerProfile, todayStr: string): boolean {
  const lastDateStr = profile.stats.streakLastDateStr;
  if (!lastDateStr || daysBetween(lastDateStr, todayStr) < COMEBACK_MIN_DAYS_AWAY) return false;
  if (getCurrentStreak(profile, todayStr) > 0) return false;
  return getBestStreak(profile) >= COMEBACK_MIN_BEST_STREAK;
}

/** The best streak in words: "3 ימים ברצף" and up (the card only shows from 3). */
export function getComebackBestHe(bestStreak: number): string {
  return `השיא שלכם: ${bestStreak} ימים ברצף 🔥`;
}

/** Closing the card hides it for this absence only: the key holds the last practice day it was closed for. */
const dismissKeyFor = (uid: string) => `english_tutor_comeback_dismissed_${uid}`;

export function isComebackDismissed(uid: string, lastDateStr: string | undefined): boolean {
  try {
    return lastDateStr !== undefined && window.localStorage.getItem(dismissKeyFor(uid)) === lastDateStr;
  } catch {
    return false;
  }
}

export function dismissComeback(uid: string, lastDateStr: string | undefined): void {
  if (lastDateStr === undefined) return;
  try {
    window.localStorage.setItem(dismissKeyFor(uid), lastDateStr);
  } catch {
    // Storage may be blocked (private mode): the card then only hides until the next visit
  }
}
