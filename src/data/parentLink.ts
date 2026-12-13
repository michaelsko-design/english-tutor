import { DEFAULT_PROFILE } from './defaultProfile';
import { USERNAME_EMAIL_DOMAIN } from '../utils/username';
import { addDays, daysBetween, parseDateStr, toLocalDateStr } from '../utils/dates';
import { currentExamPitch, getExamPitch, type ExamPitch } from './examPitch';
import { buildWeeklyReport } from './progressReport';
import { stripOwnerFields } from './activityLog';
import { ActivityLogEntry, DeckWordMastery, GradeId, LearnerGender, LearnerProfile, LearnerStats, ProficiencyTier } from '../types/learner';

/**
 * Pairing a parent with a learner. The learner makes a one-time parent code (`parentInvites/{code}`);
 * the parent, signed in with their own Google account, claims it, which creates
 * `parentLinks/{parentUid}_{childUid}`. A paired learner keeps a small report snapshot
 * (`reportSnapshots/{uid}`) the parent can read. Everything here is optional: the learner app
 * works the same with no parent.
 */

export const PARENT_PARAM = 'parent';
export const PARENT_CODE_LENGTH = 8;
/** Same letters as the friend codes: no 0/O, 1/I/L */
export const PARENT_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** A week (2 days until 2026-12-13): long enough for a forwarded code, short enough that an old one dies */
export const PARENT_CODE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The parent's email with most of it hidden (m***@gmail.com), so the learner can tell who is linked.
 * A parent username account has no real email: only its username's first letter shows (d***).
 */
export function maskParentEmail(email: string | null | undefined): string {
  const [local, domain] = (email ?? '').trim().split('@');
  if (!local || !domain) return '';
  if (domain === USERNAME_EMAIL_DOMAIN) return `${local.slice(0, 1)}***`;
  return `${local.slice(0, 1)}***@${domain}`;
}

/** The part of the profile the weekly report reads; nothing else leaves the learner's account. */
export interface ReportSnapshot {
  name: string;
  gender: LearnerGender;
  gradeId: GradeId;
  preferredTier: ProficiencyTier;
  isShabbatObserver: boolean;
  stats: Pick<
    LearnerStats,
    'level' | 'streakDays' | 'streakLastDateStr' | 'streakShieldsBought' | 'streakShieldsUsed' | 'totalActiveDays'
  >;
  missionProgress: Record<string, number>;
  activityLog: ActivityLogEntry[];
  /** The mastered Ministry deck words only (they count in the report); left out when there are none */
  deckWordMastery?: Record<string, DeckWordMastery>;
  /** A coming exam day and the count of school word lists, for the Pro checkout (data/examPitch.ts); left out when there are neither */
  exam?: ExamPitch;
  /** ISO time of the last publish */
  updatedAt: string;
}

/** The mastered deck words of the profile, keyed as on the profile; undefined when there are none */
function masteredDeckWordsOf(profile: LearnerProfile): Record<string, DeckWordMastery> | undefined {
  const mastered = Object.entries(profile.deckWordMastery ?? {}).filter(([, record]) => Boolean(record.masteredOn));
  return mastered.length > 0 ? Object.fromEntries(mastered) : undefined;
}

export interface ParentInvite {
  childUid: string;
  childName: string;
  childAvatar: string;
  /** Epoch milliseconds (the rules compare it with the server time) */
  expiresAtMs: number;
}

export interface ParentLink {
  parentUid: string;
  childUid: string;
  childName: string;
  childAvatar: string;
  /** The code that was claimed; the invite is deleted in the same write */
  inviteCode: string;
  /** ISO time */
  linkedAt: string;
  /** The parent's masked email, shown to the learner (missing on links made before it existed) */
  parentLabel?: string;
  /** ISO time of the parent's latest PIN reset, written by api/parent-reset-pin */
  pinResetAt?: string;
}

