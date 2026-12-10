import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAppShareCardDone, markAppShareCardDone } from './appShare';

describe('the card memory', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('is not done until marked, per account', () => {
    expect(isAppShareCardDone('u1')).toBe(false);
    markAppShareCardDone('u1');
    expect(isAppShareCardDone('u1')).toBe(true);
    expect(isAppShareCardDone('u2')).toBe(false);
  });

  it('counts as done when storage is blocked, so a card that cannot close for good never shows', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(isAppShareCardDone('u1')).toBe(true);
  });
});
