/**
 * The owner dashboard's numbers: aggregates only, so nothing here can name a learner. The learner
 * list comes from `learners/{uid}` with a field mask (grade, dates, activity log).
 */

import type { ConversionStats } from './conversionFunnel.js';
import type { GatewayTask } from './gatewayTasks.js';
import type { UsageStats } from './usageStats.js';

export const OWNER_STATS_DAYS = 14;
const AVERAGE_WINDOW_DAYS = 28;
/** 26 hours covers the 17h overnight gap (18:00–11:00 UTC crons) plus Hobby jitter and DST. */
export const REMINDER_HEALTH_MAX_AGE_MS = 26 * 60 * 60 * 1000;

export interface LearnerRow {
  id: string;
  fields: Record<string, unknown>;
}

export interface GradeStats {
  gradeId: string;
  users: number;
  proUsers: number;
  /** Missions per active user over the last 7 days */
  missionsPerActiveUser7d: number;
}

export interface DailyStats {
  dateStr: string;
  activeUsers: number;
  missions: number;
  activeMinutes: number;
  /** Registered learner sign-ups on this day (Israel calendar), when creation timestamps are supplied */
  signups?: number;
}

export interface OwnerStats {
  generatedAt: string;
  totals: { registered: number; guests: number; pro: number; onboarded: number };
  active: { last1d: number; last7d: number; last30d: number };
  averages: {
    windowDays: number;
    /** Missions finished per user per active day */
    missionsPerActiveDay: number;
    /** Minutes of active use per user per active day; null until some time is tracked */
    minutesPerActiveDay: number | null;
    /** Share of active user-days that carry tracked time */
    trackedShare: number;
  };
  byGrade: GradeStats[];
  daily: DailyStats[];
  parents: ParentStats;
  reminders: ReminderStats;
  /** Product analytics (funnel, retention, errors); absent until the owner API adds it */
  usage?: UsageStats;
  /** The conversion funnel and the success gates (`conversionFunnel.ts`); absent from older answers */
  conversion?: ConversionStats;
  /** Test accounts on the owner's list, left out of every number above */
  excludedTestUsers: number;
  /** Which learners the numbers cover: everyone, or only accounts created on or after the launch day */
  cohort?: OwnerCohort;
  /** In the launch view: accounts created before the launch day (the early testers), left out */
  excludedPreLaunch?: number;
  /** Open Grow tasks the owner does by hand (`gatewayTasks.ts`); absent from older answers */
  gatewayTasks?: GatewayTask[];
  /** Registered learner sign-up counts for today, last 7 days, and the prior 7 days */
  signups?: { today: number; last7d: number; prev7d: number };
  /** Breakdown of currently live Pro entitlements by source and billing state */
  proBreakdown?: { paid: number; trial: number; comp: number; pastDue: number; canceling: number };
}

export interface ParentDailyStats {
  dateStr: string;
  parentsCreated: number;
  childrenCreatedByParents: number;
  linksCreated: number;
}

export interface ParentStats {
  /** Total parent accounts (`parents/{uid}`) */
  total?: number;
  /** Parent accounts created in the last 7 days (including today) */
  createdLast7d?: number;
  /** Parent accounts that linked at least one child */
  withChildren: number;
  /** Parent accounts with 0 linked children yet */
  withoutChildren?: number;
  links: number;
  /** Linked children per parent account (0 with no parents) */
  avgKidsPerParent: number;
  /** Child accounts created directly by a parent (`signups.src === 'parent'`) */
  childrenCreatedByParents?: number;
  /** Linked children who were not created by a parent (linked via parent code) */
  childrenLinkedByCode?: number;
  /** 14-day daily breakdown (same window as `daily`) */
  daily?: ParentDailyStats[];
}

export interface ParentAccountRow {
  uid: string;
  /** ISO timestamp from `parents/{uid}.createdAt`, when present */
  createdAt?: string;
}

export interface ParentCreatedChildRow {
  childUid: string;
  /** Epoch ms from Auth `createdMsByUid` */
  createdMs?: number;
}

export interface ReminderKindStats {
  sent: number;
  practised: number;
}

export type ReminderHealthStatus = 'healthy' | 'degraded' | 'unhealthy';

export interface ReminderHealth {
  status: ReminderHealthStatus;
  lastRunAt: string | null;
  lastStatus: 'ok' | 'error' | null;
  lastRunSent: number;
  lastRunFailed: number;
}

