import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProfile } from '../test/fixtures';
import { isPointerHintSeen } from '../data/pointerHints';
import { POINTER_HINT_SEEN_AFTER_MS, usePointerHint } from './usePointerHint';

vi.mock('../services/tts', () => ({ speakHebrew: vi.fn(() => Promise.resolve()) }));

const base = makeProfile({});
const newLearner = makeProfile({ stats: { ...base.stats, missionsCompleted: 1, diamonds: 500 } });

interface Props {
  isHomeInFront: boolean;
  visitKey: number;
  uid: string | null;
}

const renderPointer = (initial: Props) =>
  renderHook((props: Props) => usePointerHint({ profile: newLearner, ...props }), { initialProps: initial });

describe('usePointerHint', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('shows the first pointer while home is in front, and counts it as seen once it stayed on screen', () => {
    const { result } = renderPointer({ isHomeInFront: true, visitKey: 0, uid: 'kid-1' });
    expect(result.current.hintId).toBe('play');
    expect(isPointerHintSeen('kid-1', 'play')).toBe(false);
    act(() => vi.advanceTimersByTime(POINTER_HINT_SEEN_AFTER_MS));
    expect(isPointerHintSeen('kid-1', 'play')).toBe(true);
    // Still the same pointer for the rest of this visit
    expect(result.current.hintId).toBe('play');
  });

  it('shows nothing while something covers home, and does not use the pointer up', () => {
    const { result, rerender } = renderPointer({ isHomeInFront: false, visitKey: 0, uid: 'kid-1' });
    expect(result.current.hintId).toBeNull();
    act(() => vi.advanceTimersByTime(POINTER_HINT_SEEN_AFTER_MS * 3));
    expect(isPointerHintSeen('kid-1', 'play')).toBe(false);
    rerender({ isHomeInFront: true, visitKey: 0, uid: 'kid-1' });
    expect(result.current.hintId).toBe('play');
  });

  it('a pointer hidden before it was seen comes back', () => {
    const { result, rerender } = renderPointer({ isHomeInFront: true, visitKey: 0, uid: 'kid-1' });
    act(() => vi.advanceTimersByTime(POINTER_HINT_SEEN_AFTER_MS / 2));
    rerender({ isHomeInFront: false, visitKey: 0, uid: 'kid-1' });
    act(() => vi.advanceTimersByTime(POINTER_HINT_SEEN_AFTER_MS));
    expect(isPointerHintSeen('kid-1', 'play')).toBe(false);
    rerender({ isHomeInFront: true, visitKey: 1, uid: 'kid-1' });
    expect(result.current.hintId).toBe('play');
  });

  it('leaving home after the pointer was seen ends it, and the next visit offers the next one', () => {
    const { result, rerender } = renderPointer({ isHomeInFront: true, visitKey: 0, uid: 'kid-1' });
    act(() => vi.advanceTimersByTime(POINTER_HINT_SEEN_AFTER_MS));
    rerender({ isHomeInFront: false, visitKey: 0, uid: 'kid-1' });
    rerender({ isHomeInFront: true, visitKey: 0, uid: 'kid-1' });
    expect(result.current.hintId).toBeNull();
    rerender({ isHomeInFront: true, visitKey: 1, uid: 'kid-1' });
    expect(result.current.hintId).toBe('shop');
  });

  it('closing the pointer marks it seen and shows no other one this visit', () => {
    const { result, rerender } = renderPointer({ isHomeInFront: true, visitKey: 0, uid: 'kid-1' });
    act(() => result.current.close());
    expect(result.current.hintId).toBeNull();
    expect(isPointerHintSeen('kid-1', 'play')).toBe(true);
    rerender({ isHomeInFront: true, visitKey: 0, uid: 'kid-1' });
    expect(result.current.hintId).toBeNull();
  });

  it('shows nothing without a signed-in learner', () => {
    const { result } = renderPointer({ isHomeInFront: true, visitKey: 0, uid: null });
    expect(result.current.hintId).toBeNull();
  });
});
