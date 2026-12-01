import { describe, expect, it } from 'vitest';
import { makeProfile } from '../test/fixtures';
import { inflectHebrew } from '../utils/hebrewGender';
import { REWARD_SHOP_ITEMS } from './rewardShop';
import {
  POINTER_HINTS,
  POINTER_HINT_SPOKEN_HE,
  PLAY_HINT_MAX_MISSIONS,
  getActivePointerHint,
  getCheapestShopPrice,
} from './pointerHints';

const withStats = (stats: Record<string, number>, extra: Record<string, unknown> = {}) => {
  const base = makeProfile({});
  return makeProfile({ stats: { ...base.stats, ...stats }, ...extra });
};
const none = () => false;
const seen = (...ids: string[]) => (id: string) => ids.includes(id);
const cheapestPaidId = [...REWARD_SHOP_ITEMS].filter((item) => item.costDiamonds > 0).sort((a, b) => a.costDiamonds - b.costDiamonds)[0].id;

describe('getActivePointerHint', () => {
  it('points at Play after the first mission', () => {
    expect(getActivePointerHint(withStats({ missionsCompleted: 1, diamonds: 0 }), none)).toBe('play');
  });

  it('points at nothing before the first mission', () => {
    expect(getActivePointerHint(withStats({ missionsCompleted: 0, diamonds: 500 }), none)).toBeNull();
  });

  it('does not point at Play for a learner who has played a while (existing learners)', () => {
    expect(getActivePointerHint(withStats({ missionsCompleted: PLAY_HINT_MAX_MISSIONS + 1, diamonds: 0 }), none)).toBeNull();
  });

  it('points at the shop once the learner can buy something and has bought nothing', () => {
    const profile = withStats({ missionsCompleted: 2, diamonds: getCheapestShopPrice() });
    expect(getActivePointerHint(profile, seen('play'))).toBe('shop');
  });

  it('does not point at the shop when nothing is affordable yet', () => {
    const profile = withStats({ missionsCompleted: 2, diamonds: getCheapestShopPrice() - 1 });
    expect(getActivePointerHint(profile, seen('play'))).toBeNull();
  });

  it('does not point at the shop for a learner who already bought something (free starters do not count)', () => {
    const profile = withStats(
      { missionsCompleted: 6, diamonds: 500 },
      { unlockedRewardIds: ['avatar-boba-cat', cheapestPaidId] }
    );
    // (the bought item may be room decor, which the room pointer is about: leave that one out here)
    expect(getActivePointerHint(profile, seen('play', 'room'))).toBeNull();
    const freeOnly = withStats({ missionsCompleted: 6, diamonds: 500 }, { unlockedRewardIds: ['avatar-boba-cat'] });
    expect(getActivePointerHint(freeOnly, seen('play', 'room'))).toBe('shop');
  });

  it('points at the room when a new item waits there and nothing was ever placed', () => {
    const profile = withStats({ missionsCompleted: 2, diamonds: 0 }, { unlockedRewardIds: ['avatar-boba-cat', 'room-sofa'] });
    expect(getActivePointerHint(profile, seen('play'))).toBe('room');
  });

  it('does not point at the room for the starter plant alone', () => {
    const profile = withStats({ missionsCompleted: 2, diamonds: 0 }, { unlockedRewardIds: ['avatar-boba-cat'] });
    expect(getActivePointerHint(profile, seen('play'))).toBeNull();
  });

  it('does not point at the room once anything was placed there', () => {
    const profile = withStats(
      { missionsCompleted: 2, diamonds: 0 },
      {
        unlockedRewardIds: ['avatar-boba-cat', 'room-sofa', 'room-lamp'],
        room: { placements: { 'floor-1': 'room-sofa' }, namedItemIds: [], updatedAt: '2026-11-30T10:00:00.000Z' },
      }
    );
    expect(getActivePointerHint(profile, seen('play'))).toBeNull();
  });

  it('offers them in order, play then shop then room, skipping the seen ones', () => {
    const profile = withStats(
      { missionsCompleted: 1, diamonds: 500 },
      { unlockedRewardIds: ['avatar-boba-cat', 'room-sofa'] }
    );
    expect(getActivePointerHint(profile, none)).toBe('play');
    expect(getActivePointerHint(profile, seen('play'))).toBe('shop');
    expect(getActivePointerHint(profile, seen('play', 'shop'))).toBe('room');
    expect(getActivePointerHint(profile, seen('play', 'shop', 'room'))).toBeNull();
  });
});

describe('pointer hint copy', () => {
  it('is short, gender-neutral plural Hebrew', () => {
    POINTER_HINTS.forEach((hint) => {
      expect(inflectHebrew(hint.textHe, 'girl')).toBe(hint.textHe);
      expect(inflectHebrew(hint.textHe, 'boy')).toBe(hint.textHe);
      expect(hint.textHe.length).toBeLessThanOrEqual(40);
    });
  });

  it('lists every line for the grades 1–2 read-aloud clips', () => {
    expect([...POINTER_HINT_SPOKEN_HE].sort()).toEqual(POINTER_HINTS.map((hint) => hint.textHe).sort());
  });
});
