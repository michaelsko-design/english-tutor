import { beforeEach, describe, expect, it } from 'vitest';
import {
  PARENT_SIGNUP_PENDING_MS,
  clearParentSignupPending,
  isParentSignupPending,
  markParentSignupPending,
} from './parentSignupPending';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
});

describe('parent sign-up in progress', () => {
  it('names only the account being signed up, for a short while', () => {
    markParentSignupPending('Dana.Levi', 1000);
    expect(isParentSignupPending('dana.levi@peachnote.tutor.local', 2000)).toBe(true);
    expect(isParentSignupPending('noa12@peachnote.tutor.local', 2000)).toBe(false);
    expect(isParentSignupPending('dana.levi@peachnote.tutor.local', 1000 + PARENT_SIGNUP_PENDING_MS + 1)).toBe(false);
    expect(isParentSignupPending(null, 2000)).toBe(false);
  });

  it('is gone once cleared', () => {
    markParentSignupPending('dana.levi', 1000);
    clearParentSignupPending();
    expect(isParentSignupPending('dana.levi@peachnote.tutor.local', 2000)).toBe(false);
  });
});
