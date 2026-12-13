import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { deleteDoc, setDoc } from 'firebase/firestore';
import { writeParentInvite } from './parentService';
import {
  PARENT_MADE_SOURCE,
  buildParentMadeProfile,
  createChildForParent,
  validateNewChild,
  type NewChildDetails,
} from './parentChildService';

vi.mock('firebase/auth', () => ({ createUserWithEmailAndPassword: vi.fn() }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  setDoc: vi.fn(),
  deleteDoc: vi.fn(),
  getDoc: vi.fn(),
  updateDoc: vi.fn(),
}));
vi.mock('./firebase', () => ({ db: {}, openSecondaryFirebase: vi.fn() }));
vi.mock('./parentService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./parentService')>()),
  writeParentInvite: vi.fn(),
  claimParentCode: vi.fn(),
}));

const DETAILS: NewChildDetails = { name: ' נועה ', gender: 'girl', gradeId: 'grade-2', isShabbatObserver: true, username: 'noa42', pin: '4826' };
const NOW = new Date('2026-12-12T10:00:00Z');
const LINK = { parentUid: 'parent-1', childUid: 'child-1', childName: 'נועה', childAvatar: '🐱', inviteCode: 'ABCDEFGH', linkedAt: NOW.toISOString() };

function makeDeps(claimResult: unknown = { ok: true, value: LINK }) {
  const close = vi.fn().mockResolvedValue(undefined);
  const deleteUser = vi.fn().mockResolvedValue(undefined);
  vi.mocked(createUserWithEmailAndPassword).mockResolvedValue({ user: { uid: 'child-1', delete: deleteUser } } as never);
  const claim = vi.fn().mockResolvedValue(claimResult);
  return {
    close,
    deleteUser,
    claim,
    deps: {
      openSecondary: () => ({ auth: {} as never, db: {} as never, close }),
      claim,
      attribution: () => ({ src: 'wa-parents' as const, campaign: null }),
      now: () => NOW,
    },
  };
}

beforeEach(() => {
  vi.mocked(setDoc).mockReset().mockResolvedValue(undefined);
  vi.mocked(deleteDoc).mockReset().mockResolvedValue(undefined);
  vi.mocked(writeParentInvite).mockReset().mockResolvedValue('ABCDEFGH');
  vi.mocked(createUserWithEmailAndPassword).mockReset();
});

describe('validateNewChild', () => {
  it('accepts complete details', () => {
    expect(validateNewChild(DETAILS)).toBeNull();
  });

  it.each([
    [{ name: '  ' }, 'מה השם'],
    [{ username: 'no' }, 'לפחות 3'],
    [{ username: 'Noa 42' }, 'אותיות באנגלית'],
    [{ pin: '123' }, '4 ספרות'],
    [{ pin: '12a4' }, '4 ספרות'],
  ])('refuses %o', (change, message) => {
    expect(validateNewChild({ ...DETAILS, ...change })).toContain(message);
  });
});

describe('buildParentMadeProfile', () => {
  it('is onboarded with the parent details, the agreement and the starting grade', () => {
    const profile = buildParentMadeProfile(DETAILS, NOW);
    expect(profile).toMatchObject({ isOnboarded: true, name: 'נועה', gender: 'girl', schoolGradeId: 'grade-2', gradeId: 'grade-1', isShabbatObserver: true });
    expect(profile.termsConsent?.acceptedAt).toBe(NOW.toISOString());
    expect(JSON.stringify(profile)).not.toContain('undefined');
  });
});

describe('createChildForParent', () => {
  it('opens the account as the child, saves profile, sign-up and code, and links it to the parent', async () => {
    const { deps, claim, close } = makeDeps();
    const result = await createChildForParent('parent-1', DETAILS, deps);

    expect(result).toEqual({ ok: true, value: { link: LINK, username: 'noa42' } });
    expect(createUserWithEmailAndPassword).toHaveBeenCalledWith({}, 'noa42@peachnote.tutor.local', '4826#ev');
    expect(setDoc).toHaveBeenCalledWith('learners/child-1', expect.objectContaining({ name: 'נועה', isOnboarded: true }));
    expect(setDoc).toHaveBeenCalledWith('signups/child-1', { uid: 'child-1', day: '2026-12-12', src: PARENT_MADE_SOURCE, campaign: 'wa-parents' });
    expect(writeParentInvite).toHaveBeenCalledWith({}, expect.objectContaining({ childUid: 'child-1', childName: 'נועה' }));
    expect(claim).toHaveBeenCalledWith('parent-1', 'ABCDEFGH', NOW);
    expect(close).toHaveBeenCalled();
  });

  it('says a taken username in Hebrew and makes nothing', async () => {
    const { deps, close } = makeDeps();
    vi.mocked(createUserWithEmailAndPassword).mockRejectedValue({ code: 'auth/email-already-in-use' });
    const result = await createChildForParent('parent-1', DETAILS, deps);

    expect(result).toEqual({ ok: false, errorHe: expect.stringContaining('כבר תפוס') });
    expect(setDoc).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('removes a half-made account when a save fails, so the same name can be tried again', async () => {
    const { deps, deleteUser } = makeDeps();
    vi.mocked(writeParentInvite).mockRejectedValue({ code: 'permission-denied' });
    const result = await createChildForParent('parent-1', DETAILS, deps);

    expect(result.ok).toBe(false);
    expect(deleteDoc).toHaveBeenCalledWith('learners/child-1');
    expect(deleteUser).toHaveBeenCalled();
  });

  it('keeps the account and gives the code when only the link fails', async () => {
    const { deps, deleteUser } = makeDeps({ ok: false, errorHe: 'x' });
    const result = await createChildForParent('parent-1', DETAILS, deps);

    expect(result).toEqual({ ok: false, errorHe: expect.stringContaining('ABCDEFGH') });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('still opens the account when the sign-up record is refused', async () => {
    const { deps } = makeDeps();
    vi.mocked(setDoc).mockImplementation(async (ref) => {
      if (String(ref).startsWith('signups/')) throw { code: 'permission-denied' };
    });
    const result = await createChildForParent('parent-1', DETAILS, deps);
    expect(result.ok).toBe(true);
  });
});
