import { normalizeIdentifierToEmail } from '../utils/username';

/**
 * A parent username sign-up in progress, in localStorage so every tab of the app sees it at once
 * (2026-12-12, found on staging): the new account reaches the other tabs before its parent marker is
 * saved, and a learner-app tab open on the same phone must not make it a learner profile meanwhile.
 */
export const PARENT_SIGNUP_PENDING_KEY = 'english_tutor_parent_signup_pending';
/** A note older than this is ignored (the sign-up finished, failed or was left) */
export const PARENT_SIGNUP_PENDING_MS = 10 * 60 * 1000;

interface PendingNote {
  email: string;
  atMs: number;
}

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Written just before the parent account is created */
export function markParentSignupPending(username: string, nowMs: number = Date.now()): void {
  const note: PendingNote = { email: normalizeIdentifierToEmail(username), atMs: nowMs };
  try {
    store()?.setItem(PARENT_SIGNUP_PENDING_KEY, JSON.stringify(note));
  } catch {
    // Storage blocked: the parent area's "finish" screen still recovers the account
  }
}

export function clearParentSignupPending(): void {
  try {
    store()?.removeItem(PARENT_SIGNUP_PENDING_KEY);
  } catch {
    // nothing to clear
  }
}

/** Whether this account is a parent sign-up still being finished, in this tab or another */
export function isParentSignupPending(email: string | null | undefined, nowMs: number = Date.now()): boolean {
  if (!email) return false;
  const raw = store()?.getItem(PARENT_SIGNUP_PENDING_KEY);
  if (!raw) return false;
  try {
    const note = JSON.parse(raw) as Partial<PendingNote>;
    const age = nowMs - (note.atMs ?? Number.NaN);
    return note.email === email.toLowerCase() && age >= 0 && age <= PARENT_SIGNUP_PENDING_MS;
  } catch {
    return false;
  }
}