export interface ReminderHealthDoc {
  lastRunAt?: unknown;
  lastStatus?: unknown;
  sent?: unknown;
  failed?: unknown;
}

export interface ReminderStats {
  /** Learners with reminders switched on */
  subscribers: number;
  windowDays: number;
  sent: number;
  /** Reminders after which the learner finished a mission the same day */
  practised: number;
  /** practised / sent, null until a reminder was sent */
  conversionRate: number | null;
  byKind: { streak: ReminderKindStats; comeback: ReminderKindStats };
  daily: Array<{ dateStr: string } & ReminderKindStats>;
  /** Heartbeat of `/api/streak-reminder`; absent from older answers */
  health?: ReminderHealth;
}

/** One parent↔child link (`parentLinks`) and one logged push (`reminderSends`) */
export interface ParentLinkRow {
  parentUid: string;
  childUid: string;
  /** ISO timestamp from `parentLinks/{id}.linkedAt`, when present */
  linkedAt?: string;
}

export interface ReminderSendRow {
  uid: string;
  dateStr: string;
  kind: 'streak' | 'comeback';
}

interface LogDay {
  dateStr: string;
  sessions: number;
  activeSeconds: number;
}

export interface OwnerStatsInput {
  learners: LearnerRow[];
  anonymousUids: ReadonlySet<string>;
  proChildUids: ReadonlySet<string>;
  /** Today in the learners' calendar (Israel), YYYY-MM-DD */
  todayStr: string;
  now: Date;
  parentLinks?: readonly ParentLinkRow[];
  parentAccounts?: readonly ParentAccountRow[];
  parentCreatedChildren?: readonly ParentCreatedChildRow[];
  reminderSends?: readonly ReminderSendRow[];
  reminderSubscribers?: number;
  reminderHealth?: ReminderHealthDoc | null;
  /** How many listed test accounts were left out of the rows above (shown on the dashboard) */
  excludedTestUsers?: number;
  /** Account creation timestamps by uid (ms since epoch), used for daily sign-up metrics */
  createdMsByUid?: ReadonlyMap<string, number>;
  /** Entitlement documents used to compute Pro breakdown by source and billing status */
  entitlements?: ReadonlyArray<{ id: string; fields: Record<string, unknown> }>;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const asNumber = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Today's date in Israel, where the learners' days are counted. */
export function israelDateStr(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now);
}

function readLog(value: unknown): LogDay[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): LogDay[] => {
    if (!entry || typeof entry !== 'object') return [];
    const { dateStr, sessions, activeSeconds } = entry as Record<string, unknown>;
    if (typeof dateStr !== 'string' || !DATE_RE.test(dateStr)) return [];
    return [{ dateStr, sessions: asNumber(sessions), activeSeconds: asNumber(activeSeconds) }];
  });
}

const round1 = (value: number): number => Math.round(value * 10) / 10;
const isActiveDay = (day: LogDay): boolean => day.sessions > 0 || day.activeSeconds > 0;

function isoToIsraelDateStr(iso: string | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : israelDateStr(parsed);
}

