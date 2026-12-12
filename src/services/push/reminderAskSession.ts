/**
 * The daily-reminder ask comes up once per app session (owner decision 2026-12-12: at sign-up and at
 * every later login, until the reminder is on). A session is the life of the tab or the installed app:
 * the mark lives in `sessionStorage`, so closing the app and opening it again asks again, while moving
 * around inside the app never does. Phones keep a tab (and its sessionStorage) for days, so the marks
 * are also forgotten on sign-out and after `REMINDER_REASK_AWAY_MS` in the background
 * (hooks/useLoginReminderAsk.ts). Per account: another learner signing in on the device is asked too.
 */
export const REMINDER_ASK_SESSION_KEY = 'english_tutor_reminder_ask_session';

export interface SessionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Where storage is refused (some private modes), the mark lives in memory for this page load */
const memoryAskedUids = new Set<string>();

function getSessionStore(): SessionStore | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function readAskedUids(store: SessionStore | null): string[] {
  if (!store) return [];
  try {
    const parsed: unknown = JSON.parse(store.getItem(REMINDER_ASK_SESSION_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function wasAskedThisSession(uid: string, store: SessionStore | null = getSessionStore()): boolean {
  return memoryAskedUids.has(uid) || readAskedUids(store).includes(uid);
}

export function markAskedThisSession(uid: string, store: SessionStore | null = getSessionStore()): void {
  memoryAskedUids.add(uid);
  if (!store) return;
  const asked = readAskedUids(store);
  if (asked.includes(uid)) return;
  try {
    store.setItem(REMINDER_ASK_SESSION_KEY, JSON.stringify([...asked, uid]));
  } catch {
    // Not saved: the memory mark above still stops a second ask in this page load
  }
}

/** Forgets every mark (sign-out, or back after a long time away): the next app screen asks again */
export function clearReminderAskSession(store: SessionStore | null = getSessionStore()): void {
  memoryAskedUids.clear();
  if (!store) return;
  try {
    store.setItem(REMINDER_ASK_SESSION_KEY, '[]');
  } catch {
    // Not saved: the stored mark stays, and the next new session asks anyway
  }
}

/** Tests only: forget the in-memory marks */
export function resetReminderAskSessionForTests(): void {
  memoryAskedUids.clear();
}
