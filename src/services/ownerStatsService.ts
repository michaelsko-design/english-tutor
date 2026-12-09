import { auth, getAppCheckToken } from './firebase';
import { APP_CHECK_HEADER, TTS_TOKEN_HEADER } from './tts/ttsText';
import type { OwnerCohort, OwnerStats } from '../../api/_lib/ownerStats';
import type { OwnerUserRow } from '../../api/_lib/ownerUsers';

export type { OwnerCohort, OwnerStats, OwnerUserRow };

const OWNER_STATS_URL = '/api/owner-stats';

export type OwnerStatsResult = { ok: true; stats: OwnerStats } | { ok: false; message: string };

const ERROR_BY_STATUS: Record<number, string> = {
  401: 'Sign in with your Google account.',
  403: 'This account is not the owner.',
  503: 'The dashboard is not configured on the server (OWNER_UID, service account).',
};

export const OWNER_ERROR_BY_STATUS = ERROR_BY_STATUS;

/** The sign-in headers the owner-only functions check, or null when nobody is signed in. */
export async function ownerAuthHeaders(): Promise<Record<string, string> | null> {
  const user = auth?.currentUser;
  if (!user) return null;
  const [idToken, appCheckToken] = await Promise.all([user.getIdToken(), getAppCheckToken()]);
  return { [TTS_TOKEN_HEADER]: idToken, ...(appCheckToken ? { [APP_CHECK_HEADER]: appCheckToken } : {}) };
}

/** The owner's numbers; the server only answers the owner's Google account. `launch`: only accounts from the launch day on. */
export async function fetchOwnerStats(cohort: OwnerCohort = 'all'): Promise<OwnerStatsResult> {
  try {
    const headers = await ownerAuthHeaders();
    if (!headers) return { ok: false, message: ERROR_BY_STATUS[401] };
    const url = cohort === 'launch' ? `${OWNER_STATS_URL}?cohort=launch` : OWNER_STATS_URL;
    const response = await fetch(url, { headers });
    if (!response.ok) return { ok: false, message: ERROR_BY_STATUS[response.status] ?? 'Could not load the stats.' };
    return { ok: true, stats: (await response.json()) as OwnerStats };
  } catch {
    // fetch only throws when there is no connection
    return { ok: false, message: 'No connection.' };
  }
}

export type OwnerUsersResult = { ok: true; users: OwnerUserRow[] } | { ok: false; message: string };

/** The owner's users table: one row per learner account (test accounts left out), newest sign-up first. */
export async function fetchOwnerUsers(): Promise<OwnerUsersResult> {
  try {
    const headers = await ownerAuthHeaders();
    if (!headers) return { ok: false, message: ERROR_BY_STATUS[401] };
    const response = await fetch(`${OWNER_STATS_URL}?view=users`, { headers });
    if (!response.ok) return { ok: false, message: ERROR_BY_STATUS[response.status] ?? 'Could not load the users.' };
    const body = (await response.json()) as { users?: OwnerUserRow[] };
    return { ok: true, users: Array.isArray(body.users) ? body.users : [] };
  } catch {
    // fetch only throws when there is no connection
    return { ok: false, message: 'No connection.' };
  }
}