export function generateParentCode(randomBytes: (length: number) => Uint8Array = defaultRandomBytes): string {
  const alphabetSize = PARENT_CODE_ALPHABET.length;
  // Bytes at or above this limit are skipped so every letter is equally likely
  const limit = 256 - (256 % alphabetSize);
  let code = '';
  while (code.length < PARENT_CODE_LENGTH) {
    for (const byte of randomBytes(PARENT_CODE_LENGTH * 2)) {
      if (byte < limit && code.length < PARENT_CODE_LENGTH) code += PARENT_CODE_ALPHABET[byte % alphabetSize];
    }
  }
  return code;
}

function defaultRandomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

export function normalizeParentCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s-]/g, '');
}

export function isParentCode(code: string): boolean {
  return code.length === PARENT_CODE_LENGTH && [...code].every((ch) => PARENT_CODE_ALPHABET.includes(ch));
}

/** The code in `/?parent=CODE`, or null when it is missing or invalid (`/?parent` alone opens the portal). */
export function parseParentParam(search: string): string | null {
  const value = new URLSearchParams(search).get(PARENT_PARAM);
  if (!value) return null;
  const code = normalizeParentCode(value);
  return isParentCode(code) ? code : null;
}

/** `/?parent&signup=1` (the parents' landing page): the parent area opens on the sign-up */
export function isParentSignupRoute(search: string): boolean {
  const params = new URLSearchParams(search);
  return params.has(PARENT_PARAM) && params.get('signup') === '1';
}

/** Whether the address asks for the parent portal. */
export function isParentRoute(search: string): boolean {
  return new URLSearchParams(search).has(PARENT_PARAM);
}

export function buildParentUrl(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, '')}/?${PARENT_PARAM}=${encodeURIComponent(code)}`;
}

/** The parent portal without a code, for a parent who is already paired */
export function buildParentPortalUrl(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/?${PARENT_PARAM}`;
}

export function getInviteExpiry(now: Date): number {
  return now.getTime() + PARENT_CODE_DAYS * DAY_MS;
}

export function isInviteExpired(invite: Pick<ParentInvite, 'expiresAtMs'>, now: Date): boolean {
  return invite.expiresAtMs <= now.getTime();
}

/** The message a learner sends to a parent. The reader's gender is unknown, so only the sender's is used. */
export function buildParentMessageHe(childName: string, gender: LearnerGender, code: string, url: string): string {
  const asks = gender === 'girl' ? 'מבקשת' : 'מבקש';
  const name = childName.trim() || (gender === 'girl' ? 'הילדה שלך' : 'הילד שלך');
  return `${name} ${asks} שתצטרפו לאזור ההורים באפליקציית האנגלית: דוח שבועי של ההתקדמות, בלי לשאול.\nקוד ההורים: ${code}\n${url}`;
}

export function parentLinkId(parentUid: string, childUid: string): string {
  return `${parentUid}_${childUid}`;
}

export function buildReportSnapshot(profile: LearnerProfile, now: Date): ReportSnapshot {
  const deckWordMastery = masteredDeckWordsOf(profile);
  const exam = getExamPitch(profile, toLocalDateStr(now));
  const { level, streakDays, streakLastDateStr, streakShieldsBought, streakShieldsUsed, totalActiveDays } = profile.stats;
  return {
    name: profile.name,
    gender: profile.gender,
    gradeId: profile.gradeId,
    preferredTier: profile.preferredTier,
    isShabbatObserver: profile.isShabbatObserver ?? true,
    // Firestore rejects undefined, so absent numbers are left out
    stats: {
      level,
      streakDays,
      ...(streakLastDateStr ? { streakLastDateStr } : {}),
      ...(streakShieldsBought !== undefined ? { streakShieldsBought } : {}),
      ...(streakShieldsUsed !== undefined ? { streakShieldsUsed } : {}),
      ...(totalActiveDays !== undefined ? { totalActiveDays } : {}),
    },
    missionProgress: profile.missionProgress,
    activityLog: stripOwnerFields(profile.activityLog ?? []),
    ...(deckWordMastery ? { deckWordMastery } : {}),
    ...(exam ? { exam } : {}),
    updatedAt: now.toISOString(),
  };
}

