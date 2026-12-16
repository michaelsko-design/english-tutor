// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_KEY,
  installChunkErrorRecovery,
  isChunkLoadError,
  recoverFromChunkError,
} from './chunkRecovery';

describe('chunkRecovery', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  describe('isChunkLoadError', () => {
    it.each([
      ['Chrome dynamic import', new TypeError('Failed to fetch dynamically imported module: https://example.com/assets/Shop-123.js')],
      ['iOS Safari module script', new TypeError('Importing a module script failed.')],
      ['Firefox dynamic import', new Error('error loading dynamically imported module: https://example.com/assets/Room-abc.js')],
      ['Vite CSS preload', new Error('Unable to preload CSS for /assets/main-xyz.css')],
      ['Webpack/ChunkLoadError', Object.assign(new Error('Loading chunk 42 failed.'), { name: 'ChunkLoadError' })],
      ['Plain string', 'Importing a module script failed.'],
    ])('detects %s errors', (_label, err) => {
      expect(isChunkLoadError(err)).toBe(true);
    });

    it.each([
      ['Generic error', new Error('boom')],
      ['Network error', new Error('Failed to fetch')],
      ['Null', null],
      ['Undefined', undefined],
    ])('ignores %s', (_label, err) => {
      expect(isChunkLoadError(err)).toBe(false);
    });
  });

  describe('recoverFromChunkError', () => {
    it('reloads once and suppresses a repeat within the cooldown window', () => {
      const reload = vi.fn();
      let nowMs = 1_000_000;
      const err = new TypeError('Failed to fetch dynamically imported module: /assets/Foo.js');

      expect(recoverFromChunkError(err, { now: () => nowMs, reload })).toBe(true);
      expect(reload).toHaveBeenCalledTimes(1);
      expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe(String(nowMs));

      nowMs += 5_000;
      expect(recoverFromChunkError(err, { now: () => nowMs, reload })).toBe(false);
      expect(reload).toHaveBeenCalledTimes(1);

      nowMs += CHUNK_RELOAD_COOLDOWN_MS;
      expect(recoverFromChunkError(err, { now: () => nowMs, reload })).toBe(true);
      expect(reload).toHaveBeenCalledTimes(2);
    });

    it('does not reload when offline', () => {
      const reload = vi.fn();
      const err = new TypeError('Importing a module script failed.');
      expect(recoverFromChunkError(err, { isOnline: () => false, reload })).toBe(false);
      expect(reload).not.toHaveBeenCalled();
    });

    it('does not reload when sessionStorage throws', () => {
      const reload = vi.fn();
      const brokenStorage = {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
      } as unknown as Storage;
      const err = new TypeError('Importing a module script failed.');
      expect(recoverFromChunkError(err, { storage: brokenStorage, reload })).toBe(false);
      expect(reload).not.toHaveBeenCalled();
    });
  });

  describe('installChunkErrorRecovery', () => {
    it('prevents default and reloads on vite:preloadError and unhandledrejection chunk errors', () => {
      const reload = vi.fn();
      let nowMs = 100_000;
      const cleanup = installChunkErrorRecovery({ now: () => nowMs, reload });

      const preloadEvent = new Event('vite:preloadError', { cancelable: true }) as Event & { payload?: unknown };
      preloadEvent.payload = new Error('Unable to preload CSS for /assets/foo.css');
      window.dispatchEvent(preloadEvent);
      expect(preloadEvent.defaultPrevented).toBe(true);
      expect(reload).toHaveBeenCalledTimes(1);

      nowMs += CHUNK_RELOAD_COOLDOWN_MS + 1;
      const rejectionEvent = new Event('unhandledrejection', { cancelable: true }) as PromiseRejectionEvent;
      Object.defineProperty(rejectionEvent, 'reason', { value: new TypeError('Importing a module script failed.') });
      window.dispatchEvent(rejectionEvent);
      expect(rejectionEvent.defaultPrevented).toBe(true);
      expect(reload).toHaveBeenCalledTimes(2);

      // Non-chunk rejection is ignored
      const otherRejection = new Event('unhandledrejection', { cancelable: true }) as PromiseRejectionEvent;
      Object.defineProperty(otherRejection, 'reason', { value: new Error('unrelated') });
      window.dispatchEvent(otherRejection);
      expect(otherRejection.defaultPrevented).toBe(false);
      expect(reload).toHaveBeenCalledTimes(2);

      cleanup();
    });
  });
});
