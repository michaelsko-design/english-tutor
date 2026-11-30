import { describe, expect, it } from 'vitest';
import {
  NEW_PIN_INVALID_HE,
  PIN_TOO_SHORT_HE,
  credentialErrorHe,
  USERNAME_ENGLISH_ONLY_HE,
  USERNAME_REQUIRED_HE,
  validateCredentials,
} from './credentialValidation';

describe('validateCredentials', () => {
  it('accepts an English username with a four-digit PIN for a new account', () => {
    expect(validateCredentials('new', 'Noa12', '2468')).toBeNull();
  });

  it('signs in with a four-digit PIN or an older, longer one', () => {
    expect(validateCredentials('existing', '  noa.k_1 ', '2468')).toBeNull();
    expect(validateCredentials('existing', 'noa12', '246810')).toBeNull();
    expect(validateCredentials('existing', 'noa12', 'secret7')).toBeNull();
  });

  it('asks for a username when it is empty', () => {
    expect(validateCredentials('new', '   ', '2468')).toBe(USERNAME_REQUIRED_HE);
  });

  it('refuses a Hebrew username instead of silently changing it', () => {
    expect(validateCredentials('new', 'נועה', '2468')).toBe(USERNAME_ENGLISH_ONLY_HE);
    expect(validateCredentials('existing', 'noaנ', '2468')).toBe(USERNAME_ENGLISH_ONLY_HE);
  });

  it('refuses a username with a space', () => {
    expect(validateCredentials('new', 'noa cohen', '2468')).toBe(USERNAME_ENGLISH_ONLY_HE);
  });

  it('accepts an email only when signing in to an existing account', () => {
    expect(validateCredentials('existing', 'noa@example.com', '246810')).toBeNull();
    expect(validateCredentials('new', 'noa@example.com', '2468')).toBe(USERNAME_ENGLISH_ONLY_HE);
  });

  it('wants exactly four digits for a new PIN', () => {
    for (const pin of ['123', '12345', '12ab', '246810']) {
      expect(validateCredentials('new', 'noa12', pin)).toBe(NEW_PIN_INVALID_HE);
    }
  });

  it('refuses a PIN shorter than four characters when signing in', () => {
    expect(validateCredentials('existing', 'noa12', '  123  ')).toBe(PIN_TOO_SHORT_HE);
  });
});

describe('credentialErrorHe', () => {
  it.each([
    ['auth/wrong-password', /לא נכונים/],
    ['auth/user-not-found', /לא נכונים/],
    ['auth/weak-password', /4 ספרות/],
    ['auth/network-request-failed', /אינטרנט/],
    ['auth/too-many-requests', /יותר מדי ניסיונות/],
    ['auth/something-new', /משהו השתבש/],
  ])('explains %s', (code, expected) => {
    expect(credentialErrorHe(code)).toMatch(expected);
  });
});
