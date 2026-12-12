import type { ParentConsent } from '../../services/parentService';
import { PRIVACY_VERSION, TERMS_VERSION } from '../../config/appInfo';

/**
 * The agreement a parent ticked on the sign-up, kept until it is saved with the parent marker. It is
 * in sessionStorage so it survives Google's redirect sign-in (a blocked popup, an in-app browser).
 */
export const PENDING_PARENT_CONSENT_KEY = 'english_tutor_parent_consent_pending';
/** Older than this, a ticked agreement is not used for an account that signs in now */
export const PENDING_CONSENT_MAX_AGE_MS = 30 * 60 * 1000;

export function buildParentConsent(now: Date = new Date()): ParentConsent {
  return { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION, acceptedAt: now.toISOString() };
}

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function savePendingConsent(consent: ParentConsent | null): void {
  const store = sessionStore();
  if (!store) return;
  try {
    if (consent) store.setItem(PENDING_PARENT_CONSENT_KEY, JSON.stringify(consent));
    else store.removeItem(PENDING_PARENT_CONSENT_KEY);
  } catch {
    // Storage full or blocked: the agreement is asked again on the "finish" screen
  }
}

export function readPendingConsent(nowMs: number = Date.now()): ParentConsent | null {
  const raw = sessionStore()?.getItem(PENDING_PARENT_CONSENT_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ParentConsent>;
    const acceptedMs = Date.parse(parsed.acceptedAt ?? '');
    const isFresh = Number.isFinite(acceptedMs) && nowMs - acceptedMs <= PENDING_CONSENT_MAX_AGE_MS && acceptedMs <= nowMs;
    if (!isFresh || typeof parsed.termsVersion !== 'string' || typeof parsed.privacyVersion !== 'string') return null;
    return { termsVersion: parsed.termsVersion, privacyVersion: parsed.privacyVersion, acceptedAt: parsed.acceptedAt as string };
  } catch {
    return null;
  }
}
