/**
 * The owner's users table (`GET /api/owner-stats?view=users`): one row per learner account, newest
 * sign-up first, with the username, name, gender, age, grade, the source tag and campaign it signed
 * up with, and when it was last used. The owner's test accounts are left out. Owner only.
 */
import type { AuthAccountDetails } from './googleAdmin.js';
import { usernameFromEmail } from '../../src/utils/username.js';

export const LEARNER_USER_FIELDS = ['name', 'gender', 'age', 'gradeId', 'isOnboarded'] as const;
export const SIGNUP_USER_FIELDS = ['src', 'campaign'] as const;

export interface OwnerUserRow {
  uid: string;
  /** The sign-in username; a Google account shows its email; null for a guest */
  username: string | null;
  isGuest: boolean;
  /** Signed up with Google, so `username` is the Google email (often a parent's), not a typed name */
  isGoogle: boolean;
  name: string;
  gender: 'girl' | 'boy' | null;
  age: number | null;
  gradeId: string | null;
  isOnboarded: boolean;
  /** The `?src=` tag it signed up with (`direct` when none), null when no sign-up record */
  src: string | null;
  campaign: string | null;
  createdMs: number | null;
  /** Last sign-in or token refresh (the app refreshes while open), ms */
  lastActiveMs: number | null;
}

interface FieldRow {
  id: string;
  fields: Record<string, unknown>;
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
const positiveNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

/** Rows for every learner that is not a test account, newest sign-up first (unknown dates last). */
export function buildOwnerUserRows(
  learners: readonly FieldRow[],
  signups: readonly FieldRow[],
  accounts: ReadonlyMap<string, AuthAccountDetails>,
  testUids: ReadonlySet<string>
): OwnerUserRow[] {
  const signupByUid = new Map(signups.map((row) => [row.id, row.fields]));
  return learners
    .filter((row) => !testUids.has(row.id))
    .map(({ id, fields }): OwnerUserRow => {
      const account = accounts.get(id);
      const signup = signupByUid.get(id);
      const email = account?.email ?? null;
      const gender = fields.gender === 'girl' || fields.gender === 'boy' ? fields.gender : null;
      return {
        uid: id,
        username: email ? (usernameFromEmail(email) ?? email) : null,
        isGuest: account?.isAnonymous ?? false,
        isGoogle: account?.isGoogle ?? false,
        name: text(fields.name) ?? '',
        gender,
        age: positiveNumber(fields.age),
        gradeId: text(fields.gradeId),
        isOnboarded: fields.isOnboarded === true,
        src: signup ? (text(signup.src) ?? 'direct') : null,
        campaign: signup ? text(signup.campaign) : null,
        createdMs: account?.createdMs ?? null,
        lastActiveMs: account?.lastActiveMs ?? null,
      };
    })
    .sort((a, b) => (b.createdMs ?? 0) - (a.createdMs ?? 0));
}
