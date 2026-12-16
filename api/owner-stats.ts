/**
 * GET /api/owner-stats: the numbers behind the owner dashboard (`?owner`). Only the owner's Google
 * account may call it (`OWNER_UID`, the uid of that account); the answer holds aggregates only, plus
 * the open Grow tasks (`gatewayTasks`: the payer's name and phone, so the owner can find them in Grow).
 * `?view=users` answers the owner's users table instead (`_lib/ownerUsers.ts`: username, name, gender, age,
 * sign-up tag and campaign per learner).
 * PATCH {taskId} marks a Grow task done (`_lib/ownerGatewayTasks.ts`).
 * The same account can still be a parent: this adds a second route, it changes nothing for parents.
 */
import { handleFunnelRequest } from './_lib/funnelCounter.js';
import { handleGatewayTaskDone, listOpenGatewayTasks } from './_lib/ownerGatewayTasks.js';
import { createFirestoreAdmin } from './_lib/firestoreAdmin.js';
import { computeConversionFunnel } from './_lib/conversionFunnel.js';
import { AdminError, createAuthAdmin, type AccountsInfo, type AuthAccountDetails } from './_lib/googleAdmin.js';
import { LEARNER_USER_FIELDS, SIGNUP_USER_FIELDS, buildOwnerUserRows } from './_lib/ownerUsers.js';
import { authenticateOwner } from './_lib/ownerRequest.js';
import { errorResponse, jsonResponse, type ParentRequestDeps } from './_lib/parentRequest.js';
import {
  computeUsageStats,
  readAllowedRows,
  readAnalyticsRows,
  readClientErrorRows,
  readFeedbackRows,
  readFunnelRows,
  readMissionStruggleRows,
} from './_lib/usageStats.js';
import { MARKETING_SOURCES } from '../src/config/marketingSources.js';
import { FUNNEL_EVENTS, FUNNEL_SOURCE_EVENTS, funnelSourceKey } from '../src/services/analytics/events.js';
import { PUBLIC_LAUNCH_DAY } from '../src/config/appInfo.js';
import {
  computeOwnerStats,
  israelDateStr,
  preLaunchUids,
  proChildUidsFrom,
  withoutTestUsers,
  type LearnerRow,
  type OwnerCohort,
} from './_lib/ownerStats.js';

const LEARNER_FIELDS = ['gradeId', 'isOnboarded', 'activityLog'] as const;

export interface OwnerStatsDeps extends ParentRequestDeps {
  nowMs?: () => number;
  createAdmin?: typeof createFirestoreAdmin;
  findAnonymousUids?: (uids: string[]) => Promise<Set<string>>;
  /** Guests and account creation dates in one Auth lookup; replaces `findAnonymousUids` when given */
  lookupAccounts?: (uids: string[]) => Promise<AccountsInfo>;
  /** Email, creation and last sign-in per account, for the users table (`?view=users`) */
  lookupAccountDetails?: (uids: string[]) => Promise<Map<string, AuthAccountDetails>>;
}

/** The pre-account counters per source tag, e.g. `signup_done__wa_family` */
const FUNNEL_SOURCE_FIELDS = FUNNEL_SOURCE_EVENTS.flatMap((event) => MARKETING_SOURCES.map((src) => funnelSourceKey(event, src)));

/** `?view=users` answers the users table instead of the numbers */
function isUsersView(request: Request): boolean {
  try {
    return new URL(request.url).searchParams.get('view') === 'users';
  } catch {
    return false;
  }
}

/** `?cohort=launch` shows only accounts created on or after the launch day; anything else shows everyone */
function cohortOf(request: Request): OwnerCohort {
  try {
    return new URL(request.url).searchParams.get('cohort') === 'launch' ? 'launch' : 'all';
  } catch {
    return 'all';
  }
}

