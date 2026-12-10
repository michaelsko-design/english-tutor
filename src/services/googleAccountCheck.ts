import type { User } from 'firebase/auth';
import { readAccountRole, writeAccountRole } from './accountRole';
import { hasLearnerProfile, isParentAccount } from './parentService';

/**
 * What the learner app does with an account that just signed in:
 * - `load`: load (or create) the learner profile as usual;
 * - `ask`: a Google account with no learner profile yet — first ask whose account it is, because a
 *   parent's Gmail that becomes a learner can no longer open the parent area;
 * - `parent`: a parent account, which the parent area opens (AppRoot); no learner profile for it.
 */
export type GoogleAccountCheck = 'load' | 'ask' | 'parent';

type AccountShape = Pick<User, 'isAnonymous'> & { providerData?: ReadonlyArray<{ providerId: string }> };

/** Signs in with Google alone (a username account with Google added as a backup is not one). */
export function isGoogleOnlyAccount(user: AccountShape): boolean {
  const providers = user.providerData ?? [];
  if (user.isAnonymous) return false;
  return providers.some((p) => p.providerId === 'google.com') && !providers.some((p) => p.providerId === 'password');
}

export async function checkGoogleAccount(user: AccountShape & Pick<User, 'uid'>): Promise<GoogleAccountCheck> {
  if (!isGoogleOnlyAccount(user)) return 'load';
  const known = readAccountRole(user.uid);
  if (known === 'learner') return 'load';
  if (known === 'parent') return 'parent';
  try {
    if (await isParentAccount(user.uid)) {
      writeAccountRole(user.uid, 'parent');
      return 'parent';
    }
    if (await hasLearnerProfile(user.uid)) {
      writeAccountRole(user.uid, 'learner');
      return 'load';
    }
  } catch (error) {
    // Offline or refused: the normal load runs, and shows its own retry screen if it fails too
    console.warn('Checking the Google account failed:', (error as { code?: string })?.code ?? error);
    return 'load';
  }
  return 'ask';
}
