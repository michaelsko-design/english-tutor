import { APP_NAME } from '../config/appInfo';
import { SOURCE_PARAM } from '../config/marketingSources';
import type { LearnerGender } from '../types/learner';
import { STREAK_REWARD_DAYS } from './streakReward';

/**
 * "Share the app": a learner sends the app to friends from their own phone (the device's share sheet,
 * or a WhatsApp link). Kept legal for a children's service (docs/legal/child-facing-pro-review.md):
 * no reward for sharing, no Pro, no price and no offer in the message, and nothing about the sharer
 * (no name, username or friend code). We never see who it went to; only a tap is counted.
 */

/** The `?src=` tag of a shared link (config/marketingSources.ts) */
export const APP_SHARE_SOURCE = 'kid-share';

/** Where the share was tapped; each place is its own analytics counter (services/analytics/events.ts) */
export type AppSharePlace = 'menu' | 'settings' | 'card' | 'hud';

/** The app itself: the friend is usually a child who wants to play. Sign-up still asks under-13s for a parent, and the tag is kept (main.tsx) */
export function buildAppShareUrl(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/?${SOURCE_PARAM}=${APP_SHARE_SOURCE}`;
}

/** The message in the sender's own voice; the reader's gender is unknown, so the invite is plural */
export function buildAppShareMessageHe(gender: LearnerGender, url: string): string {
  const learns = gender === 'girl' ? 'לומדת' : 'לומד';
  return `אני ${learns} אנגלית ב-${APP_NAME} 🎮 משימות, יהלומים וחדר משלי. רוצים לנסות גם?\n${url}`;
}

export const APP_SHARE_TITLE_HE = `${APP_NAME} – אנגלית בכיף`;
export const APP_SHARE_MENU_LABEL_HE = 'שיתוף האפליקציה עם חברים';

/** The one-time home card (gender-neutral plural, like the other home asks) */
export const APP_SHARE_CARD_TITLE_HE = 'איזה רצף! 🔥';
export const APP_SHARE_CARD_BODY_HE = 'יש לכם חברים שרוצים ללמוד אנגלית? אפשר לשלוח להם את האפליקציה.';
/** In the Hebrew corpus (scripts/tts/hebrewCorpus.ts). No streak number: the card may show on any later day */
export const APP_SHARE_CARD_SPOKEN_HE = 'איזה רצף! יש לכם חברים שרוצים ללמוד אנגלית? אפשר לשלוח להם את האפליקציה.';

/** The card shows from a streak this long */
export const APP_SHARE_CARD_MIN_STREAK = STREAK_REWARD_DAYS;

const cardDoneKey = (accountKey: string) => `english_tutor_app_share_card_done_${accountKey}`;

/** Shared or "not now": the card never shows again for this account on this device */
export function isAppShareCardDone(accountKey: string): boolean {
  try {
    return localStorage.getItem(cardDoneKey(accountKey)) === '1';
  } catch {
    // Storage blocked: treat it as done, so a card that can't be closed for good is never shown
    return true;
  }
}

export function markAppShareCardDone(accountKey: string): void {
  try {
    localStorage.setItem(cardDoneKey(accountKey), '1');
  } catch {
    // Storage blocked: isAppShareCardDone already keeps the card hidden
  }
}
