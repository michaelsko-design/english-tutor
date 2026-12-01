/**
 * The mission's voice step meets the browser's mic question (onboarding audit step 5, 2026-12-01).
 * Before the browser asks, a one-line card says what is coming and which button to press; a
 * refusal gets a kind line and a big "skip, speak next time" button instead of a technical error.
 * The lines are gender-neutral plural (one clip each) and grades 1–2 hear them
 * (`scripts/tts/hebrewCorpus.ts` renders `MIC_SPOKEN_LINES_HE`).
 */

/** What the browser says about the mic: `unknown` where it can't tell (no Permissions API for it). */
export type MicPermission = 'granted' | 'denied' | 'prompt' | 'unknown';

/** What the voice step shows in place of the plain mic button. */
export type VoiceMicState = 'intro' | 'blocked' | 'ready';

export const MIC_INTRO_HE = "עכשיו נדבר באנגלית! הדפדפן ישאל אם מותר להשתמש במיקרופון - לחצו 'אישור' 🎤";
export const MIC_INTRO_BUTTON_HE = 'הבנתי, בואו נדבר! 🎤';

export const MIC_BLOCKED_HE = 'המיקרופון כבוי, וזה בסדר! אפשר לדלג ולדבר בפעם הבאה 😊';
export const MIC_BLOCKED_SKIP_HE = 'דילוג - נדבר בפעם הבאה ⏭️';
export const MIC_BLOCKED_RETRY_HE = 'לנסות שוב 🎤';
/** For a parent nearby; not read aloud */
export const MIC_BLOCKED_PARENT_HE = 'להורים: אפשר להפעיל את המיקרופון בהגדרות האתר בדפדפן.';

/** The feedback after skipping a refused mic */
export const MIC_BLOCKED_SKIPPED_HE = 'אין בעיה! נדבר בפעם הבאה. ממשיכים 😊';

export const MIC_SPOKEN_LINES_HE: readonly string[] = [MIC_INTRO_HE, MIC_BLOCKED_HE, MIC_BLOCKED_SKIPPED_HE];

interface MicIntroInput {
  /** The browser can hear speech at all (otherwise it never asks) */
  isSupported: boolean;
  permission: MicPermission;
  /** This device showed the card before (only used where the browser can't tell) */
  hasSeenIntro: boolean;
}

/** The card shows while the browser is still going to ask; where it can't tell, once per device. */
export function shouldShowMicIntro({ isSupported, permission, hasSeenIntro }: MicIntroInput): boolean {
  if (!isSupported) return false;
  if (permission === 'prompt') return true;
  if (permission === 'unknown') return !hasSeenIntro;
  return false;
}

export function getVoiceMicState({ showsIntro, isRefused }: { showsIntro: boolean; isRefused: boolean }): VoiceMicState {
  if (isRefused) return 'blocked';
  return showsIntro ? 'intro' : 'ready';
}
