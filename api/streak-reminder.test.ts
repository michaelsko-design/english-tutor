import { describe, expect, it, vi } from 'vitest';
import { handleStreakReminderRequest } from './streak-reminder';
import type { FirestoreAdmin, PlainDocument } from './_lib/firestoreAdmin';

const ENV = {
  CRON_SECRET: 'cron-secret',
  FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'a@b.c', private_key: 'k' }),
  VITE_VAPID_PUBLIC_KEY: 'pub',
  VAPID_PRIVATE_KEY: 'priv',
  VAPID_SUBJECT: 'mailto:owner@englishvibe.test',
};
// Tuesday 2026-10-27, 15:20 Israel time (UTC+2 after the clocks went back): the default reminder hour
const NOW_MS = Date.UTC(2026, 9, 27, 13, 20);

function subscription(id: string, overrides: Record<string, string | number | boolean | string[]> = {}): PlainDocument {
  return {
    id,
    fields: {
      endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
      p256dh: 'p',
      auth: 'a',
      streakDays: 4,
      streakLastDateStr: '2026-10-26',
      isShabbatObserver: false,
      gender: 'girl',
      ...overrides,
    },
  };
}

function setup(
  docs: PlainDocument[],
  sendPush = vi.fn().mockResolvedValue(undefined),
  sentTodayIds: string[] = [],
  contests: Array<{ id: string; fields: Record<string, unknown> }> = []
) {
  const deleteDocument = vi.fn().mockResolvedValue(undefined);
  const commit = vi.fn().mockResolvedValue(undefined);
  // reminderSends/{date}_{uid}: present for the learners already reminded today
  const getDocument = vi.fn(async (_collection: string, id: string) =>
    sentTodayIds.some((uid) => id === `2026-10-27_${uid}`) ? { id, fields: {} } : null
  );
  const queryArrayContainsFields = vi.fn(async (_collection: string, _field: string, uid: string) =>
    contests.filter((contest) => (contest.fields.uids as string[]).includes(uid))
  );
  const admin = {
    listDocuments: vi.fn().mockResolvedValue(docs),
    deleteDocument,
    commit,
    getDocument,
    queryArrayContainsFields,
  } as unknown as FirestoreAdmin;
  const run = (headers: Record<string, string> = { authorization: 'Bearer cron-secret' }, env: Record<string, string | undefined> = ENV) =>
    handleStreakReminderRequest(new Request('https://x/api/streak-reminder', { headers }), env, {
      nowMs: () => NOW_MS,
      createAdmin: () => admin,
      sendPush,
    });
  return { run, sendPush, deleteDocument, commit };
}