function computeParentStats(
  links: readonly ParentLinkRow[],
  parentAccounts: readonly ParentAccountRow[] | undefined,
  parentCreatedChildren: readonly ParentCreatedChildRow[] | undefined,
  dailyStart: string,
  todayStr: string
): ParentStats {
  const dailyMap = new Map<string, Omit<ParentDailyStats, 'dateStr'>>();
  for (let i = 0; i < OWNER_STATS_DAYS; i += 1) {
    dailyMap.set(addDaysToDateStr(dailyStart, i), { parentsCreated: 0, childrenCreatedByParents: 0, linksCreated: 0 });
  }
  const cutoff7d = addDaysToDateStr(todayStr, -6);

  const kidsByParent = new Map<string, Set<string>>();
  const linkedAtDayByChild = new Map<string, string>();
  const linkedChildUids = new Set<string>();
  for (const { parentUid, childUid, linkedAt } of links) {
    kidsByParent.set(parentUid, (kidsByParent.get(parentUid) ?? new Set<string>()).add(childUid));
    linkedChildUids.add(childUid);
    const linkDay = isoToIsraelDateStr(linkedAt);
    if (linkDay) {
      if (!linkedAtDayByChild.has(childUid)) linkedAtDayByChild.set(childUid, linkDay);
      const bucket = dailyMap.get(linkDay);
      if (bucket && linkDay <= todayStr) bucket.linksCreated += 1;
    }
  }
  const linkCount = [...kidsByParent.values()].reduce((sum, kids) => sum + kids.size, 0);

  let createdLast7d = 0;
  for (const parent of parentAccounts ?? []) {
    const day = isoToIsraelDateStr(parent.createdAt);
    if (!day || day > todayStr) continue;
    if (day >= cutoff7d) createdLast7d += 1;
    const bucket = dailyMap.get(day);
    if (bucket) bucket.parentsCreated += 1;
  }

  const parentCreatedSet = new Set<string>();
  for (const child of parentCreatedChildren ?? []) {
    if (parentCreatedSet.has(child.childUid)) continue;
    parentCreatedSet.add(child.childUid);
    const day =
      typeof child.createdMs === 'number'
        ? israelDateStr(new Date(child.createdMs))
        : (linkedAtDayByChild.get(child.childUid) ?? null);
    const bucket = day && day <= todayStr ? dailyMap.get(day) : undefined;
    if (bucket) bucket.childrenCreatedByParents += 1;
  }

  const total = parentAccounts ? parentAccounts.length : kidsByParent.size;
  const withChildren = kidsByParent.size;
  const childrenLinkedByCode = [...linkedChildUids].filter((uid) => !parentCreatedSet.has(uid)).length;

  return {
    total,
    createdLast7d,
    withChildren,
    withoutChildren: Math.max(0, total - withChildren),
    links: linkCount,
    avgKidsPerParent: withChildren ? Math.round((linkCount / withChildren) * 100) / 100 : 0,
    childrenCreatedByParents: parentCreatedSet.size,
    childrenLinkedByCode,
    daily: [...dailyMap.entries()].map(([dateStr, d]) => ({ dateStr, ...d })),
  };
}

export function computeReminderHealth(doc: ReminderHealthDoc | null | undefined, nowMs: number): ReminderHealth {
  const rawLastRunAt = typeof doc?.lastRunAt === 'string' ? doc.lastRunAt : null;
  const lastRunMs = rawLastRunAt ? Date.parse(rawLastRunAt) : NaN;
  const hasValidTime = Number.isFinite(lastRunMs);
  const lastRunAt = hasValidTime ? rawLastRunAt : null;
  const lastStatus: 'ok' | 'error' | null = doc?.lastStatus === 'ok' || doc?.lastStatus === 'error' ? doc.lastStatus : null;
  const lastRunSent = asNumber(doc?.sent);
  const lastRunFailed = asNumber(doc?.failed);

  let status: ReminderHealthStatus;
  if (!hasValidTime || nowMs - lastRunMs > REMINDER_HEALTH_MAX_AGE_MS || lastStatus !== 'ok') {
    status = 'unhealthy';
  } else if (lastRunFailed > 0) {
    status = 'degraded';
  } else {
    status = 'healthy';
  }

  return { status, lastRunAt, lastStatus, lastRunSent, lastRunFailed };
}

/** A reminder worked when the learner finished a mission on the day it was sent (it only goes to those who had not practised yet). */
function computeReminderStats(
  sends: readonly ReminderSendRow[],
  practisedDays: ReadonlyMap<string, ReadonlySet<string>>,
  subscribers: number,
  dailyStart: string,
  todayStr: string,
  health: ReminderHealth
): ReminderStats {
  const byKind = { streak: { sent: 0, practised: 0 }, comeback: { sent: 0, practised: 0 } };
  const dayMap = new Map<string, ReminderKindStats>();
  for (let i = 0; i < OWNER_STATS_DAYS; i += 1) dayMap.set(addDaysToDateStr(dailyStart, i), { sent: 0, practised: 0 });
  for (const send of sends) {
    const day = dayMap.get(send.dateStr);
    if (!day || send.dateStr > todayStr) continue;
    const didPractise = practisedDays.get(send.uid)?.has(send.dateStr) === true;
    const kind = send.kind === 'streak' ? byKind.streak : byKind.comeback;
    for (const bucket of [kind, day]) {
      bucket.sent += 1;
      if (didPractise) bucket.practised += 1;
    }
  }
  const sent = byKind.streak.sent + byKind.comeback.sent;
  const practised = byKind.streak.practised + byKind.comeback.practised;
  return {
    subscribers,
    windowDays: OWNER_STATS_DAYS,
    sent,
    practised,
    conversionRate: sent ? Math.round((practised / sent) * 100) / 100 : null,
    byKind,
    daily: [...dayMap.entries()].map(([dateStr, d]) => ({ dateStr, ...d })),
    health,
  };
}

