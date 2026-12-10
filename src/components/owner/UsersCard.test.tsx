import { describe, expect, it } from 'vitest';
import { filterUsers, rangeStartDay } from './UsersCard';
import type { OwnerUserRow } from '../../services/ownerStatsService';

const row = (uid: string, createdMs: number | null, overrides: Partial<OwnerUserRow> = {}): OwnerUserRow => ({
  uid,
  username: uid,
  isGuest: false,
  isGoogle: false,
  name: '',
  gender: null,
  age: null,
  gradeId: null,
  isOnboarded: true,
  src: null,
  campaign: null,
  createdMs,
  lastActiveMs: null,
  ...overrides,
});

// 2026-12-10 10:00 UTC = 12:00 in Israel
const NOW = Date.UTC(2026, 11, 10, 10);
const DAY = 24 * 60 * 60 * 1000;

describe('UsersCard filters', () => {
  it('gives the first Israel day of each range', () => {
    expect(rangeStartDay('today', NOW)).toBe('2026-12-10');
    expect(rangeStartDay('week', NOW)).toBe('2026-12-04');
    expect(rangeStartDay('all', NOW)).toBeNull();
  });

  it('keeps sign-ups from the start day on, in Israel time', () => {
    // 23:30 UTC on 9 Dec is already 10 Dec in Israel
    const users = [row('late', Date.UTC(2026, 11, 9, 23, 30)), row('yesterday', NOW - DAY), row('unknown', null)];
    expect(filterUsers(users, '2026-12-10', '').map((user) => user.uid)).toEqual(['late']);
    expect(filterUsers(users, null, '').map((user) => user.uid)).toEqual(['late', 'yesterday', 'unknown']);
  });

  it('searches name, username, tag and campaign', () => {
    const users = [row('a', NOW, { name: 'נועה' }), row('b', NOW, { campaign: 'Hanukkah' }), row('c', NOW, { src: 'fb' })];
    expect(filterUsers(users, null, 'נועה').map((user) => user.uid)).toEqual(['a']);
    expect(filterUsers(users, null, 'hanuk').map((user) => user.uid)).toEqual(['b']);
  });

  it('applies the range to the last use when asked, newest use first', () => {
    const users = [
      row('newbie', NOW, { lastActiveMs: NOW - 40 * DAY }),
      row('regular', NOW - 90 * DAY, { lastActiveMs: NOW - DAY }),
      row('today', NOW - 60 * DAY, { lastActiveMs: NOW }),
    ];
    expect(filterUsers(users, '2026-12-04', '', 'active').map((user) => user.uid)).toEqual(['today', 'regular']);
    expect(filterUsers(users, '2026-12-04', '', 'signup').map((user) => user.uid)).toEqual(['newbie']);
  });
});
