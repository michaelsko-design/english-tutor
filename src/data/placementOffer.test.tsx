import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProfile } from '../test/fixtures';
import { inflectHebrew } from '../utils/hebrewGender';
import {
  isPlacementOfferDue,
  PLACEMENT_BUTTON_HE,
  PLACEMENT_OFFER_COPY,
  PLACEMENT_OFFER_MAX,
  PLACEMENT_OFFER_SPOKEN_HE,
  readPlacementOffer,
  recordPlacementOffer,
} from './placementOffer';

const withMissions = (missionsCompleted: number, extra: Record<string, unknown> = {}) =>
  makeProfile({ stats: { ...makeProfile({}).stats, missionsCompleted }, ...extra });

beforeEach(() => window.localStorage.clear());

describe('isPlacementOfferDue', () => {
  it('waits for the first finished mission', () => {
    expect(isPlacementOfferDue(withMissions(0), null)).toBe(false);
    expect(isPlacementOfferDue(withMissions(1), null)).toBe(true);
  });

  it('comes back after three more missions', () => {
    const record = { count: 1, missionsAtLast: 1 };
    expect(isPlacementOfferDue(withMissions(3), record)).toBe(false);
    expect(isPlacementOfferDue(withMissions(4), record)).toBe(true);
  });

  it('stops after the last offer', () => {
    expect(isPlacementOfferDue(withMissions(50), { count: PLACEMENT_OFFER_MAX, missionsAtLast: 7 })).toBe(false);
  });

  it('is never due once the test was taken', () => {
    const placementResult = { recommendedGradeId: 'grade-4', completedAt: '2026-11-05T10:00:00.000Z' };
    expect(isPlacementOfferDue(withMissions(5, { placementResult }), null)).toBe(false);
  });
});

describe('the offer record', () => {
  it('counts offers per learner', () => {
    recordPlacementOffer('kid-1', 1);
    recordPlacementOffer('kid-1', 4);
    expect(readPlacementOffer('kid-1')).toEqual({ count: 2, missionsAtLast: 4 });
    expect(readPlacementOffer('kid-2')).toBeNull();
  });

  it('treats unreadable or malformed data as no offer yet', () => {
    for (const raw of ['{oops', '5', '{"count":"x"}']) {
      window.localStorage.setItem('english_tutor_placement_offer_kid-1', raw);
      expect(readPlacementOffer('kid-1')).toBeNull();
    }
  });

  it('survives blocked storage', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => recordPlacementOffer('kid-1', 1)).not.toThrow();
    spy.mockRestore();
  });
});

it('the copy fits a girl and a boy alike', () => {
  for (const text of [...Object.values(PLACEMENT_OFFER_COPY), PLACEMENT_BUTTON_HE, PLACEMENT_OFFER_SPOKEN_HE]) {
    expect(inflectHebrew(text, 'boy')).toBe(text);
    expect(inflectHebrew(text, 'girl')).toBe(text);
  }
});
