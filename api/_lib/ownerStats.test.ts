import { describe, expect, it } from 'vitest';
import {
  REMINDER_HEALTH_MAX_AGE_MS,
  computeOwnerStats,
  computeReminderHealth,
  preLaunchUids,
  proChildUidsFrom,
  withoutTestUsers,
  type LearnerRow,
} from './ownerStats';

const NOW = new Date('2026-10-29T10:00:00Z');
const TODAY = '2026-10-29';

const learner = (id: string, gradeId: string, log: Array<[string, number, number?]>, isOnboarded = true): LearnerRow => ({
  id,
  fields: {
    gradeId,
    isOnboarded,
    activityLog: log.map(([dateStr, sessions, activeSeconds]) => ({ dateStr, sessions, ...(activeSeconds ? { activeSeconds } : {}) })),
  },
});

const stats = (learners: LearnerRow[], anonymous: string[] = [], pro: string[] = []) =>
  computeOwnerStats({ learners, anonymousUids: new Set(anonymous), proChildUids: new Set(pro), todayStr: TODAY, now: NOW });

describe('computeOwnerStats', () => {
  it('counts registered users apart from guests and counts Pro', () => {
    const result = stats([learner('a', 'grade-3', []), learner('b', 'grade-3', []), learner('g', 'grade-3', [])], ['g'], ['a']);
    expect(result.totals).toMatchObject({ registered: 2, guests: 1, pro: 1 });
  });

  it('groups by grade in grade order', () => {
    const result = stats([learner('a', 'grade-10', []), learner('b', 'grade-2', []), learner('c', 'grade-2', [])], [], ['b']);
    expect(result.byGrade.map((g) => [g.gradeId, g.users, g.proUsers])).toEqual([
      ['grade-2', 2, 1],
      ['grade-10', 1, 0],
    ]);
  });

  it('counts active users in 1, 7 and 30 day windows', () => {
    const result = stats([
      learner('a', 'grade-1', [[TODAY, 2]]),
      learner('b', 'grade-1', [['2026-10-25', 1]]),
      learner('c', 'grade-1', [['2026-10-05', 1]]),
      learner('d', 'grade-1', [['2026-08-01', 1]]),
    ]);
    expect(result.active).toEqual({ last1d: 1, last7d: 2, last30d: 3 });
  });

  it('averages missions and minutes per active day, with time only where tracked', () => {
    const result = stats([learner('a', 'grade-1', [[TODAY, 4, 600], ['2026-10-28', 2]])]);
    expect(result.averages.missionsPerActiveDay).toBe(3);
    expect(result.averages.minutesPerActiveDay).toBe(10);
    expect(result.averages.trackedShare).toBe(0.5);
  });

  it('reports no minutes until some time is tracked', () => {
    expect(stats([learner('a', 'grade-1', [[TODAY, 1]])]).averages.minutesPerActiveDay).toBeNull();
  });

  it('builds a daily series ending today and ignores future or malformed days', () => {
    const result = stats([learner('a', 'grade-1', [[TODAY, 3, 120], ['2026-11-30', 9], ['bad', 5]])]);
    expect(result.daily).toHaveLength(14);
    expect(result.daily[13]).toEqual({ dateStr: TODAY, activeUsers: 1, missions: 3, activeMinutes: 2 });
  });

  it('averages linked kids per parent account', () => {
    const result = computeOwnerStats({
      learners: [],
      anonymousUids: new Set(),
      proChildUids: new Set(),
      todayStr: TODAY,
      now: NOW,
      parentLinks: [
        { parentUid: 'p1', childUid: 'a' },
        { parentUid: 'p1', childUid: 'b' },
        { parentUid: 'p1', childUid: 'b' },
        { parentUid: 'p2', childUid: 'c' },
      ],
    });
    expect(result.parents).toMatchObject({ withChildren: 2, links: 3, avgKidsPerParent: 1.5 });
    expect(stats([]).parents).toMatchObject({ withChildren: 0, links: 0, avgKidsPerParent: 0 });
  });

  it('counts a reminder as working when the learner finished a mission the same day', () => {
    const result = computeOwnerStats({
      learners: [learner('a', 'grade-1', [[TODAY, 2]]), learner('b', 'grade-1', [['2026-10-27', 1]])],
      anonymousUids: new Set(),
      proChildUids: new Set(),
      todayStr: TODAY,
      now: NOW,
      reminderSubscribers: 3,
      reminderSends: [
        { uid: 'a', dateStr: TODAY, kind: 'streak' },
        { uid: 'b', dateStr: TODAY, kind: 'comeback' },
        { uid: 'b', dateStr: '2026-10-27', kind: 'comeback' },
        { uid: 'a', dateStr: '2026-01-01', kind: 'streak' },
      ],
    });
    expect(result.reminders).toMatchObject({
      subscribers: 3,
      sent: 3,
      practised: 2,
      conversionRate: 0.67,
      byKind: { streak: { sent: 1, practised: 1 }, comeback: { sent: 2, practised: 1 } },
    });
    expect(result.reminders.daily[13]).toEqual({ dateStr: TODAY, sent: 2, practised: 1 });
    expect(stats([]).reminders.conversionRate).toBeNull();
  });

  it('exposes no learner ids', () => {
    expect(JSON.stringify(stats([learner('secret-uid', 'grade-1', [[TODAY, 1]])]))).not.toContain('secret-uid');
  });

  it('computes signups (today, last7d, prev7d, and 14d daily) while ignoring anonymous users', () => {
    const dayMs = (dateStr: string) => new Date(`${dateStr}T10:00:00Z`).getTime();
    const result = computeOwnerStats({
      learners: [
        learner('a', 'grade-1', []),
        learner('b', 'grade-1', []),
        learner('c', 'grade-1', []),
        learner('d', 'grade-1', []),
        learner('guest', 'grade-1', []),
      ],
      anonymousUids: new Set(['guest']),
      proChildUids: new Set(),
      todayStr: TODAY,
      now: NOW,
      createdMsByUid: new Map([
        ['a', dayMs(TODAY)],
        ['b', dayMs('2026-10-25')], // within last 7d (2026-10-23..2026-10-29)
        ['c', dayMs('2026-10-18')], // within prev 7d (2026-10-16..2026-10-22)
        ['d', dayMs('2026-11-10')], // future -> ignored
        ['guest', dayMs(TODAY)], // anonymous -> ignored
      ]),
    });

    expect(result.signups).toEqual({ today: 1, last7d: 2, prev7d: 1 });
    expect(result.daily[13].signups).toBe(1);
    expect(result.daily.find((d) => d.dateStr === '2026-10-25')?.signups).toBe(1);
    expect(result.daily.find((d) => d.dateStr === '2026-10-18')?.signups).toBe(1);
  });

  it('computes proBreakdown by source and status, ignoring expired and anonymous entitlements', () => {
    const nowMs = NOW.getTime();
    const result = computeOwnerStats({
      learners: [
        learner('paid-1', 'grade-1', []),
        learner('trial-1', 'grade-1', []),
        learner('comp-1', 'grade-1', []),
        learner('past-due', 'grade-1', []),
        learner('canceling', 'grade-1', []),
        learner('expired', 'grade-1', []),
      ],
      anonymousUids: new Set(),
      proChildUids: new Set(['paid-1', 'trial-1', 'comp-1', 'past-due', 'canceling']),
      todayStr: TODAY,
      now: NOW,
      entitlements: [
        { id: 'paid-1', fields: { status: 'active', source: 'subscription', periodEnd: nowMs + 10_000 } },
        { id: 'trial-1', fields: { status: 'active', source: 'trial', periodEnd: nowMs + 10_000 } },
        { id: 'comp-1', fields: { status: 'active', source: 'comp', periodEnd: nowMs + 10_000 } },
        { id: 'past-due', fields: { status: 'past_due', source: 'subscription', periodEnd: nowMs - 1000 } },
        { id: 'canceling', fields: { status: 'canceled', source: 'subscription', periodEnd: nowMs + 10_000 } },
        { id: 'expired', fields: { status: 'canceled', source: 'subscription', periodEnd: nowMs - 10_000 } },
        { id: 'unknown-uid', fields: { status: 'active', source: 'subscription', periodEnd: nowMs + 10_000 } },
      ],
    });

    expect(result.proBreakdown).toEqual({ paid: 3, trial: 1, comp: 1, pastDue: 1, canceling: 1 });
  });
});

