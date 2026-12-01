import { LearnerProfile } from '../types/learner';
import { REWARD_SHOP_ITEMS } from './rewardShop';
import { ROOM_STARTER_ITEM_IDS, getRoom, getUnplacedRoomItems } from './room';

/**
 * Onboarding audit step 7: one-time pointers on the real buttons (Play, the shop, the room) in place of
 * teaching with the tour (still on the ❓ button). One per home visit, each shown once per learner on this
 * device, and only while nothing else is on top of the home screen (`hooks/usePointerHint.ts`). Hebrew is
 * gender-neutral plural; grades 1–2 hear it (clips: `POINTER_HINT_SPOKEN_HE` in `scripts/tts/hebrewCorpus.ts`).
 */
export type PointerHintId = 'play' | 'shop' | 'room';

export interface PointerHint {
  id: PointerHintId;
  textHe: string;
}

/** In the order they are offered */
export const POINTER_HINTS: readonly PointerHint[] = [
  { id: 'play', textHe: 'לוחצים כאן ומשחקים!' },
  { id: 'shop', textHe: 'יש לכם יהלומים! כאן החנות' },
  { id: 'room', textHe: 'יש לכם פריט חדש! הוא מחכה בחדר' },
];

export const POINTER_HINT_SPOKEN_HE: readonly string[] = POINTER_HINTS.map((hint) => hint.textHe);

/** Learners past this many missions already know Play (so existing learners are not shown it) */
export const PLAY_HINT_MAX_MISSIONS = 3;

const PAID_SHOP_ITEMS = REWARD_SHOP_ITEMS.filter((item) => item.costDiamonds > 0);
const PAID_SHOP_ITEM_IDS = new Set(PAID_SHOP_ITEMS.map((item) => item.id));
const CHEAPEST_SHOP_PRICE = Math.min(...PAID_SHOP_ITEMS.map((item) => item.costDiamonds));

/** The price of the cheapest item that costs anything, so the shop pointer never leads to a shop with nothing to buy */
export function getCheapestShopPrice(): number {
  return CHEAPEST_SHOP_PRICE;
}

function hasBoughtFromShop(profile: LearnerProfile): boolean {
  return (profile.unlockedRewardIds || []).some((id) => PAID_SHOP_ITEM_IDS.has(id));
}

function hasNewRoomItemWaiting(profile: LearnerProfile): boolean {
  const hasPlacedAnything = Object.keys(getRoom(profile).placements).length > 0;
  if (hasPlacedAnything) return false;
  return getUnplacedRoomItems(profile).some((item) => !ROOM_STARTER_ITEM_IDS.includes(item.id));
}

function isHintRelevant(id: PointerHintId, profile: LearnerProfile): boolean {
  const { missionsCompleted, diamonds } = profile.stats;
  if (missionsCompleted < 1) return false;
  switch (id) {
    case 'play':
      return missionsCompleted <= PLAY_HINT_MAX_MISSIONS;
    case 'shop':
      return diamonds >= CHEAPEST_SHOP_PRICE && !hasBoughtFromShop(profile);
    case 'room':
      return hasNewRoomItemWaiting(profile);
    default:
      return false;
  }
}

/** The pointer to show now: the first relevant one not seen yet, or null */
export function getActivePointerHint(profile: LearnerProfile, isSeen: (id: PointerHintId) => boolean): PointerHintId | null {
  return POINTER_HINTS.find((hint) => !isSeen(hint.id) && isHintRelevant(hint.id, profile))?.id ?? null;
}

export function getPointerHintText(id: PointerHintId): string {
  return POINTER_HINTS.find((hint) => hint.id === id)?.textHe ?? '';
}

const keyFor = (uid: string, id: PointerHintId) => `english_tutor_pointer_hint_${id}_${uid}`;

/** Device only, not synced (like the home tips): seeing a pointer once more on another device is harmless */
export function isPointerHintSeen(uid: string, id: PointerHintId): boolean {
  try {
    return window.localStorage.getItem(keyFor(uid, id)) === '1';
  } catch {
    return false;
  }
}

export function markPointerHintSeen(uid: string, id: PointerHintId): void {
  try {
    window.localStorage.setItem(keyFor(uid, id), '1');
  } catch {
    // Storage blocked (private mode): the pointer may show again next visit, which is harmless
  }
}
