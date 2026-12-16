/**
 * GET /api/streak-reminder: the daily reminder, run by Vercel Cron once a day for each hour a
 * learner can choose (vercel.json; the Hobby plan allows daily jobs only, run somewhere inside
 * their hour). Each run sends to the learners whose chosen Israel hour it is now
 * (`reminderHour`, `DEFAULT_REMINDER_HOUR` when none), on a day they have not practised yet (never
 * on Friday/Shabbat for Shabbat observers). The text names something waiting in the app (missed
 * words, a room item, the next mission's story hook; a different one each day; a newly released pack
 * first, also for a learner whose app has not run since it shipped; then a friend's contest waiting
 * for the learner's turn), or else "keep your
 * streak" / "come back, just 5 minutes". A learner already reminded today is skipped, since Vercel
 * may run a job twice. Vercel Cron authenticates with `Authorization: Bearer $CRON_SECRET`.
 * Subscriptions the push service reports as gone (404/410) are deleted.
 */
import webpush from 'web-push';
import { createFirestoreAdmin, type FirestoreAdmin, type PlainDocument } from './_lib/firestoreAdmin.js';
import { AdminError, createAuthAdmin, parseServiceAccount } from './_lib/googleAdmin.js';
import { authenticateParent } from './_lib/parentRequest.js';
import {
  PARENT_EMAIL_STATE_COLLECTION,
  runParentWeeklyEmails,
  verifyUnsubscribeToken,
} from './_lib/parentWeeklyEmail.js';
import { readResendConfig, sendResendEmail } from './_lib/resendEmail.js';
import { safeEqual } from './_lib/payments/provider.js';
import {
  buildReminderMessage,
  getReminderKind,
  getIsraelHour,
  getIsraelToday,
  isPushServiceEndpoint,
  isReminderDue,
  isReminderHourNow,
  getPackTitleHe,
  getReminderNewPackId,
  type ReminderKind,
  type ReminderSubscriber,
} from './_lib/streakReminder.js';
import {
  MISSION_HOOK_MAX_LENGTH,
  isReminderHint,
  isReminderHour,
  isStoredPackId,
  pickReminderHint,
  type ReminderHint,
} from '../src/data/reminderSchedule.js';
import { isContestWaitingFor } from '../src/data/contestReminder.js';
import type { ReminderTopic } from '../src/data/reminderMessage.js';