describe('streak-reminder cron', () => {
  it('rejects a request without the cron secret', async () => {
    const { run, sendPush } = setup([subscription('u1')]);
    expect((await run({})).status).toBe(401);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('sends nothing without a VAPID subject instead of using a placeholder contact', async () => {
    const { run, sendPush } = setup([subscription('u1')]);
    const response = await run({ authorization: 'Bearer cron-secret' }, { ...ENV, VAPID_SUBJECT: undefined });
    expect(response.status).toBe(503);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('pushes to everyone who has not practised today, with the right message', async () => {
    const { run, sendPush } = setup([
      subscription('due'),
      subscription('broken', { streakLastDateStr: '2026-10-20' }),
      subscription('practised', { streakLastDateStr: '2026-10-27' }),
    ]);
    const response = await run();
    expect(await response.json()).toEqual({ sent: 2, removed: 0, failed: 0 });
    const bodyOf = (id: string) =>
      JSON.parse(sendPush.mock.calls.find(([target]) => target.endpoint.endsWith(id))![1]).body as string;
    expect(sendPush.mock.calls.map(([target]) => target.endpoint)).not.toContain('https://fcm.googleapis.com/fcm/send/practised');
    expect(bodyOf('/due')).toContain('המשיכי');
    expect(bodyOf('/broken')).toContain('5 דקות');
  });

  it('logs each send for the owner dashboard and survives a logging failure', async () => {
    const { run, commit } = setup([subscription('due'), subscription('broken', { streakLastDateStr: '2026-10-20' })]);
    commit.mockRejectedValueOnce(new Error('down'));
    expect(await (await run()).json()).toEqual({ sent: 2, removed: 0, failed: 0 });
    expect(commit).toHaveBeenCalledWith([
      { collection: 'reminderSends', id: '2026-10-27_broken', fields: { uid: 'broken', dateStr: '2026-10-27', kind: 'comeback' } },
    ]);
  });

  it('deletes a subscription the push service says is gone', async () => {
    const sendPush = vi.fn().mockRejectedValue({ statusCode: 410 });
    const { run, deleteDocument } = setup([subscription('gone')], sendPush);
    expect(await (await run()).json()).toEqual({ sent: 0, removed: 1, failed: 0 });
    expect(deleteDocument).toHaveBeenCalledWith('pushSubscriptions', 'gone');
  });

  it('counts other push failures without deleting', async () => {
    const sendPush = vi.fn().mockRejectedValue({ statusCode: 500 });
    const { run, deleteDocument } = setup([subscription('flaky')], sendPush);
    expect(await (await run()).json()).toEqual({ sent: 0, removed: 0, failed: 1 });
    expect(deleteDocument).not.toHaveBeenCalled();
  });

  it('never sends to an endpoint that is not a known push service', async () => {
    const { run, sendPush } = setup([
      subscription('ok'),
      subscription('tarpit', { endpoint: 'https://tarpit.example/hang' }),
      subscription('lookalike', { endpoint: 'https://fcm.googleapis.com.evil.example/x' }),
    ]);
    expect(await (await run()).json()).toEqual({ sent: 1, removed: 0, failed: 0 });
    expect(sendPush.mock.calls.map(([target]) => target.endpoint)).toEqual(['https://fcm.googleapis.com/fcm/send/ok']);
  });

  it("sends only to the learners whose chosen hour it is now (the default hour when none)", async () => {
    const { run, sendPush } = setup([
      subscription('default'),
      subscription('chose15', { reminderHour: 15 }),
      subscription('chose18', { reminderHour: 18 }),
    ]);
    expect(await (await run()).json()).toEqual({ sent: 2, removed: 0, failed: 0 });
    expect(sendPush.mock.calls.map(([target]) => target.endpoint)).not.toContain('https://fcm.googleapis.com/fcm/send/chose18');
  });

  it('names what waits in the app instead of the streak', async () => {
    const hook = 'הכלב, הביצה והדג מחכים לכם!';
    const { run, sendPush } = setup([subscription('u1', { waitingHints: ['next-mission'], nextMissionHookHe: hook })]);
    await run();
    expect(JSON.parse(sendPush.mock.calls[0][1]).body).toBe(hook);
  });

  it('names a synced new pack by its title, ahead of the other hints', async () => {
    const { run, sendPush } = setup([
      subscription('u1', { waitingHints: ['quick-review', 'new-pack'], newPackId: 'holidays-autumn', updatedAt: '2026-10-27T10:00:00.000Z' }),
    ]);
    await run();
    expect(JSON.parse(sendPush.mock.calls[0][1]).body).toBe('חדש באפליקציה: חגי הסתיו והחורף! בואי לראות את המשימות החדשות.');
  });

  it("names a friend's contest that waits for the learner's turn, without the friend's name", async () => {
    const hook = 'הכלב, הביצה והדג מחכים לכם!';
    const open = { uids: ['f1', 'u1'], status: 'invited', expiresAtMs: NOW_MS + 3600_000, results: { f1: { correctCount: 5 } } };
    const { run, sendPush } = setup(
      [subscription('u1', { waitingHints: ['next-mission'], nextMissionHookHe: hook })],
      undefined,
      [],
      [{ id: 'f1_u1_2026-10-27', fields: open }]
    );
    await run();
    expect(JSON.parse(sendPush.mock.calls[0][1]).body).toBe('תחרות עם חבר או חברה מחכה לך. בואי לשחק!');
  });

  it("doesn't name a contest the learner already played, one that closed, or a declined one", async () => {
    const hook = 'הכלב, הביצה והדג מחכים לכם!';
    const base = { uids: ['f1', 'u1'], status: 'accepted', expiresAtMs: NOW_MS + 3600_000 };
    const { run, sendPush } = setup(
      [subscription('u1', { waitingHints: ['next-mission'], nextMissionHookHe: hook })],
      undefined,
      [],
      [
        { id: 'a', fields: { ...base, results: { u1: { correctCount: 3 } } } },
        { id: 'b', fields: { ...base, expiresAtMs: NOW_MS - 1 } },
        { id: 'c', fields: { ...base, status: 'declined' } },
      ]
    );
    await run();
    expect(JSON.parse(sendPush.mock.calls[0][1]).body).toBe(hook);
  });

  it('ignores a pack id that is not in the registry', async () => {
    const hook = 'הכלב, הביצה והדג מחכים לכם!';
    const { run, sendPush } = setup([
      subscription('u1', { waitingHints: ['new-pack', 'next-mission'], newPackId: 'no-such-pack', nextMissionHookHe: hook }),
    ]);
    await run();
    expect(JSON.parse(sendPush.mock.calls[0][1]).body).toBe(hook);
  });

  it('skips a learner already reminded today (Vercel may run a job twice)', async () => {
    const { run, sendPush } = setup([subscription('done'), subscription('fresh')], undefined, ['done']);
    expect(await (await run()).json()).toEqual({ sent: 1, removed: 0, failed: 0 });
    expect(sendPush.mock.calls.map(([target]) => target.endpoint)).toEqual(['https://fcm.googleapis.com/fcm/send/fresh']);
  });

  it('allows an authorized ?hour= override and ignores invalid ?hour= values', async () => {
    const { run, sendPush } = setup([subscription('h14', { reminderHour: 14 }), subscription('h15', { reminderHour: 15 })]);
    const overrideRes = await handleStreakReminderRequest(
      new Request('https://x/api/streak-reminder?hour=14', { headers: { authorization: 'Bearer cron-secret' } }),
      ENV,
      {
        nowMs: () => NOW_MS,
        createAdmin: () =>
          ({
            listDocuments: vi.fn().mockResolvedValue([subscription('h14', { reminderHour: 14 }), subscription('h15', { reminderHour: 15 })]),
            deleteDocument: vi.fn().mockResolvedValue(undefined),
            commit: vi.fn().mockResolvedValue(undefined),
            getDocument: vi.fn().mockResolvedValue(null),
            queryArrayContainsFields: vi.fn().mockResolvedValue([]),
          }) as unknown as FirestoreAdmin,
        sendPush,
      }
    );
    expect(await overrideRes.json()).toEqual({ sent: 1, removed: 0, failed: 0 });
    expect(sendPush.mock.calls.map(([target]) => target.endpoint)).toEqual(['https://fcm.googleapis.com/fcm/send/h14']);

    // Invalid ?hour=99 falls back to NOW_MS (15:20 Israel time)
    sendPush.mockClear();
    const fallbackRes = await handleStreakReminderRequest(
      new Request('https://x/api/streak-reminder?hour=99', { headers: { authorization: 'Bearer cron-secret' } }),
      ENV,
      {
        nowMs: () => NOW_MS,
        createAdmin: () =>
          ({
            listDocuments: vi.fn().mockResolvedValue([subscription('h14', { reminderHour: 14 }), subscription('h15', { reminderHour: 15 })]),
            deleteDocument: vi.fn().mockResolvedValue(undefined),
            commit: vi.fn().mockResolvedValue(undefined),
            getDocument: vi.fn().mockResolvedValue(null),
            queryArrayContainsFields: vi.fn().mockResolvedValue([]),
          }) as unknown as FirestoreAdmin,
        sendPush,
      }
    );
    expect(await fallbackRes.json()).toEqual({ sent: 1, removed: 0, failed: 0 });
    expect(sendPush.mock.calls.map(([target]) => target.endpoint)).toEqual(['https://fcm.googleapis.com/fcm/send/h15']);
    void run;
  });

  it('records a healthy heartbeat even when 0 pushes were sent', async () => {
    const { run, commit } = setup([subscription('practised', { streakLastDateStr: '2026-10-27' })]);
    expect(await (await run()).json()).toEqual({ sent: 0, removed: 0, failed: 0 });
    expect(commit).toHaveBeenCalledWith([
      {
        collection: 'config',
        id: 'reminderHealth',
        fields: {
          lastRunAt: new Date(NOW_MS).toISOString(),
          lastStatus: 'ok',
          sent: 0,
          removed: 0,
          failed: 0,
        },
      },
    ]);
  });

  it('records an error heartbeat when listing subscriptions fails', async () => {
    const commit = vi.fn().mockResolvedValue(undefined);
    const admin = {
      listDocuments: vi.fn().mockRejectedValue(new Error('firestore down')),
      commit,
    } as unknown as FirestoreAdmin;
    const response = await handleStreakReminderRequest(
      new Request('https://x/api/streak-reminder', { headers: { authorization: 'Bearer cron-secret' } }),
      ENV,
      { nowMs: () => NOW_MS, createAdmin: () => admin, sendPush: vi.fn() }
    );
    expect(response.status).toBe(502);
    expect(commit).toHaveBeenCalledWith([
      {
        collection: 'config',
        id: 'reminderHealth',
        fields: {
          lastRunAt: new Date(NOW_MS).toISOString(),
          lastStatus: 'error',
          sent: 0,
          removed: 0,
          failed: 0,
        },
      },
    ]);
  });
});