function computeProBreakdown(
  entitlements: ReadonlyArray<{ id: string; fields: Record<string, unknown> }>,
  realUids: ReadonlySet<string>,
  nowMs: number
): NonNullable<OwnerStats['proBreakdown']> {
  let paid = 0;
  let trial = 0;
  let comp = 0;
  let pastDue = 0;
  let canceling = 0;
  for (const { id, fields } of entitlements) {
    if (!realUids.has(id)) continue;
    const { status, periodEnd, source } = fields;
    const isLive = typeof periodEnd === 'number' && periodEnd > nowMs;
    const active = status === 'active' || status === 'past_due' || (status === 'canceled' && isLive);
    if (!active) continue;
    if (source === 'trial') trial += 1;
    else if (source === 'comp') comp += 1;
    else paid += 1;
    if (status === 'past_due') pastDue += 1;
    if (status === 'canceled' && isLive) canceling += 1;
  }
  return { paid, trial, comp, pastDue, canceling };
}

export function computeOwnerStats({
  learners,
  anonymousUids,
  proChildUids,
  todayStr,
  now,
  parentLinks = [],
  parentAccounts,
  parentCreatedChildren,
  reminderSends = [],
  reminderSubscribers = 0,
  reminderHealth = null,
  excludedTestUsers = 0,
  createdMsByUid,
  entitlements,
}: OwnerStatsInput): OwnerStats {
  const real = learners.filter((row) => !anonymousUids.has(row.id));
  const realUids = new Set(real.map((row) => row.id));
  const windowStart = addDaysToDateStr(todayStr, -(AVERAGE_WINDOW_DAYS - 1));
  const dailyStart = addDaysToDateStr(todayStr, -(OWNER_STATS_DAYS - 1));
  const cutoff = (days: number) => addDaysToDateStr(todayStr, -(days - 1));

  const dailyMap = new Map<string, { users: number; missions: number; seconds: number; signups: number }>();
  for (let i = 0; i < OWNER_STATS_DAYS; i += 1) dailyMap.set(addDaysToDateStr(dailyStart, i), { users: 0, missions: 0, seconds: 0, signups: 0 });

  const active = { last1d: 0, last7d: 0, last30d: 0 };
  const gradeMap = new Map<string, { users: number; proUsers: number; activeUsers7d: number; missions7d: number }>();
  let userDays = 0;
  let missionTotal = 0;
  let trackedUserDays = 0;
  let trackedSeconds = 0;
  let onboarded = 0;
  let pro = 0;
  const missionDays = new Map<string, Set<string>>();

  for (const row of real) {
    const gradeId = typeof row.fields.gradeId === 'string' ? row.fields.gradeId : 'unknown';
    const isPro = proChildUids.has(row.id);
    if (isPro) pro += 1;
    if (row.fields.isOnboarded === true) onboarded += 1;
    const grade = gradeMap.get(gradeId) ?? { users: 0, proUsers: 0, activeUsers7d: 0, missions7d: 0 };
    grade.users += 1;
    if (isPro) grade.proUsers += 1;

    const log = readLog(row.fields.activityLog).filter((day) => day.dateStr <= todayStr);
    const activeDays = log.filter(isActiveDay);
    const latest = activeDays.reduce((max, day) => (day.dateStr > max ? day.dateStr : max), '');
    if (latest >= cutoff(1)) active.last1d += 1;
    if (latest >= cutoff(7)) active.last7d += 1;
    if (latest >= cutoff(30)) active.last30d += 1;

    missionDays.set(row.id, new Set(activeDays.filter((day) => day.sessions > 0).map((day) => day.dateStr)));
    let missions7d = 0;
    for (const day of activeDays) {
      if (day.dateStr >= cutoff(7)) missions7d += day.sessions;
      const bucket = dailyMap.get(day.dateStr);
      if (bucket) {
        bucket.users += 1;
        bucket.missions += day.sessions;
        bucket.seconds += day.activeSeconds;
      }
      if (day.dateStr < windowStart) continue;
      userDays += 1;
      missionTotal += day.sessions;
      if (day.activeSeconds > 0) {
        trackedUserDays += 1;
        trackedSeconds += day.activeSeconds;
      }
    }
    if (latest >= cutoff(7)) {
      grade.activeUsers7d += 1;
      grade.missions7d += missions7d;
    }
    gradeMap.set(gradeId, grade);
  }

  const byGrade = [...gradeMap.entries()]
    .map(([gradeId, g]) => ({
      gradeId,
      users: g.users,
      proUsers: g.proUsers,
      missionsPerActiveUser7d: g.activeUsers7d ? round1(g.missions7d / g.activeUsers7d) : 0,
    }))
    .sort((a, b) => gradeOrder(a.gradeId) - gradeOrder(b.gradeId));

  let signupsSummary: OwnerStats['signups'];
  if (createdMsByUid) {
    const start7d = cutoff(7);
    const start14d = cutoff(14);
    let today = 0;
    let last7d = 0;
    let prev7d = 0;
    for (const row of real) {
      const createdMs = createdMsByUid.get(row.id);
      if (typeof createdMs !== 'number') continue;
      const day = israelDateStr(new Date(createdMs));
      if (day > todayStr) continue;
      if (day === todayStr) today += 1;
      if (day >= start7d) last7d += 1;
      else if (day >= start14d) prev7d += 1;
      const bucket = dailyMap.get(day);
      if (bucket) bucket.signups += 1;
    }
    signupsSummary = { today, last7d, prev7d };
  }

  const daily = [...dailyMap.entries()].map(([dateStr, d]) => ({
    dateStr,
    activeUsers: d.users,
    missions: d.missions,
    activeMinutes: Math.round(d.seconds / 60),
    ...(createdMsByUid ? { signups: d.signups } : {}),
  }));

  return {
    generatedAt: now.toISOString(),
    totals: { registered: real.length, guests: learners.length - real.length, pro, onboarded },
    active,
    averages: {
      windowDays: AVERAGE_WINDOW_DAYS,
      missionsPerActiveDay: userDays ? round1(missionTotal / userDays) : 0,
      minutesPerActiveDay: trackedUserDays ? round1(trackedSeconds / 60 / trackedUserDays) : null,
      trackedShare: userDays ? Math.round((trackedUserDays / userDays) * 100) / 100 : 0,
    },
    byGrade,
    daily,
    parents: computeParentStats(parentLinks, parentAccounts, parentCreatedChildren, dailyStart, todayStr),
    reminders: computeReminderStats(
      reminderSends,
      missionDays,
      reminderSubscribers,
      dailyStart,
      todayStr,
      computeReminderHealth(reminderHealth, now.getTime())
    ),
    excludedTestUsers,
    ...(signupsSummary ? { signups: signupsSummary } : {}),
    ...(entitlements ? { proBreakdown: computeProBreakdown(entitlements, realUids, now.getTime()) } : {}),
  };
}

