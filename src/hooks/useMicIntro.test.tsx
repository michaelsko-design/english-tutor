import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIC_INTRO_SEEN_KEY, useMicIntro } from './useMicIntro';

type Listener = (() => void) | null;

function mockPermission(state: PermissionState | 'throws') {
  const status = { state, onchange: null as Listener };
  const query = vi.fn(() => (state === 'throws' ? Promise.reject(new TypeError('microphone')) : Promise.resolve(status)));
  Object.defineProperty(navigator, 'permissions', { value: { query }, configurable: true });
  return status;
}

describe('useMicIntro', () => {
  beforeEach(() => {
    localStorage.clear();
    (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = vi.fn();
  });
  afterEach(() => {
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  });

  it('shows the intro while the browser is still going to ask, until the learner taps it', async () => {
    mockPermission('prompt');
    const { result } = renderHook(() => useMicIntro());
    await waitFor(() => expect(result.current.showsIntro).toBe(true));
    act(() => result.current.dismiss());
    expect(result.current.showsIntro).toBe(false);
    expect(localStorage.getItem(MIC_INTRO_SEEN_KEY)).toBe('1');
  });

  it('no intro once the mic is allowed', async () => {
    mockPermission('granted');
    const { result } = renderHook(() => useMicIntro());
    await waitFor(() => expect(result.current.isChecked).toBe(true));
    expect(result.current.showsIntro).toBe(false);
    expect(result.current.isDenied).toBe(false);
  });

  it('knows a refused mic before any tap, and follows a change in the site settings', async () => {
    const status = mockPermission('denied');
    const { result } = renderHook(() => useMicIntro());
    await waitFor(() => expect(result.current.isDenied).toBe(true));
    act(() => {
      status.state = 'granted';
      status.onchange?.();
    });
    expect(result.current.isDenied).toBe(false);
  });

  it('where the browser cannot tell, shows the intro once per device', async () => {
    mockPermission('throws');
    const first = renderHook(() => useMicIntro());
    await waitFor(() => expect(first.result.current.showsIntro).toBe(true));
    act(() => first.result.current.dismiss());
    first.unmount();

    const second = renderHook(() => useMicIntro());
    await waitFor(() => expect(second.result.current.isChecked).toBe(true));
    expect(second.result.current.showsIntro).toBe(false);
  });

  it('no intro where the browser cannot hear speech at all', async () => {
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    mockPermission('prompt');
    const { result } = renderHook(() => useMicIntro());
    await waitFor(() => expect(result.current.isChecked).toBe(true));
    expect(result.current.showsIntro).toBe(false);
  });
});