describe('proChildUidsFrom', () => {
  const now = Date.UTC(2026, 9, 29);
  const docs = [
    { id: 'a', fields: { status: 'active', periodEnd: now + 1 } },
    { id: 'b', fields: { status: 'past_due', periodEnd: now - 1 } },
    { id: 'c', fields: { status: 'canceled', periodEnd: now + 1000 } },
    { id: 'd', fields: { status: 'canceled', periodEnd: now - 1000 } },
    { id: 'e', fields: { status: 'expired', periodEnd: now + 1000 } },
  ];

  it('keeps live plans and canceled ones still paid for', () => {
    expect([...proChildUidsFrom(docs, now)].sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('withoutTestUsers', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const uidOf = (row: { id: string }) => [row.id];

  it('returns every row when no test account is listed', () => {
    expect(withoutTestUsers(rows, new Set(), uidOf)).toEqual(rows);
  });

  it('drops the rows of listed accounts', () => {
    expect(withoutTestUsers(rows, new Set(['b']), uidOf)).toEqual([{ id: 'a' }, { id: 'c' }]);
  });

  it('drops a row when any uid it names is listed, such as a parent link to a test child', () => {
    const links = [
      { parentUid: 'mom', childUid: 'real' },
      { parentUid: 'mom', childUid: 'tester' },
      { parentUid: 'testmom', childUid: 'real2' },
    ];
    const kept = withoutTestUsers(links, new Set(['tester', 'testmom']), (link) => [link.parentUid, link.childUid]);
    expect(kept).toEqual([{ parentUid: 'mom', childUid: 'real' }]);
  });
});

describe('computeOwnerStats excluded test users', () => {
  it('reports how many test accounts were left out', () => {
    const result = computeOwnerStats({
      learners: [],
      anonymousUids: new Set(),
      proChildUids: new Set(),
      todayStr: TODAY,
      now: NOW,
      excludedTestUsers: 3,
    });
    expect(result.excludedTestUsers).toBe(3);
    expect(stats([]).excludedTestUsers).toBe(0);
  });

  it('computes parent totals, 7d signups, parent-created kids and 14-day daily buckets', () => {
    const result = computeOwnerStats({
      learners: [],
      anonymousUids: new Set(),
      proChildUids: new Set(),
      todayStr: TODAY,
      now: NOW,
      parentAccounts: [
        { uid: 'p1', createdAt: '2026-10-29T08:00:00.000Z' },
        { uid: 'p2', createdAt: '2026-10-25T08:00:00.000Z' },
        { uid: 'p3', createdAt: '2026-10-01T08:00:00.000Z' }, // outside 7d and 14d
      ],
      parentLinks: [
        { parentUid: 'p1', childUid: 'c1', linkedAt: '2026-10-29T09:00:00.000Z' },
        { parentUid: 'p1', childUid: 'c2', linkedAt: '2026-10-29T09:05:00.000Z' },
        { parentUid: 'p2', childUid: 'c3', linkedAt: '2026-10-26T10:00:00.000Z' },
      ],
      parentCreatedChildren: [
        { childUid: 'c1', createdMs: Date.UTC(2026, 9, 29, 9) },
        { childUid: 'c2', createdMs: Date.UTC(2026, 9, 29, 9, 5) },
      ],
    });
    expect(result.parents).toMatchObject({
      total: 3,
      createdLast7d: 2,
      withChildren: 2,
      withoutChildren: 1,
      links: 3,
      avgKidsPerParent: 1.5,
      childrenCreatedByParents: 2,
      childrenLinkedByCode: 1,
    });
    expect(result.parents.daily).toHaveLength(14);
    expect(result.parents.daily?.[13]).toEqual({
      dateStr: TODAY,
      parentsCreated: 1,
      childrenCreatedByParents: 2,
      linksCreated: 2,
    });
  });
});

describe('preLaunchUids', () => {
  const created = new Map([
    ['early', Date.UTC(2026, 10, 1)],
    ['lastEvening', Date.UTC(2026, 11, 8, 21, 59)], // 23:59 on 8 Dec in Israel
    ['launchNight', Date.UTC(2026, 11, 8, 22, 0)], // 00:00 on 9 Dec in Israel
    ['later', Date.UTC(2026, 11, 20)],
  ]);

  it('lists accounts created before the launch day in Israel', () => {
    expect([...preLaunchUids(['early', 'lastEvening', 'launchNight', 'later'], created, '2026-12-09')]).toEqual(['early', 'lastEvening']);
  });

  it('keeps an account whose creation time is unknown', () => {
    expect(preLaunchUids(['unknown'], created, '2026-12-09').size).toBe(0);
  });
});

describe('computeReminderHealth', () => {
  const nowMs = Date.UTC(2026, 11, 13, 15, 0);

  it('returns healthy when the last run was recent, ok, and had zero failures', () => {
    const lastRunAt = new Date(nowMs - 60 * 60 * 1000).toISOString();
    expect(computeReminderHealth({ lastRunAt, lastStatus: 'ok', sent: 3, failed: 0 }, nowMs)).toEqual({
      status: 'healthy',
      lastRunAt,
      lastStatus: 'ok',
      lastRunSent: 3,
      lastRunFailed: 0,
    });
  });

  it('returns degraded when the last run was ok and recent, but had push failures', () => {
    const lastRunAt = new Date(nowMs - 30 * 60 * 1000).toISOString();
    expect(computeReminderHealth({ lastRunAt, lastStatus: 'ok', sent: 2, failed: 1 }, nowMs)).toMatchObject({
      status: 'degraded',
      lastRunSent: 2,
      lastRunFailed: 1,
    });
  });

  it('returns unhealthy when missing, stale (>26h), or lastStatus is error', () => {
    expect(computeReminderHealth(null, nowMs)).toMatchObject({ status: 'unhealthy', lastRunAt: null });
    const staleAt = new Date(nowMs - REMINDER_HEALTH_MAX_AGE_MS - 1000).toISOString();
    expect(computeReminderHealth({ lastRunAt: staleAt, lastStatus: 'ok', sent: 0, failed: 0 }, nowMs)).toMatchObject({
      status: 'unhealthy',
    });
    const recentAt = new Date(nowMs - 1000).toISOString();
    expect(computeReminderHealth({ lastRunAt: recentAt, lastStatus: 'error', sent: 0, failed: 0 }, nowMs)).toMatchObject({
      status: 'unhealthy',
      lastStatus: 'error',
    });
  });
});