/** The dashboard's two views: every real learner, or only those who joined on or after the launch day */
export type OwnerCohort = 'all' | 'launch';

/**
 * The uids whose account was created before `launchDay` (an Israel calendar day, YYYY-MM-DD).
 * An account with no known creation time is kept (not listed), so a failed lookup never hides a new user.
 */
export function preLaunchUids(
  uids: readonly string[],
  createdMsByUid: ReadonlyMap<string, number>,
  launchDay: string
): Set<string> {
  const before = new Set<string>();
  for (const uid of uids) {
    const createdMs = createdMsByUid.get(uid);
    if (typeof createdMs === 'number' && israelDateStr(new Date(createdMs)) < launchDay) before.add(uid);
  }
  return before;
}

/**
 * Drops the rows that belong to a listed test account (any uid `uidsOf` names for the row), so the
 * owner's numbers describe real users only. The caller passes everything it reads through this.
 */
export function withoutTestUsers<T>(
  rows: readonly T[],
  testUids: ReadonlySet<string>,
  uidsOf: (row: T) => readonly string[]
): T[] {
  if (testUids.size === 0) return [...rows];
  return rows.filter((row) => !uidsOf(row).some((uid) => testUids.has(uid)));
}

function gradeOrder(gradeId: string): number {
  const match = /^grade-(\d+)$/.exec(gradeId);
  return match ? Number(match[1]) : 99;
}

/** Entitlement documents that still give Pro: active or past due, or canceled but paid until `periodEnd`. */
export function proChildUidsFrom(
  entitlements: ReadonlyArray<{ id: string; fields: Record<string, unknown> }>,
  nowMs: number
): Set<string> {
  const uids = new Set<string>();
  for (const { id, fields } of entitlements) {
    const { status, periodEnd } = fields;
    const isLive = typeof periodEnd === 'number' && periodEnd > nowMs;
    if (status === 'active' || status === 'past_due' || (status === 'canceled' && isLive)) uids.add(id);
  }
  return uids;
}
