/**
 * Recovers cleanly when an open tab or installed PWA tries to lazy-load a stale chunk hash
 * after a new Vercel deploy (e.g. `Failed to fetch dynamically imported module` in Chrome or
 * `Importing a module script failed.` in iOS Safari). Reloads once per cooldown window so a
 * fresh `index.html` and current chunk manifest are loaded, without risking a reload loop.
 */

export const CHUNK_RELOAD_KEY = 'english_tutor_chunk_reload_at';
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError|Loading chunk [\w-]+ failed/i;

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string') return msg;
  }
  return '';
}

/** True when `error` looks like a stale/missing dynamic import or preload chunk failure. */
export function isChunkLoadError(error: unknown): boolean {
  return CHUNK_ERROR_PATTERN.test(extractErrorMessage(error));
}

export interface ChunkRecoveryDeps {
  now?: () => number;
  isOnline?: () => boolean;
  storage?: Storage | null;
  reload?: () => void;
}

/**
 * If `error` is a chunk-load failure and we haven't already reloaded within the cooldown
 * (and we're online with working sessionStorage), triggers a single page reload and returns `true`.
 */
export function recoverFromChunkError(error: unknown, deps: ChunkRecoveryDeps = {}): boolean {
  if (!isChunkLoadError(error)) return false;

  const isOnline = deps.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine !== false);
  if (!isOnline()) return false;

  const storage = deps.storage !== undefined ? deps.storage : typeof window !== 'undefined' ? window.sessionStorage : null;
  if (!storage) return false;

  const now = (deps.now ?? Date.now)();
  try {
    const raw = storage.getItem(CHUNK_RELOAD_KEY);
    const lastAt = raw ? Number(raw) : NaN;
    if (Number.isFinite(lastAt) && now - lastAt < CHUNK_RELOAD_COOLDOWN_MS) return false;
    storage.setItem(CHUNK_RELOAD_KEY, String(now));
  } catch {
    // Blocked storage: never risk an infinite reload loop
    return false;
  }

  const reload = deps.reload ?? (() => window.location.reload());
  reload();
  return true;
}

/** Listens for Vite preload failures and unhandled dynamic-import rejections and reloads once. */
export function installChunkErrorRecovery(deps: ChunkRecoveryDeps = {}): () => void {
  if (typeof window === 'undefined') return () => {};

  const onPreloadError = (event: Event) => {
    const payload = (event as Event & { payload?: unknown }).payload;
    if (recoverFromChunkError(payload ?? new Error('Unable to preload CSS'), deps)) {
      event.preventDefault();
    }
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    if (recoverFromChunkError(event.reason, deps)) {
      event.preventDefault();
    }
  };

  window.addEventListener('vite:preloadError', onPreloadError);
  window.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    window.removeEventListener('vite:preloadError', onPreloadError);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
  };
}
