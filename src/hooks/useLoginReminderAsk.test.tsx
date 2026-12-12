import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetReminderAskSessionForTests } from '../services/push/reminderAskSession';
import { REMINDER_REASK_AWAY_MS, useLoginReminderAsk } from './useLoginReminderAsk';

beforeEach(() => {
  sessionStorage.clear();
  resetReminderAskSessionForTests();
});

describe('useLoginReminderAsk', () => {
  it('is due for a signed-in, ready learner not yet asked this session', () => {
    const { result } = renderHook(() => useLoginReminderAsk({ uid: 'u1', isReady: true }));
    expect(result.current.isDue).toBe(true);
  });

  it('waits until the learner is onboarded and loaded', () => {
    const { result } = renderHook(() => useLoginReminderAsk({ uid: 'u1', isReady: false }));
    expect(result.current.isDue).toBe(false);
  });

  it('is never due without a real account', () => {
    const { result } = renderHook(() => useLoginReminderAsk({ uid: null, isReady: true }));
    expect(result.current.isDue).toBe(false);
  });

  it('goes away once finished and stays away for the session', () => {
    const { result, rerender } = renderHook(() => useLoginReminderAsk({ uid: 'u1', isReady: true }));
    act(() => result.current.finish());
    expect(result.current.isDue).toBe(false);
    rerender();
    expect(result.current.isDue).toBe(false);
  });

  it('asks another account signing in on the same device', () => {
    const first = renderHook(() => useLoginReminderAsk({ uid: 'u1', isReady: true }));
    act(() => first.result.current.finish());
    const second = renderHook(() => useLoginReminderAsk({ uid: 'u2', isReady: true }));
    expect(second.result.current.isDue).toBe(true);
  });
});

describe('useLoginReminderAsk after time in the background', () => {
  let clock = 0;
  const now = () => clock;
  const setVisibility = (state: 'hidden' | 'visible') => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
  };

  beforeEach(() => {
    clock = 1_000_000;
  });

  it('asks again when the app comes back after 30 minutes away', () => {
    const { result } = renderHook(() => useLoginReminderAsk({ uid: 'u1', isReady: true, now }));
    act(() => result.current.finish());
    setVisibility('hidden');
    clock += REMINDER_REASK_AWAY_MS;
    setVisibility('visible');
    expect(result.current.isDue).toBe(true);
  });

  it('does not ask again after a short switch away', () => {
    const { result } = renderHook(() => useLoginReminderAsk({ uid: 'u1', isReady: true, now }));
    act(() => result.current.finish());
    setVisibility('hidden');
    clock += REMINDER_REASK_AWAY_MS - 1;
    setVisibility('visible');
    expect(result.current.isDue).toBe(false);
  });
});
