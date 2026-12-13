import { describe, expect, it, vi } from 'vitest';
import { handleOwnerStatsRequest } from './owner-stats';
import { handleGatewayTaskDone } from './_lib/ownerGatewayTasks';
import { createFakeFirestore } from './_lib/testing/fakeFirestoreAdmin';
import { SERVICE_ACCOUNT_JSON, idToken } from './_lib/testing/parentRequestFixtures';

const NOW = Date.UTC(2026, 9, 29, 10);
const ENV = { FIREBASE_SERVICE_ACCOUNT_JSON: SERVICE_ACCOUNT_JSON, OWNER_UID: 'owner1' };

function setup() {
  const fake = createFakeFirestore();
  fake.seed('learners', 'kid1', { gradeId: 'grade-4', isOnboarded: true });
  fake.seed('learners', 'guest1', { gradeId: 'grade-1', isOnboarded: false });
  fake.seed('entitlements', 'kid1', { status: 'active', periodEnd: NOW + 1000 });
  fake.seed('parentLinks', 'mom1_kid1', { parentUid: 'mom1', childUid: 'kid1' });
  fake.seed('pushSubscriptions', 'kid1', { streakDays: 3 });
  fake.seed('reminderSends', '2026-10-29_kid1', { uid: 'kid1', dateStr: '2026-10-29', kind: 'streak' });
  // Listed test accounts: a learner with a Pro grant, a parent link, a push subscription and a reminder, and a test parent
  fake.seed('testUsers', 'tester1', { label: 'tester', addedAt: 1 });
  fake.seed('testUsers', 'testmom', { label: 'testmom@example.com', addedAt: 2 });
  fake.seed('learners', 'tester1', { gradeId: 'grade-7', isOnboarded: true });
  fake.seed('entitlements', 'tester1', { status: 'active', periodEnd: NOW + 1000 });
  fake.seed('parentLinks', 'mom1_tester1', { parentUid: 'mom1', childUid: 'tester1' });
  fake.seed('parentLinks', 'testmom_kid1', { parentUid: 'testmom', childUid: 'kid1' });
  fake.seed('pushSubscriptions', 'tester1', { streakDays: 9 });
  fake.seed('reminderSends', '2026-10-29_tester1', { uid: 'tester1', dateStr: '2026-10-29', kind: 'comeback' });
  const deps = {
    nowMs: () => NOW,
    verifyToken: vi.fn(async () => true),
    createAdmin: vi.fn(() => fake.admin) as never,
    findAnonymousUids: vi.fn(async () => new Set(['guest1'])),
  };
  return { deps, fake };
}

const call = (uid: string | null, provider = 'google.com') =>
  new Request('https://app.test/api/owner-stats', { headers: uid ? { 'X-Firebase-Token': idToken(uid, provider) } : {} });

