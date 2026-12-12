import { beforeEach, describe, expect, it } from 'vitest';
import {
  PENDING_CONSENT_MAX_AGE_MS,
  PENDING_PARENT_CONSENT_KEY,
  buildParentConsent,
  readPendingConsent,
  savePendingConsent,
} from './pendingParentConsent';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { window?: unknown }).window = {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
});

describe('pending parent agreement', () => {
  it('keeps a fresh agreement and clears it', () => {
    const now = new Date('2026-12-12T10:00:00Z');
    savePendingConsent(buildParentConsent(now));
    expect(readPendingConsent(now.getTime() + 1000)).toMatchObject({ acceptedAt: now.toISOString() });
    savePendingConsent(null);
    expect(readPendingConsent(now.getTime())).toBeNull();
  });

  it('does not use an old agreement for an account that signs in now', () => {
    const now = new Date('2026-12-12T10:00:00Z');
    savePendingConsent(buildParentConsent(now));
    expect(readPendingConsent(now.getTime() + PENDING_CONSENT_MAX_AGE_MS + 1)).toBeNull();
  });

  it('ignores anything that is not a whole agreement', () => {
    store.set(PENDING_PARENT_CONSENT_KEY, '{"acceptedAt":"2026-12-12T10:00:00Z"}');
    expect(readPendingConsent(Date.parse('2026-12-12T10:01:00Z'))).toBeNull();
    store.set(PENDING_PARENT_CONSENT_KEY, 'not json');
    expect(readPendingConsent()).toBeNull();
  });
});
