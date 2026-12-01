/**
 * "Call a parent" above the sign-up consent box (onboarding audit step 8, 2026-12-01). A child signing
 * up alone reaches a box only a parent may tick; this line tells them to fetch one, so they don't tick
 * it themselves or give up. It adds words only: the box, its wording and the check before going on
 * stay as they are. Shown wherever a parent agrees (under 13, and before a grade is picked, the safe
 * default); read aloud once grade 1 or 2 is picked (they can't read yet). Wording is the owner's call.
 */
import { GradeId, getAgeForGrade } from '../types/learner';
import { PARENT_APPROVAL_AGE } from './friends';
import { playsHebrewAloud } from './hebrewAudio';

export const PARENT_CALLOUT_TITLE_HE = 'קוראים להורה ✋';
export const PARENT_CALLOUT_BODY_HE = 'את התיבה הזאת הורה קורא ומסמן.';

/** The one Gemini clip (hebrewCorpus.ts): the title without the emoji, then the line. */
export const PARENT_CALLOUT_SPOKEN_HE = `קוראים להורה! ${PARENT_CALLOUT_BODY_HE}`;

/** Whether the consent box is a parent's: under 13, or no grade picked yet. */
export function showsParentCallout(gradeId: GradeId | null): boolean {
  return gradeId === null || getAgeForGrade(gradeId) < PARENT_APPROVAL_AGE;
}

/** Whether the line plays by itself: only once grade 1 or 2 is picked. */
export function readsParentCalloutAloud(gradeId: GradeId | null): boolean {
  if (gradeId === null) return false;
  return playsHebrewAloud({ gradeId, age: getAgeForGrade(gradeId) });
}
