import { LearnerProfile } from '../types/learner';
import { PLACEMENT_QUESTION_COUNT, PLACEMENT_REWARD_DIAMONDS } from './placementTest';

/**
 * The home screen's offer of the placement test (`components/home/PlacementCard.tsx`). A card that was
 * shown counts as an offer, also when it was ignored, so it never holds the one home-card place for long:
 * the next offer waits for a few more missions, and after the last one only the permanent buttons stay
 * (map title, settings, stats sheet). Hebrew is gender-neutral plural.
 */
export const PLACEMENT_OFFER_MAX = 3;
export const PLACEMENT_OFFER_GAP_MISSIONS = 3;
const FIRST_OFFER_MISSIONS = 1;

/** The permanent buttons, the same words everywhere (and the same for a girl and a boy) */
export const PLACEMENT_BUTTON_HE = 'איזו רמה מתאימה לי? 🎯';

export const PLACEMENT_OFFER_COPY = {
  titleHe: 'איזו רמה מתאימה לכם? 🎯',
  bodyHe: `${PLACEMENT_QUESTION_COUNT} שאלות קצרות, בערך 3 דקות. בסוף מקבלים ${PLACEMENT_REWARD_DIAMONDS} 💎`,
  startHe: 'בודקים!',
  laterHe: 'לא עכשיו',
} as const;

/** The card read aloud for grades 1–2 (clip: `scripts/tts/hebrewCorpus.ts`) */
export const PLACEMENT_OFFER_SPOKEN_HE = 'איזו רמה מתאימה לכם? עונים על כמה שאלות קצרות, ובסוף מקבלים יהלומים.';

export interface PlacementOfferRecord {
  /** Offers shown so far */
  count: number;
  /** `stats.missionsCompleted` when the last one was shown */
  missionsAtLast: number;
}

export function isPlacementOfferDue(profile: LearnerProfile, record: PlacementOfferRecord | null): boolean {
  if (profile.placementResult) return false;
  const { missionsCompleted } = profile.stats;
  if (!record) return missionsCompleted >= FIRST_OFFER_MISSIONS;
  if (record.count >= PLACEMENT_OFFER_MAX) return false;
  return missionsCompleted - record.missionsAtLast >= PLACEMENT_OFFER_GAP_MISSIONS;
}

const keyFor = (accountKey: string) => `english_tutor_placement_offer_${accountKey}`;

function isRecord(value: unknown): value is PlacementOfferRecord {
  if (typeof value !== 'object' || value === null) return false;
  const { count, missionsAtLast } = value as Partial<PlacementOfferRecord>;
  return Number.isFinite(count) && Number.isFinite(missionsAtLast);
}

/** Device only, not synced (like the home tips): an extra offer on another device is harmless */
export function readPlacementOffer(accountKey: string): PlacementOfferRecord | null {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(keyFor(accountKey)) ?? 'null');
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function recordPlacementOffer(accountKey: string, missionsCompleted: number): void {
  const next: PlacementOfferRecord = {
    count: (readPlacementOffer(accountKey)?.count ?? 0) + 1,
    missionsAtLast: missionsCompleted,
  };
  try {
    window.localStorage.setItem(keyFor(accountKey), JSON.stringify(next));
  } catch {
    // Storage blocked (private mode): the offer may show again next visit, which is harmless
  }
}
