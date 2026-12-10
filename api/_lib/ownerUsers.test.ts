import { describe, expect, it } from 'vitest';
import { buildOwnerUserRows } from './ownerUsers';
import type { AuthAccountDetails } from './googleAdmin';

const account = (overrides: Partial<AuthAccountDetails>): AuthAccountDetails => ({
  email: null,
  isAnonymous: false,
  isGoogle: false,
  createdMs: null,
  lastActiveMs: null,
  ...overrides,
});

describe('buildOwnerUserRows', () => {
  it('joins profile, sign-up tag and Auth details, newest sign-up first', () => {
    const learners = [
      { id: 'old', fields: { name: 'Noa', gender: 'girl', age: 9, gradeId: 'grade-3', isOnboarded: true } },
      { id: 'new', fields: { name: 'Itai', gender: 'boy', age: 12, gradeId: 'grade-6', isOnboarded: true } },
    ];
    const signups = [{ id: 'new', fields: { src: 'wa_family', campaign: 'hanukkah' } }];
    const accounts = new Map([
      ['old', account({ email: 'noa@peachnote.tutor.local', createdMs: 100, lastActiveMs: 500 })],
      ['new', account({ email: 'itai@peachnote.tutor.local', createdMs: 200 })],
    ]);

    const rows = buildOwnerUserRows(learners, signups, accounts, new Set());

    expect(rows.map((row) => row.uid)).toEqual(['new', 'old']);
    expect(rows[0]).toMatchObject({ username: 'itai', name: 'Itai', gender: 'boy', age: 12, src: 'wa_family', campaign: 'hanukkah' });
    expect(rows[1]).toMatchObject({ username: 'noa', isGoogle: false, src: null, campaign: null, lastActiveMs: 500 });
  });

  it('shows a Google email as the username, marks guests and leaves test accounts out', () => {
    const learners = [
      { id: 'g', fields: { name: 'Dan' } },
      { id: 'guest', fields: { isOnboarded: false } },
      { id: 'test', fields: { name: 'Tester' } },
    ];
    const accounts = new Map([
      ['g', account({ email: 'dan@gmail.com', isGoogle: true })],
      ['guest', account({ isAnonymous: true })],
    ]);

    const rows = buildOwnerUserRows(learners, [{ id: 'g', fields: {} }], accounts, new Set(['test']));

    expect(rows.map((row) => row.uid).sort()).toEqual(['g', 'guest']);
    expect(rows.find((row) => row.uid === 'g')).toMatchObject({ username: 'dan@gmail.com', isGoogle: true, src: 'direct', gender: null, age: null });
    expect(rows.find((row) => row.uid === 'guest')).toMatchObject({ username: null, isGuest: true, isGoogle: false, name: '' });
  });
});