describe('handleOwnerStatsRequest', () => {
  it('refuses a call without a token', async () => {
    const { deps } = setup();
    expect((await handleOwnerStatsRequest(call(null), ENV, deps)).status).toBe(401);
  });

  it('refuses a signed-in account that is not the owner', async () => {
    const { deps } = setup();
    expect((await handleOwnerStatsRequest(call('someone-else'), ENV, deps)).status).toBe(403);
  });

  it('refuses a non-Google sign-in even with the owner uid', async () => {
    const { deps } = setup();
    expect((await handleOwnerStatsRequest(call('owner1', 'password'), ENV, deps)).status).toBe(403);
  });

  it('is off when no owner is configured', async () => {
    const { deps } = setup();
    expect((await handleOwnerStatsRequest(call('owner1'), { ...ENV, OWNER_UID: undefined }, deps)).status).toBe(503);
  });

  it('answers the owner with aggregates only', async () => {
    const { deps } = setup();
    const response = await handleOwnerStatsRequest(call('owner1'), ENV, deps);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.totals).toMatchObject({ registered: 1, guests: 1, pro: 1 });
    expect(body.byGrade).toEqual([expect.objectContaining({ gradeId: 'grade-4', users: 1, proUsers: 1 })]);
    expect(body.parents).toMatchObject({
      total: 0,
      createdLast7d: 0,
      withChildren: 1,
      withoutChildren: 0,
      links: 1,
      avgKidsPerParent: 1,
      childrenCreatedByParents: 0,
      childrenLinkedByCode: 1,
    });
    expect(body.reminders).toMatchObject({ subscribers: 1, sent: 1, practised: 0 });
    expect(body.excludedTestUsers).toBe(2);
    expect(JSON.stringify(body)).not.toContain('kid1');
    expect(JSON.stringify(body)).not.toContain('mom1');
  });

  it('leaves listed test accounts out of every number, and counts them once they are off the list', async () => {
    const { deps, fake } = setup();
    const withList = await (await handleOwnerStatsRequest(call('owner1'), ENV, deps)).json();
    expect(withList.totals).toMatchObject({ registered: 1, pro: 1 });
    expect(withList.byGrade.map((g: { gradeId: string }) => g.gradeId)).toEqual(['grade-4']);
    expect(withList.parents).toMatchObject({ withChildren: 1, links: 1, avgKidsPerParent: 1 });
    expect(withList.reminders).toMatchObject({ subscribers: 1, sent: 1 });

    fake.docs.delete('testUsers/tester1');
    fake.docs.delete('testUsers/testmom');
    const withoutList = await (await handleOwnerStatsRequest(call('owner1'), ENV, deps)).json();
    expect(withoutList.excludedTestUsers).toBe(0);
    expect(withoutList.totals).toMatchObject({ registered: 2, pro: 2 });
    expect(withoutList.byGrade.map((g: { gradeId: string }) => g.gradeId)).toEqual(['grade-4', 'grade-7']);
    expect(withoutList.parents.links).toBe(3);
    expect(withoutList.reminders).toMatchObject({ subscribers: 2, sent: 2 });
  });

  it('counts parent accounts, parent-created children and excludes pre-launch parents in launch cohort', async () => {
    const { deps, fake } = setup();
    fake.seed('parents', 'mom1', { createdAt: '2026-12-08T10:00:00.000Z' }); // before launch
    fake.seed('parents', 'dad1', { createdAt: '2026-12-10T08:00:00.000Z' });
    fake.seed('parents', 'testmom', { createdAt: '2026-12-10T08:00:00.000Z' }); // test user
    fake.seed('learners', 'newkid', { gradeId: 'grade-2', isOnboarded: true });
    fake.seed('signups', 'newkid', { src: 'parent' });
    fake.seed('parentLinks', 'dad1_newkid', { parentUid: 'dad1', childUid: 'newkid', linkedAt: '2026-12-10T08:05:00.000Z' });

    const created = new Map([
      ['kid1', Date.UTC(2026, 9, 20)],
      ['newkid', Date.UTC(2026, 11, 10, 8, 5)],
    ]);
    const launchDeps = {
      ...deps,
      nowMs: () => Date.UTC(2026, 11, 10, 10),
      lookupAccounts: vi.fn(async () => ({ anonymousUids: new Set(['guest1']), createdMsByUid: created })),
    };
    const res = await handleOwnerStatsRequest(new Request('https://app.test/api/owner-stats?cohort=launch', { headers: { 'X-Firebase-Token': idToken('owner1') } }), ENV, launchDeps);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.parents).toMatchObject({
      total: 1,
      createdLast7d: 1,
      withChildren: 1,
      withoutChildren: 0,
      links: 1,
      childrenCreatedByParents: 1,
      childrenLinkedByCode: 0,
    });
  });

  it('in the launch view, leaves out accounts created before the launch day everywhere', async () => {
    const { deps, fake } = setup();
    fake.seed('learners', 'newkid', { gradeId: 'grade-1', isOnboarded: true });
    fake.seed('parentLinks', 'dad1_newkid', { parentUid: 'dad1', childUid: 'newkid' });
    fake.seed('funnelDaily', '2026-12-08', { gate_view: 5 });
    fake.seed('funnelDaily', '2026-12-09', { gate_view: 4 });
    const created = new Map([
      ['kid1', Date.UTC(2026, 9, 20)],
      // 9 Dec 00:30 in Israel is still 8 Dec in UTC: the Israel day decides
      ['newkid', Date.UTC(2026, 11, 8, 22, 30)],
    ]);
    const launchDeps = {
      ...deps,
      nowMs: () => Date.UTC(2026, 11, 10, 10),
      lookupAccounts: vi.fn(async () => ({ anonymousUids: new Set(['guest1']), createdMsByUid: created })),
    };
    const launchCall = new Request('https://app.test/api/owner-stats?cohort=launch', { headers: { 'X-Firebase-Token': idToken('owner1') } });

    const launch = await (await handleOwnerStatsRequest(launchCall, ENV, launchDeps)).json();
    expect(launch.cohort).toBe('launch');
    expect(launch.excludedPreLaunch).toBe(1);
    expect(launch.excludedTestUsers).toBe(2);
    expect(launch.totals).toMatchObject({ registered: 1, pro: 0 });
    expect(launch.byGrade.map((g: { gradeId: string }) => g.gradeId)).toEqual(['grade-1']);
    expect(launch.parents.links).toBe(1);
    expect(launch.reminders).toMatchObject({ subscribers: 0, sent: 0 });

    const all = await (await handleOwnerStatsRequest(call('owner1'), ENV, launchDeps)).json();
    expect(all.cohort).toBe('all');
    expect(all.excludedPreLaunch).toBe(0);
    expect(all.totals).toMatchObject({ registered: 2, pro: 1 });
  });

  it('lists the open Grow tasks, and lets the owner mark one done', async () => {
    const { deps, fake } = setup();
    fake.seed('gatewayTasks', 'sub1_cancel', { kind: 'cancel', subscriptionId: 'sub1', dueAt: NOW + 5000, payerPhone: '0501234567', createdAt: 1, doneAt: 0 });
    fake.seed('gatewayTasks', 'old', { kind: 'amount', createdAt: 1, doneAt: 5 });

    const body = await (await handleOwnerStatsRequest(call('owner1'), ENV, deps)).json();
    expect(body.gatewayTasks).toEqual([expect.objectContaining({ id: 'sub1_cancel', kind: 'cancel', payerPhone: '0501234567' })]);

    const patch = (uid: string, taskId: unknown) =>
      new Request('https://app.test/api/owner-stats', {
        method: 'PATCH',
        headers: { 'X-Firebase-Token': idToken(uid, 'google.com'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId }),
      });
    expect((await handleGatewayTaskDone(patch('mom1', 'sub1_cancel'), ENV, deps)).status).toBe(403);
    expect((await handleGatewayTaskDone(patch('owner1', '../x'), ENV, deps)).status).toBe(400);
    expect((await handleGatewayTaskDone(patch('owner1', 'missing'), ENV, deps)).status).toBe(404);
    const done = await handleGatewayTaskDone(patch('owner1', 'sub1_cancel'), ENV, deps);
    expect(await done.json()).toEqual({ gatewayTasks: [] });
    expect(fake.get('gatewayTasks', 'sub1_cancel')).toMatchObject({ doneAt: NOW });
  });

  it('hides the failure details', async () => {
    const { deps } = setup();
    deps.findAnonymousUids.mockRejectedValueOnce(new Error('secret detail'));
    const response = await handleOwnerStatsRequest(call('owner1'), ENV, deps);
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('secret detail');
  });

  it('answers the users table on ?view=users: owner only, test accounts left out', async () => {
    const { deps, fake } = setup();
    fake.seed('learners', 'kid1', { name: 'Noa', gender: 'girl', age: 9, gradeId: 'grade-4', isOnboarded: true });
    fake.seed('signups', 'kid1', { src: 'wa_family', campaign: 'launch' });
    const lookupAccountDetails = vi.fn(async (uids: string[]) =>
      new Map(uids.map((uid) => [uid, { email: `${uid}@peachnote.tutor.local`, isAnonymous: uid === 'guest1', isGoogle: false, createdMs: NOW, lastActiveMs: null }]))
    );
    const usersCall = (uid: string) =>
      new Request('https://app.test/api/owner-stats?view=users', { headers: { 'X-Firebase-Token': idToken(uid, 'google.com') } });

    expect((await handleOwnerStatsRequest(usersCall('someone-else'), ENV, { ...deps, lookupAccountDetails })).status).toBe(403);

    const response = await handleOwnerStatsRequest(usersCall('owner1'), ENV, { ...deps, lookupAccountDetails });
    const body = (await response.json()) as { users: Array<Record<string, unknown>> };
    expect(response.status).toBe(200);
    expect(body.users.map((user) => user.uid).sort()).toEqual(['guest1', 'kid1']);
    expect(body.users.find((user) => user.uid === 'kid1')).toMatchObject({
      username: 'kid1', name: 'Noa', gender: 'girl', age: 9, src: 'wa_family', campaign: 'launch',
    });
    expect(lookupAccountDetails.mock.calls[0][0]).not.toContain('tester1');
  });

  it('returns notification service health from config/reminderHealth', async () => {
    const { deps, fake } = setup();
    const lastRunAt = new Date(NOW - 10 * 60 * 1000).toISOString();
    fake.seed('config', 'reminderHealth', { lastRunAt, lastStatus: 'ok', sent: 1, removed: 0, failed: 0 });
    const body = await (await handleOwnerStatsRequest(call('owner1'), ENV, deps)).json();
    expect(body.reminders.health).toEqual({
      status: 'healthy',
      lastRunAt,
      lastStatus: 'ok',
      lastRunSent: 1,
      lastRunFailed: 0,
    });
  });
});
