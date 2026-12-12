import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { submitParentCredentials, validateParentCredentials } from './parentUsernameAuth';
import { clearParentSignupPending, markParentSignupPending } from './parentSignupPending';

vi.mock('./parentSignupPending', () => ({ markParentSignupPending: vi.fn(), clearParentSignupPending: vi.fn() }));

vi.mock('./firebase', () => ({ auth: {} }));
vi.mock('firebase/auth', () => ({ createUserWithEmailAndPassword: vi.fn(), signInWithEmailAndPassword: vi.fn() }));

beforeEach(() => {
  vi.mocked(createUserWithEmailAndPassword).mockReset().mockResolvedValue({} as never);
  vi.mocked(signInWithEmailAndPassword).mockReset().mockResolvedValue({} as never);
});

describe('validateParentCredentials', () => {
  it('asks for a password of at least 8 characters, not a 4-digit PIN', () => {
    expect(validateParentCredentials('signup', 'dana.levi', '1234')).toMatch(/8 תווים/);
    expect(validateParentCredentials('signup', 'dana.levi', '12345678')).toBeNull();
  });

  it('asks for a username of at least 3 English letters or digits', () => {
    expect(validateParentCredentials('signup', 'דנה', 'long-pass-1')).toMatch(/לפחות 3/);
    expect(validateParentCredentials('signup', 'ab', 'long-pass-1')).toMatch(/לפחות 3/);
  });

  it('refuses characters an account name cannot hold on the sign-up', () => {
    expect(validateParentCredentials('signup', 'dana levi', 'long-pass-1')).toMatch(/אותיות באנגלית/);
  });
});

describe('submitParentCredentials', () => {
  it('opens the account under the username email, with the password as typed', async () => {
    expect(await submitParentCredentials('signup', 'Dana.Levi', 'long-pass-1')).toEqual({ ok: true });
    expect(createUserWithEmailAndPassword).toHaveBeenCalledWith({}, 'dana.levi@peachnote.tutor.local', 'long-pass-1');
  });

  it('tells other tabs about the sign-up before the account exists, and takes it back on failure', async () => {
    const order: string[] = [];
    vi.mocked(markParentSignupPending).mockImplementation(() => void order.push('note'));
    vi.mocked(createUserWithEmailAndPassword).mockImplementation(async () => {
      order.push('create');
      throw { code: 'auth/network-request-failed' };
    });
    await submitParentCredentials('signup', 'dana.levi', 'long-pass-1');
    expect(order).toEqual(['note', 'create']);
    expect(clearParentSignupPending).toHaveBeenCalled();
  });

  it('signs in an existing parent', async () => {
    await submitParentCredentials('signin', 'dana.levi', 'long-pass-1');
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith({}, 'dana.levi@peachnote.tutor.local', 'long-pass-1');
  });

  it('says a taken name in Hebrew', async () => {
    vi.mocked(createUserWithEmailAndPassword).mockRejectedValue({ code: 'auth/email-already-in-use' });
    expect(await submitParentCredentials('signup', 'noa12', 'long-pass-1')).toEqual({
      ok: false,
      errorHe: 'שם המשתמש הזה כבר תפוס. כדאי לבחור שם אחר.',
      isNameTaken: true,
    });
  });

  it('says wrong details without telling which one was wrong', async () => {
    vi.mocked(signInWithEmailAndPassword).mockRejectedValue({ code: 'auth/invalid-credential' });
    const result = await submitParentCredentials('signin', 'dana.levi', 'long-pass-1');
    expect(result).toMatchObject({ ok: false, errorHe: 'שם המשתמש או הסיסמה לא נכונים.' });
  });

  it('sends nothing when what was typed is not valid', async () => {
    expect(await submitParentCredentials('signup', 'dana.levi', 'short')).toMatchObject({ ok: false });
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });
});