export async function handleOwnerStatsRequest(
  request: Request,
  env: Record<string, string | undefined>,
  deps: OwnerStatsDeps = {}
): Promise<Response> {
  const owner = await authenticateOwner(request, env, deps);
  if (owner instanceof Response) return owner;
  const { account, projectId } = owner;

  const { fetchImpl = fetch, nowMs = Date.now, createAdmin = createFirestoreAdmin } = deps;
  const { findAnonymousUids } = deps;
  const lookupAccounts =
    deps.lookupAccounts ??
    (findAnonymousUids
      ? async (uids: string[]): Promise<AccountsInfo> => ({ anonymousUids: await findAnonymousUids(uids), createdMsByUid: new Map() })
      : (uids: string[]) => createAuthAdmin(account, projectId, { fetchImpl }).lookupAccounts(uids));

  try {
    const admin = createAdmin(account, projectId, { fetchImpl });
    if (isUsersView(request)) {
      const lookupDetails =
        deps.lookupAccountDetails ?? ((uids: string[]) => createAuthAdmin(account, projectId, { fetchImpl }).lookupAccountDetails(uids));
      const [testRows, learnerRows, signupRows] = await Promise.all([
        admin.listFieldsOf('testUsers', ['label']),
        admin.listFieldsOf('learners', LEARNER_USER_FIELDS),
        admin.listFieldsOf('signups', SIGNUP_USER_FIELDS),
      ]);
      const testUids = new Set(testRows.map((row) => row.id));
      const accounts = await lookupDetails(learnerRows.filter((row) => !testUids.has(row.id)).map((row) => row.id));
      const users = buildOwnerUserRows(learnerRows, signupRows, accounts, testUids);
      return jsonResponse(200, { users, generatedAt: new Date(nowMs()).toISOString() });
    }
    const now = new Date(nowMs());
    // The owner's list of test accounts: every source below is read through it, so only real users are counted
    const listedTestUids = new Set((await admin.listFieldsOf('testUsers', ['label'])).map((row) => row.id));
    const uidOf = (row: { id: string }) => [row.id];
    const realLearners: LearnerRow[] = withoutTestUsers(await admin.listFieldsOf('learners', LEARNER_FIELDS), listedTestUids, uidOf);
    const { anonymousUids, createdMsByUid } = await lookupAccounts(realLearners.map((row) => row.id));
    // The launch view also leaves out accounts from before the launch day (the early testers), everywhere below
    const cohort = cohortOf(request);
    const preLaunch = cohort === 'launch' ? preLaunchUids(realLearners.map((row) => row.id), createdMsByUid, PUBLIC_LAUNCH_DAY) : new Set<string>();
    const testUids = new Set([...listedTestUids, ...preLaunch]);
    const learners = withoutTestUsers(realLearners, preLaunch, uidOf);
    const entitlements = withoutTestUsers(await admin.listFieldsOf('entitlements', ['status', 'periodEnd', 'source']), testUids, uidOf);
    const [links, parentDocs, sends, subscriptions, analyticsDocs, errorDocs, allowedDocs, feedbackDocs, missionDocs, funnelDocs, signupDocs, checkoutDocs, planDocs, reminderHealthDoc] = await Promise.all([
      admin.listFieldsOf('parentLinks', ['parentUid', 'childUid', 'linkedAt']),
      admin.listFieldsOf('parents', ['createdAt']),
      admin.listFieldsOf('reminderSends', ['uid', 'dateStr', 'kind']),
      admin.listFieldsOf('pushSubscriptions', ['streakDays']),
      admin.listFieldsOf('analyticsDaily', ['uid', 'day', 'counts', 'device']),
      admin.listFieldsOf('clientErrors', ['day', 'message', 'source', 'count', 'device']),
      admin.listFieldsOf('allowed', ['label', 'cohort']),
      admin.listFieldsOf('feedback', ['uid', 'day', 'kind', 'text', 'gradeId', 'appVersion', 'testerLabel']),
      admin.listFieldsOf('missionStruggle', ['uid', 'day', 'missionId', 'tier', 'starts', 'abandons']),
      admin.listFieldsOf('funnelDaily', [...FUNNEL_EVENTS, ...FUNNEL_SOURCE_FIELDS]),
      admin.listFieldsOf('signups', ['src', 'campaign']),
      admin.listFieldsOf('checkouts', ['parentUid', 'childUids', 'status']),
      admin.listFieldsOf('subscriptions', ['payerParentUid', 'childUids', 'status', 'periodEnd', 'createdAt']),
      admin.getDocument('config', 'reminderHealth'),
    ]);
    const todayStr = israelDateStr(now);
    // The pre-account counters are per day, not per person: the launch view keeps the days from the launch on
    const funnelRows = cohort === 'launch' ? funnelDocs.filter((row) => row.id >= PUBLIC_LAUNCH_DAY) : funnelDocs;
    const allowedRows = readAllowedRows(withoutTestUsers(allowedDocs, testUids, uidOf));
    const analyticsRows = readAnalyticsRows(withoutTestUsers(analyticsDocs, testUids, ({ fields }) => [String(fields.uid)]));
    const parentLinks = withoutTestUsers(links, testUids, ({ fields }) => [String(fields.parentUid), String(fields.childUid)]).flatMap(({ fields }) =>
      typeof fields.parentUid === 'string' && typeof fields.childUid === 'string'
        ? [
            {
              parentUid: fields.parentUid,
              childUid: fields.childUid,
              ...(typeof fields.linkedAt === 'string' ? { linkedAt: fields.linkedAt } : {}),
            },
          ]
        : []
    );
    const parentAccounts = withoutTestUsers(parentDocs, listedTestUids, uidOf).flatMap((row) => {
      const createdAt = typeof row.fields.createdAt === 'string' ? row.fields.createdAt : undefined;
      if (cohort === 'launch' && createdAt) {
        const parsed = new Date(createdAt);
        if (!Number.isNaN(parsed.getTime()) && israelDateStr(parsed) < PUBLIC_LAUNCH_DAY) return [];
      }
      return [{ uid: row.id, ...(createdAt ? { createdAt } : {}) }];
    });
    const visibleSignups = withoutTestUsers(signupDocs, testUids, uidOf);
    const parentCreatedChildren = visibleSignups.flatMap((row) =>
      row.fields.src === 'parent' ? [{ childUid: row.id, createdMs: createdMsByUid.get(row.id) }] : []
    );
    const childUidsOf = (fields: Record<string, unknown>): string[] => (Array.isArray(fields.childUids) ? fields.childUids.map(String) : []);
    const conversion = computeConversionFunnel({
      learners,
      anonymousUids,
      createdMsByUid,
      signups: visibleSignups,
      analytics: analyticsRows,
      parentLinks,
      checkouts: withoutTestUsers(checkoutDocs, testUids, ({ fields }) => [String(fields.parentUid), ...childUidsOf(fields)]),
      subscriptions: withoutTestUsers(planDocs, testUids, ({ fields }) => [String(fields.payerParentUid), ...childUidsOf(fields)]),
      entitlements,
      funnelDocs: funnelRows,
      todayStr,
      nowMs: now.getTime(),
    });
    const usage = computeUsageStats(
      analyticsRows,
      readClientErrorRows(errorDocs),
      todayStr,
      allowedRows,
      readFeedbackRows(feedbackDocs, allowedRows),
      readMissionStruggleRows(withoutTestUsers(missionDocs, testUids, ({ fields }) => [String(fields.uid)])),
      readFunnelRows(funnelRows)
    );
    const stats = computeOwnerStats({
      excludedTestUsers: listedTestUids.size,
      parentLinks,
      parentAccounts,
      parentCreatedChildren,
      reminderSends: withoutTestUsers(sends, testUids, ({ fields }) => [String(fields.uid)]).flatMap(({ fields }) =>
        typeof fields.uid === 'string' && typeof fields.dateStr === 'string' && (fields.kind === 'streak' || fields.kind === 'comeback')
          ? [{ uid: fields.uid, dateStr: fields.dateStr, kind: fields.kind }]
          : []
      ),
      reminderSubscribers: withoutTestUsers(subscriptions, testUids, uidOf).length,
      reminderHealth: reminderHealthDoc?.fields ?? null,
      learners,
      anonymousUids,
      proChildUids: proChildUidsFrom(entitlements, now.getTime()),
      createdMsByUid,
      entitlements,
      todayStr: israelDateStr(now),
      now,
    });
    return jsonResponse(200, { ...stats, cohort, excludedPreLaunch: preLaunch.size, usage, conversion, gatewayTasks: await listOpenGatewayTasks(admin) });
  } catch (error) {
    // Only a status is logged: never ids, tokens or keys
    console.error(`owner-stats: failed (${error instanceof AdminError ? error.status : 'unexpected'})`);
    return errorResponse(502, 'Could not load the stats');
  }
}

export function GET(request: Request): Promise<Response> {
  return handleOwnerStatsRequest(request, process.env);
}

/** Marks a Grow task done (owner only) */
export function PATCH(request: Request): Promise<Response> {
  return handleGatewayTaskDone(request, process.env);
}

/** The anonymous sign-up counter (src/services/analytics/funnel.ts); it shares this file to stay within the function limit */
export function POST(request: Request): Promise<Response> {
  return handleFunnelRequest(request, process.env);
}
