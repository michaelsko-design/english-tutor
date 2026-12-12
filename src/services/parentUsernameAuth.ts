import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { clearParentSignupPending, markParentSignupPending } from './parentSignupPending';
import { auth } from './firebase';
import { normalizeIdentifierToEmail, toUsernameSlug } from '../utils/username';

/**
 * The parent area's fallback for parents without Google (owner decision 2026-12-12): a username and a
 * password of at least 8 characters, not the child's 4-digit PIN, because this account sees a child's
 * data and pays for it. Same email scheme as the learners (`<slug>@peachnote.tutor.local`), so a name
 * a learner already has is taken here too (Auth refuses it). No password reset by email: there is no
 * email; the form says so.
 */
export const PARENT_PASSWORD_MIN_LENGTH = 8;
export const PARENT_USERNAME_MIN_LENGTH = 3;
export const PARENT_USERNAME_MAX_LENGTH = 30;

export type ParentUsernameMode = 'signup' | 'signin';
export type ParentAuthResult = { ok: true } | { ok: false; errorHe: string; isNameTaken?: boolean };

/** The first problem with what was typed, in Hebrew, or null when it can be sent */
export function validateParentCredentials(mode: ParentUsernameMode, username: string, password: string): string | null {
  const slug = toUsernameSlug(username);
  if (slug.length < PARENT_USERNAME_MIN_LENGTH) return 'שם המשתמש צריך לפחות 3 אותיות באנגלית או ספרות.';
  if (slug.length > PARENT_USERNAME_MAX_LENGTH) return 'שם המשתמש ארוך מדי (עד 30 תווים).';
  if (mode === 'signup' && slug !== username.trim().toLowerCase()) {
    return 'בשם המשתמש אפשר אותיות באנגלית, ספרות, נקודה, מקף וקו תחתון.';
  }
  if (password.length < PARENT_PASSWORD_MIN_LENGTH) return 'הסיסמה צריכה לפחות 8 תווים.';
  return null;
}

function describeParentAuthError(code: string, mode: ParentUsernameMode): string {
  if (code === 'auth/email-already-in-use') return 'שם המשתמש הזה כבר תפוס. כדאי לבחור שם אחר.';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'שם המשתמש או הסיסמה לא נכונים.';
  }
  if (code === 'auth/too-many-requests') return 'היו יותר מדי ניסיונות. כדאי לחכות כמה דקות ולנסות שוב.';
  if (code === 'auth/weak-password') return 'הסיסמה צריכה לפחות 8 תווים.';
  if (code === 'auth/network-request-failed') return 'אין חיבור לאינטרנט. כדאי לנסות שוב בעוד רגע.';
  return mode === 'signup' ? 'לא הצלחנו לפתוח את החשבון. כדאי לנסות שוב.' : 'לא הצלחנו להיכנס. כדאי לנסות שוב.';
}

/** Opens or signs in to a parent username account; the portal then marks it as a parent's */
export async function submitParentCredentials(
  mode: ParentUsernameMode,
  username: string,
  password: string
): Promise<ParentAuthResult> {
  const invalidHe = validateParentCredentials(mode, username, password);
  if (invalidHe) return { ok: false, errorHe: invalidHe };
  if (!auth) return { ok: false, errorHe: describeParentAuthError('', mode) };
  const email = normalizeIdentifierToEmail(username);
  try {
    if (mode === 'signup') {
      // Before the account exists, so a learner tab on this phone never takes it for a learner's
      markParentSignupPending(username);
      await createUserWithEmailAndPassword(auth, email, password);
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    return { ok: true };
  } catch (error) {
    if (mode === 'signup') clearParentSignupPending();
    const code = (error as { code?: string })?.code ?? '';
    return { ok: false, errorHe: describeParentAuthError(code, mode), isNameTaken: code === 'auth/email-already-in-use' };
  }
}
