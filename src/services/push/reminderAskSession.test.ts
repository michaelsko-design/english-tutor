import { beforeEach, describe, expect, it } from 'vitest';
import {
  REMINDER_ASK_SESSION_KEY,
  clearReminderAskSession,
  markAskedThisSession,
  resetReminderAskSessionForTests,
  wasAskedThisSession,
  type SessionStore,
} from './reminderAskSession';

function makeStore(initial: Record<string, string> = {}): SessionStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe('reminderAskSession', () => {
  beforeEach(() => resetReminderAskSessionForTests());

  it('is not asked yet in a new session', () => {
    expect(wasAskedThisSession('u1', makeStore())).toBe(false);
  });

  it('remembers the ask for the rest of the session, per account', () => {
    const store = makeStore();
    markAskedThisSession('u1', store);
    expect(wasAskedThisSession('u1', store)).toBe(true);
    expect(wasAskedThisSession('u2', store)).toBe(false);
  });

  it('asks again in a new session (a fresh store, after the in-memory marks are gone)', () => {
    markAskedThisSession('u1', makeStore());
    resetReminderAskSessionForTests();
    expect(wasAskedThisSession('u1', makeStore())).toBe(false);
  });

  it('keeps several accounts in one session and does not add one twice', () => {
    const store = makeStore();
    markAskedThisSession('u1', store);
    markAskedThisSession('u2', store);
    markAskedThisSession('u1', store);
    expect(JSON.parse(store.data[REMINDER_ASK_SESSION_KEY])).toEqual(['u1', 'u2']);
  });

  it('reads unreadable stored text as nothing asked', () => {
    expect(wasAskedThisSession('u1', makeStore({ [REMINDER_ASK_SESSION_KEY]: '{oops' }))).toBe(false);
  });

  it('still stops a second ask in this page load when there is no storage', () => {
    markAskedThisSession('u1', null);
    expect(wasAskedThisSession('u1', null)).toBe(true);
  });

  it('survives a store that refuses writes', () => {
    const store: SessionStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => markAskedThisSession('u1', store)).not.toThrow();
    expect(wasAskedThisSession('u1', store)).toBe(true);
  });

  it('forgets every account on a clear (sign-out, or back after a long time away)', () => {
    const store = makeStore();
    markAskedThisSession('u1', store);
    markAskedThisSession('u2', store);
    clearReminderAskSession(store);
    expect(wasAskedThisSession('u1', store)).toBe(false);
    expect(wasAskedThisSession('u2', store)).toBe(false);
  });
});