const DEFAULT_FIREBASE_PROJECT_ID = 'english-tutor-il-7';
const COLLECTION = 'pushSubscriptions';
const SENDS_COLLECTION = 'reminderSends';
const CONTESTS_COLLECTION = 'contests';
const HEALTH_COLLECTION = 'config';
const HEALTH_DOC_ID = 'reminderHealth';
const GONE_STATUSES = [404, 410];
const PUSH_TTL_S = 3600;
// Sends run one after another inside the function's time limit: a push service that never answers must not stall the rest
const PUSH_TIMEOUT_MS = 5000;

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface StreakReminderDeps {
  nowMs?: () => number;
  createAdmin?: (account: NonNullable<ReturnType<typeof parseServiceAccount>>, projectId: string) => FirestoreAdmin;
  sendPush?: (target: PushTarget, payload: string, vapid: { subject: string; publicKey: string; privateKey: string }) => Promise<void>;
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function htmlResponse(status: number, title: string, message: string): Response {
  const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="margin:0;background:#F6F3EE;font-family:Arial,sans-serif;color:#1C1917;padding:32px 16px;text-align:center;"><div style="max-width:440px;margin:0 auto;background:#fff;border:1px solid #E7E2D8;border-radius:20px;padding:24px;"><h1 style="font-size:20px;color:#1E3A5F;margin:0 0 12px 0;">${title}</h1><p style="font-size:15px;line-height:1.6;color:#44403C;margin:0 0 18px 0;">${message}</p><a href="/?parent" style="display:inline-block;background:#1E3A5F;color:#fff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:12px;">חזרה לאזור ההורים</a></div></body></html>`;
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function handleParentUnsubscribe(
  token: string,
  env: Record<string, string | undefined>,
  nowMs: () => number,
  createAdmin: NonNullable<StreakReminderDeps['createAdmin']>
): Promise<Response> {
  const secret = env.EMAIL_UNSUBSCRIBE_SECRET?.trim() || env.CRON_SECRET?.trim() || '';
  const parentUid = verifyUnsubscribeToken(token, secret);
  if (!parentUid) {
    return htmlResponse(400, 'הקישור אינו תקין', 'קישור ההסרה אינו תקין או פג תוקף. אפשר לשנות את ההגדרה בכל עת מתוך אזור ההורים.');
  }
  const account = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (!account) return htmlResponse(503, 'שגיאה זמנית', 'לא ניתן לעדכן את ההעדפה כרגע. נסו שוב מאוחר יותר.');
  const admin = createAdmin(account, env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID);
  await admin.commit([
    {
      collection: PARENT_EMAIL_STATE_COLLECTION,
      id: parentUid,
      fields: { optedOut: true, optedOutAt: new Date(nowMs()).toISOString() },
      mergeFields: ['optedOut', 'optedOutAt'],
    },
  ]);
  return htmlResponse(
    200,
    'הוסרתם מהסיכום השבועי',
    'לא נשלח אליכם יותר את הסיכום השבועי במייל. תמיד אפשר להפעיל מחדש בהגדרות חשבון ההורה.'
  );
}

async function handleParentEmailPrefs(
  request: Request,
  env: Record<string, string | undefined>,
  nowMs: () => number,
  createAdmin: NonNullable<StreakReminderDeps['createAdmin']>
): Promise<Response> {
  const caller = await authenticateParent(request, env);
  if (caller instanceof Response) return caller;
  const account = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (!account) return jsonResponse(503, { error: 'Email preferences unavailable' });
  const admin = createAdmin(account, caller.projectId);

  if (request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { weeklyEmailEnabled?: unknown } | null;
    if (typeof body?.weeklyEmailEnabled !== 'boolean') {
      return jsonResponse(400, { error: 'weeklyEmailEnabled must be a boolean' });
    }
    const optedOut = !body.weeklyEmailEnabled;
    await admin.commit([
      {
        collection: PARENT_EMAIL_STATE_COLLECTION,
        id: caller.parentUid,
        fields: { optedOut, updatedAt: new Date(nowMs()).toISOString() },
        mergeFields: ['optedOut', 'updatedAt'],
      },
    ]);
    return jsonResponse(200, { weeklyEmailEnabled: body.weeklyEmailEnabled });
  }

  const stateDoc = await admin.getDocument(PARENT_EMAIL_STATE_COLLECTION, caller.parentUid);
  return jsonResponse(200, { weeklyEmailEnabled: !(stateDoc?.fields.optedOut === true) });
}

async function defaultSendPush(
  target: PushTarget,
  payload: string,
  vapid: { subject: string; publicKey: string; privateKey: string }
): Promise<void> {
  await webpush.sendNotification(target, payload, { vapidDetails: vapid, TTL: PUSH_TTL_S, timeout: PUSH_TIMEOUT_MS });
}

function toSubscriber(doc: PlainDocument): (ReminderSubscriber & PushTarget) | null {
  const {
    endpoint,
    p256dh,
    auth,
    streakDays,
    streakLastDateStr,
    isShabbatObserver,
    gender,
    reminderHour,
    waitingHints,
    nextMissionHookHe,
    newPackId,
    updatedAt,
  } = doc.fields;
  if (typeof endpoint !== 'string' || typeof p256dh !== 'string' || typeof auth !== 'string') return null;
  if (!isPushServiceEndpoint(endpoint)) return null;
  if (typeof streakDays !== 'number') return null;
  return {
    id: doc.id,
    endpoint,
    keys: { p256dh, auth },
    streakDays,
    streakLastDateStr: typeof streakLastDateStr === 'string' ? streakLastDateStr : undefined,
    isShabbatObserver: isShabbatObserver !== false,
    gender: gender === 'girl' || gender === 'boy' ? gender : undefined,
    reminderHour: isReminderHour(reminderHour) ? reminderHour : undefined,
    waitingHints: Array.isArray(waitingHints) ? waitingHints.filter(isReminderHint) : undefined,
    nextMissionHookHe:
      typeof nextMissionHookHe === 'string' && nextMissionHookHe.length <= MISSION_HOOK_MAX_LENGTH ? nextMissionHookHe : undefined,
    newPackId: isStoredPackId(newPackId) ? newPackId : undefined,
    updatedAt: typeof updatedAt === 'string' ? updatedAt : undefined,
  };
}

/**
 * The day's message: a new pack (synced, or one the app never saw) comes first, then a friend's
 * contest that waits for the learner's turn (it closes at midnight), else today's hint.
 */
function buildMessageFor(subscriber: ReminderSubscriber, kind: ReminderKind, today: string, hasContestWaiting: boolean): string {
  const newPackId = getReminderNewPackId(subscriber, today);
  const hints: ReminderHint[] = (subscriber.waitingHints ?? []).filter((hint) => hint !== 'new-pack');
  const hint: ReminderTopic | undefined = newPackId
    ? 'new-pack'
    : hasContestWaiting
      ? 'friend-contest'
      : pickReminderHint(hints, today);
  const newPackTitleHe = newPackId ? getPackTitleHe(newPackId) : undefined;
  return JSON.stringify(buildReminderMessage({ ...subscriber, hint, newPackTitleHe }, kind));
}

function statusOf(error: unknown): number | undefined {
  return typeof error === 'object' && error !== null && 'statusCode' in error
    ? Number((error as { statusCode: unknown }).statusCode)
    : undefined;
}

/** True when a friend's contest waits for this learner's turn; a failed read only drops the hint. */
async function hasContestWaiting(admin: FirestoreAdmin, uid: string, nowMs: number): Promise<boolean> {
  try {
    const contests = await admin.queryArrayContainsFields(CONTESTS_COLLECTION, 'uids', uid);
    return contests.some((contest) => isContestWaitingFor(contest.fields, uid, nowMs));
  } catch (error) {
    console.error(`streak-reminder: could not read contests (${error instanceof AdminError ? error.status : 'unexpected'})`);
    return false;
  }
}

/** True when this learner was already reminded today (a second run of the same job). */
async function wasSentToday(admin: FirestoreAdmin, uid: string, dateStr: string): Promise<boolean> {
  return (await admin.getDocument(SENDS_COLLECTION, `${dateStr}_${uid}`)) !== null;
}

/** Records the push for the owner dashboard's effectiveness numbers; a failure here never stops the run. */
async function logSend(admin: FirestoreAdmin, uid: string, dateStr: string, kind: ReminderKind): Promise<void> {
  try {
    await admin.commit([{ collection: SENDS_COLLECTION, id: `${dateStr}_${uid}`, fields: { uid, dateStr, kind } }]);
  } catch (error) {
    console.error(`streak-reminder: could not log a send (${error instanceof AdminError ? error.status : 'unexpected'})`);
  }
}

/** Records a heartbeat for the owner dashboard's service-health flag; a failure here never fails the cron. */
async function recordHealth(
  admin: FirestoreAdmin,
  runAtMs: number,
  lastStatus: 'ok' | 'error',
  counts: { sent: number; removed: number; failed: number }
): Promise<void> {
  try {
    await admin.commit([
      {
        collection: HEALTH_COLLECTION,
        id: HEALTH_DOC_ID,
        fields: { lastRunAt: new Date(runAtMs).toISOString(), lastStatus, ...counts },
      },
    ]);
  } catch (error) {
    console.error(`streak-reminder: could not record health (${error instanceof AdminError ? error.status : 'unexpected'})`);
  }
}

function requestedHourOf(request: Request): number | undefined {
  try {
    const raw = new URL(request.url).searchParams.get('hour');
    if (raw === null) return undefined;
    const parsed = Number(raw);
    return isReminderHour(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export async function handleStreakReminderRequest(
  request: Request,
  env: Record<string, string | undefined>,
  { nowMs = Date.now, createAdmin = createFirestoreAdmin, sendPush = defaultSendPush }: StreakReminderDeps = {}
): Promise<Response> {
  const url = new URL(request.url, 'https://englishvibe.co.il');
  const unsubscribeToken = url.searchParams.get('unsubscribe');
  if (unsubscribeToken !== null) {
    return handleParentUnsubscribe(unsubscribeToken, env, nowMs, createAdmin);
  }
  if (url.searchParams.get('prefs') === 'parent') {
    return handleParentEmailPrefs(request, env, nowMs, createAdmin);
  }

  const secret = env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.get('authorization') ?? '', `Bearer ${secret}`)) {
    return jsonResponse(401, { error: 'Unauthorized' });
  }

  const account = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (url.searchParams.get('job') === 'parent-weekly') {
    if (!account) return jsonResponse(503, { error: 'Parent weekly email is not configured' });
    const resendConfig = readResendConfig(env);
    if (!resendConfig) return jsonResponse(200, { skipped: 'resend_not_configured' });

    const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
    const admin = createAdmin(account, projectId);
    const authAdmin = createAuthAdmin(account, projectId);
    const appOrigin = (env.APP_ORIGIN ?? 'https://englishvibe.co.il').replace(/\/+$/, '');
    const unsubscribeSecret = env.EMAIL_UNSUBSCRIBE_SECRET?.trim() || secret;
    const onlyUid = url.searchParams.get('onlyUid')?.trim() || undefined;

    const result = await runParentWeeklyEmails({
      admin,
      lookupAuthEmails: async (uids) => {
        const details = await authAdmin.lookupAccountDetails(uids);
        return new Map(Array.from(details.entries()).map(([uid, info]) => [uid, info.email]));
      },
      appOrigin,
      unsubscribeSecret,
      nowMs: nowMs(),
      sendEmail: (message) => sendResendEmail(resendConfig, message),
      onlyUid,
    });
    return jsonResponse(200, { ...result });
  }

  const publicKey = env.VITE_VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;
  const subject = env.VAPID_SUBJECT;
  if (!account || !publicKey || !privateKey || !subject) return jsonResponse(503, { error: 'Reminders are not configured' });
  const vapid = { subject, publicKey, privateKey };

  const admin = createAdmin(account, env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID);
  const today = getIsraelToday(nowMs());
  const israelHour = requestedHourOf(request) ?? getIsraelHour(nowMs());
  let sent = 0;
  let removed = 0;
  let failed = 0;

  try {
    const subscribers = (await admin.listDocuments(COLLECTION))
      .map(toSubscriber)
      .filter(
        (s): s is ReminderSubscriber & PushTarget => s !== null && isReminderHourNow(s, israelHour) && isReminderDue(s, today)
      );

    for (const subscriber of subscribers) {
      try {
        if (await wasSentToday(admin, subscriber.id, today)) continue;
        const kind = getReminderKind(subscriber, today);
        const isContestWaiting = await hasContestWaiting(admin, subscriber.id, nowMs());
        await sendPush(subscriber, buildMessageFor(subscriber, kind, today, isContestWaiting), vapid);
        sent += 1;
        await logSend(admin, subscriber.id, today, kind);
      } catch (error) {
        const status = statusOf(error);
        if (status !== undefined && GONE_STATUSES.includes(status)) {
          await admin.deleteDocument(COLLECTION, subscriber.id);
          removed += 1;
        } else {
          failed += 1;
          // Only the status is logged: never the endpoint or the keys.
          console.error(`streak-reminder: push failed (${status ?? 'unexpected'})`);
        }
      }
    }
  } catch (error) {
    // Only the failing step and status are logged: never the key or the token.
    console.error(`streak-reminder: could not read subscriptions (${error instanceof AdminError ? `${error.message}, status ${error.status}` : 'unexpected'})`);
    await recordHealth(admin, nowMs(), 'error', { sent, removed, failed });
    return jsonResponse(502, { error: 'Reminder run failed' });
  }

  await recordHealth(admin, nowMs(), 'ok', { sent, removed, failed });
  return jsonResponse(200, { sent, removed, failed });
}

export function GET(request: Request): Promise<Response> {
  return handleStreakReminderRequest(request, process.env);
}

export function POST(request: Request): Promise<Response> {
  return handleStreakReminderRequest(request, process.env);
}
