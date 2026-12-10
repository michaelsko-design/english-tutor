// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readAccountRole, writeAccountRole } from './accountRole';
import { checkGoogleAccount, isGoogleOnlyAccount } from './googleAccountCheck';

const parent = vi.hoisted(() => ({ hasLearnerProfile: vi.fn(), isParentAccount: vi.fn() }));
vi.mock('./parentService', () => parent);

const provider = (providerId: string) => ({ providerId });
const GOOGLE = { uid: 'g1', isAnonymous: false, providerData: [provider('google.com')] };
const PASSWORD = { uid: 'p1', isAnonymous: false, providerData: [provider('password')] };
const PASSWORD_WITH_GOOGLE = { uid: 'p2', isAnonymous: false, providerData: [provider('password'), provider('google.com')] };
const GUEST = { uid: 'a1', isAnonymous: true, providerData: [] };

beforeEach(() => {
  localStorage.clear();
  parent.hasLearnerProfile.mockReset().mockResolvedValue(false);
  parent.isParentAccount.mockReset().mockResolvedValue(false);
});

describe('isGoogleOnlyAccount', () => {
  it('is true only for an account that signs in with Google alone', () => {
    expect(isGoogleOnlyAccount(GOOGLE)).toBe(true);
    expect(isGoogleOnlyAccount(PASSWORD)).toBe(false);
    // A username account with Google added as a backup is still the learner's username account
    expect(isGoogleOnlyAccount(PASSWORD_WITH_GOOGLE)).toBe(false);
    expect(isGoogleOnlyAccount(GUEST)).toBe(false);
    expect(isGoogleOnlyAccount({ isAnonymous: false, providerData: undefined })).toBe(false);
  });
});

describe('checkGoogleAccount', () => {
  it('loads at once for a username account or a guest, without asking Firestore', async () => {
    await expect(checkGoogleAccount(PASSWORD)).resolves.toBe('load');
    await expect(checkGoogleAccount(GUEST)).resolves.toBe('load');
    expect(parent.hasLearnerProfile).not.toHaveBeenCalled();
  });

  it('asks whose account it is when a Google account has no learner profile yet', async () => {
    await expect(checkGoogleAccount(GOOGLE)).resolves.toBe('ask');
    expect(readAccountRole('g1')).toBeNull();
  });

  it('loads a returning Google learner and remembers the role on the device', async () => {
    parent.hasLearnerProfile.mockResolvedValue(true);

    await expect(checkGoogleAccount(GOOGLE)).resolves.toBe('load');
    expect(readAccountRole('g1')).toBe('learner');
  });

  it('leaves a parent account to the parent area', async () => {
    parent.isParentAccount.mockResolvedValue(true);

    await expect(checkGoogleAccount(GOOGLE)).resolves.toBe('parent');
    expect(readAccountRole('g1')).toBe('parent');
    expect(parent.hasLearnerProfile).not.toHaveBeenCalled();
  });

  it('trusts the role this device already knows', async () => {
    writeAccountRole('g1', 'learner');
    await expect(checkGoogleAccount(GOOGLE)).resolves.toBe('load');

    writeAccountRole('g1', 'parent');
    await expect(checkGoogleAccount(GOOGLE)).resolves.toBe('parent');
    expect(parent.isParentAccount).not.toHaveBeenCalled();
  });

  it('falls back to the normal load when the check itself fails (the load has its own retry screen)', async () => {
    parent.isParentAccount.mockRejectedValue({ code: 'unavailable' });

    await expect(checkGoogleAccount(GOOGLE)).resolves.toBe('load');
    expect(readAccountRole('g1')).toBeNull();
  });
});