/** A profile the report code can read, built from a snapshot. Everything outside the snapshot is a default. */
export function snapshotToProfile(snapshot: ReportSnapshot): LearnerProfile {
  return {
    ...DEFAULT_PROFILE,
    isOnboarded: true,
    name: snapshot.name,
    gender: snapshot.gender,
    gradeId: snapshot.gradeId,
    preferredTier: snapshot.preferredTier,
    isShabbatObserver: snapshot.isShabbatObserver,
    stats: { ...DEFAULT_PROFILE.stats, ...snapshot.stats },
    missionProgress: snapshot.missionProgress ?? {},
    activityLog: (snapshot.activityLog ?? []).map((entry) => ({
      ...entry,
      missionStars: entry.missionStars ?? {},
      firstCompletedIds: entry.firstCompletedIds ?? [],
    })),
    ...(snapshot.deckWordMastery ? { deckWordMastery: snapshot.deckWordMastery } : {}),
  };
}

/** The snapshot without its publish time, to tell whether anything changed since the last publish. */
export function snapshotContentKey(snapshot: ReportSnapshot): string {
  return JSON.stringify({ ...snapshot, updatedAt: '' });
}

/** A streak that skipped one day (a Shabbat, say) is still running; older than this it has ended. */
const STREAK_GRACE_DAYS = 2;

/** The few numbers a parent sees on a learner's card, without opening the weekly report. */
export interface ChildGlance {
  level: number;
  /** 0 when the streak has ended */
  streakDays: number;
  /** Days with practice since this week's Sunday */
  activeDaysThisWeek: number;
  /** Newly mastered words this week (3-star missions + mastered deck words) */
  newWordsThisWeek: number;
  /** Rounded minutes spent actively learning this week */
  activeMinutesThisWeek: number;
  /** Days since the last practice day; null when there is none yet */
  daysSinceActive: number | null;
  /** A coming exam or school lists, for the Pro checkout headline; null when there are neither */
  exam: ExamPitch | null;
}

export function buildChildGlance(snapshot: ReportSnapshot, todayStr: string): ChildGlance {
  const weekStart = addDays(todayStr, -parseDateStr(todayStr).getDay());
  const practiced = snapshot.activityLog.filter((entry) => entry.sessions > 0 || entry.voiceWords > 0).map((entry) => entry.dateStr);
  const weekEntries = snapshot.activityLog.filter((entry) => entry.dateStr >= weekStart && entry.dateStr <= todayStr);
  const activeSecondsThisWeek = weekEntries.reduce((sum, entry) => sum + (entry.activeSeconds || 0), 0);
  const newWordsThisWeek = buildWeeklyReport(snapshotToProfile(snapshot), weekStart, todayStr).newMasteredWords.length;
  const lastDay = practiced.reduce<string | null>((latest, day) => (latest === null || day > latest ? day : latest), null);
  const { streakDays, streakLastDateStr, level } = snapshot.stats;
  const isStreakRunning = Boolean(streakLastDateStr) && daysBetween(streakLastDateStr as string, todayStr) <= STREAK_GRACE_DAYS;
  return {
    level,
    streakDays: isStreakRunning ? streakDays : 0,
    activeDaysThisWeek: new Set(practiced.filter((day) => day >= weekStart && day <= todayStr)).size,
    newWordsThisWeek,
    activeMinutesThisWeek: Math.round(activeSecondsThisWeek / 60),
    daysSinceActive: lastDay === null ? null : Math.max(0, daysBetween(lastDay, todayStr)),
    exam: currentExamPitch(snapshot.exam, todayStr),
  };
}

/** Fired on `window` when the learner's list of paired parents may have changed. */
export const PARENTS_CHANGED_EVENT = 'english_tutor_parents_changed';
