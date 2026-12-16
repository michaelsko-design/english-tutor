/**
 * Wednesday weekly parent email: pure informational progress summary & gentle practice suggestion
 * (no Pro/pricing/commercial pitch), on by default with one-click HMAC unsubscribe and Parent
 * Dashboard toggle. Zero quiet-week pause (sends weekly until the parent opts out).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FirestoreAdmin, PlainDocument } from './firestoreAdmin.js';
import type { ResendEmailMessage, ResendSendResult } from './resendEmail.js';
import { getIsraelToday } from './streakReminder.js';

export const PARENT_EMAIL_STATE_COLLECTION = 'parentEmailState';
const USERNAME_EMAIL_DOMAIN = '@peachnote.tutor.local';
const DEDUPE_DAYS = 5;
const WEEK_DAYS = 7;

export type ParentChildWeeklySummary =
  | { childName: string; kind: 'active'; gender?: 'girl' | 'boy'; activeDays: number; missionsCount: number; activeMinutes: number }
  | { childName: string; kind: 'quiet' }
  | { childName: string; kind: 'never_logged_in' };

export interface BuiltParentWeeklyEmail {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function daysBetweenDateStr(a: string, b: string): number {
  const msA = Date.parse(`${a}T00:00:00Z`);
  const msB = Date.parse(`${b}T00:00:00Z`);
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) return Infinity;
  return Math.round((msB - msA) / 86_400_000);
}

function computeHmac(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload, 'utf8').digest('base64url');
}

/** Signs `<parentUid>.<hmac>` for one-click email unsubscribe links. */
export function signUnsubscribeToken(parentUid: string, secret: string): string {
  const mac = computeHmac(parentUid, secret);
  return `${parentUid}.${mac}`;
}

/** Verifies an unsubscribe token and returns `parentUid`, or `null` if invalid/tampered. */
export function verifyUnsubscribeToken(token: string, secret: string): string | null {
  if (!secret || !token) return null;
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const uid = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!uid || !sig || /[^A-Za-z0-9_-]/.test(uid)) return null;
  const expected = computeHmac(uid, secret);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return null;
  return timingSafeEqual(a, b) ? uid : null;
}

interface RawActivityEntry {
  dateStr?: unknown;
  sessions?: unknown;
  activeSeconds?: unknown;
  firstCompletedIds?: unknown;
}

/** Summarizes a child's last 7 days from their `reportSnapshots` `activityLog` field. */
export function summarizeChildWeek(
  childName: string,
  snapshotFields: Record<string, unknown> | null,
  todayStr: string
): ParentChildWeeklySummary {
  if (!snapshotFields) return { childName, kind: 'never_logged_in' };

  const startStr = addDaysToDateStr(todayStr, -(WEEK_DAYS - 1));
  const rawLog = Array.isArray(snapshotFields.activityLog) ? (snapshotFields.activityLog as RawActivityEntry[]) : [];

  const activeDaySet = new Set<string>();
  let totalSeconds = 0;
  let totalMissions = 0;

  for (const entry of rawLog) {
    if (!entry || typeof entry !== 'object') continue;
    const dateStr = typeof entry.dateStr === 'string' ? entry.dateStr : '';
    if (!dateStr || dateStr < startStr || dateStr > todayStr) continue;
    const sessions = typeof entry.sessions === 'number' && entry.sessions > 0 ? entry.sessions : 0;
    const secs = typeof entry.activeSeconds === 'number' && entry.activeSeconds > 0 ? entry.activeSeconds : 0;
    const completed = Array.isArray(entry.firstCompletedIds) ? entry.firstCompletedIds.length : 0;
    if (sessions > 0 || secs > 0 || completed > 0) {
      activeDaySet.add(dateStr);
    }
    totalSeconds += secs;
    totalMissions += sessions;
  }

  if (activeDaySet.size === 0) {
    return { childName, kind: 'quiet' };
  }

  const gender = snapshotFields.gender === 'girl' || snapshotFields.gender === 'boy' ? snapshotFields.gender : undefined;

  return {
    childName,
    kind: 'active',
    ...(gender ? { gender } : {}),
    activeDays: activeDaySet.size,
    missionsCount: totalMissions,
    activeMinutes: Math.round(totalSeconds / 60),
  };
}

function formatNamesHe(names: readonly string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  const last = names[names.length - 1];
  const lastWithVav = /^[A-Za-z]/.test(last) ? `ו-${last}` : `ו${last}`;
  return `${names.slice(0, -1).join(', ')} ${lastWithVav}`;
}

function pickSubject(children: readonly ParentChildWeeklySummary[]): string {
  if (children.length > 1) {
    return `השבוע של ${formatNamesHe(children.map((c) => c.childName))} באנגלית 🌟`;
  }
  const child = children[0];
  if (!child) return 'עדכון שבועי מ-EnglishVibe';
  if (child.kind === 'active') return `השבוע של ${child.childName} באנגלית 🌟`;
  if (child.kind === 'quiet') return `יש ל${child.childName} הכתבה באנגלית השבוע? 📋`;
  return `החשבון של ${child.childName} מוכן ב-EnglishVibe — 5 דקות ניסיון השבוע`;
}

function formatActiveStats(child: Extract<ParentChildWeeklySummary, { kind: 'active' }>): {
  verb: string;
  daysPhrase: string;
  details: string;
} {
  const verb = child.gender === 'girl' ? 'תרגלה' : child.gender === 'boy' ? 'תרגל' : 'תרגל/ה';
  const daysPhrase = child.activeDays === 1 ? 'ביום אחד' : `ב-${child.activeDays} ימים`;
  const missionsLabel = child.missionsCount === 1 ? 'משימה אחת' : `${child.missionsCount} משימות`;
  const minutesPart = child.activeMinutes >= 2 ? `, כ-${child.activeMinutes} דקות` : '';
  return { verb, daysPhrase, details: `${missionsLabel}${minutesPart}` };
}

function renderChildHtml(child: ParentChildWeeklySummary, parentUrl: string, wordListsUrl: string): string {
  const name = escapeHtml(child.childName);
  if (child.kind === 'active') {
    const { verb, daysPhrase, details } = formatActiveStats(child);
    return `
      <div style="background:#FAF8F4;border:1px solid #E7E2D8;border-radius:16px;padding:16px;margin-bottom:14px;">
        <div style="font-size:16px;font-weight:800;color:#1C1917;margin-bottom:8px;">${name} 🌟</div>
        <p style="margin:0 0 10px 0;font-size:14px;line-height:1.6;color:#44403C;">
          ב-7 הימים האחרונים ${name} ${verb} <strong>${daysPhrase}</strong> (${details}). כל הכבוד על ההתמדה!
        </p>
        <p style="margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#57534E;">
          💡 <strong>טיפ להכתבה הקרובה:</strong> אפשר להדביק באפליקציה את רשימת המילים שהמורה שלחה בווטסאפ ולתרגל אותה ב-3 שלבים.
        </p>
        <div>
          <a href="${escapeHtml(parentUrl)}" style="display:inline-block;background:#1E3A5F;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:10px 16px;border-radius:12px;margin-left:8px;">לדוח המלא באזור ההורים</a>
          <a href="${escapeHtml(wordListsUrl)}" style="display:inline-block;background:#FFFFFF;color:#1E3A5F;border:1px solid #D6CFC2;text-decoration:none;font-size:13px;font-weight:700;padding:9px 14px;border-radius:12px;">תרגול מילים להכתבה</a>
        </div>
      </div>`;
  }

  if (child.kind === 'quiet') {
    return `
      <div style="background:#FAF8F4;border:1px solid #E7E2D8;border-radius:16px;padding:16px;margin-bottom:14px;">
        <div style="font-size:16px;font-weight:800;color:#1C1917;margin-bottom:8px;">${name} 📋</div>
        <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#44403C;">
          היה שבוע רגוע ב-EnglishVibe. אם יש ל${name} הכתבה או מבחן באנגלית בקרוב — אפשר להדביק את רשימת המילים מהמורה לתרגול קצר של 5 דקות (משמעות, איות והגייה).
        </p>
        <a href="${escapeHtml(wordListsUrl)}" style="display:inline-block;background:#1E3A5F;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:10px 16px;border-radius:12px;">לתרגול מילים להכתבה</a>
      </div>`;
  }

  return `
    <div style="background:#FAF8F4;border:1px solid #E7E2D8;border-radius:16px;padding:16px;margin-bottom:14px;">
      <div style="font-size:16px;font-weight:800;color:#1C1917;margin-bottom:8px;">${name} ✨</div>
      <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#44403C;">
        פתחתם חשבון ל${name}, וכל מה שנשאר הוא ניסיון ראשון קצר: 3 שלבים מהירים שלוקחים כ-3 דקות (בלי צורך במיקרופון במשימה הראשונה).
      </p>
      <a href="${escapeHtml(parentUrl)}" style="display:inline-block;background:#1E3A5F;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:10px 16px;border-radius:12px;">כניסה לאזור ההורים והתחלה</a>
    </div>`;
}

function renderChildText(child: ParentChildWeeklySummary, parentUrl: string, wordListsUrl: string): string {
  if (child.kind === 'active') {
    const { verb, daysPhrase, details } = formatActiveStats(child);
    return [
      `• ${child.childName}: ב-7 הימים האחרונים ${verb} ${daysPhrase} (${details}).`,
      `  לדוח המלא: ${parentUrl}`,
      `  לתרגול מילים להכתבה: ${wordListsUrl}`,
    ].join('\n');
  }
  if (child.kind === 'quiet') {
    return [
      `• ${child.childName}: שבוע רגוע ב-EnglishVibe. אם יש הכתבה או מבחן בקרוב, אפשר להדביק את רשימת המילים מהמורה לתרגול של 5 דקות:`,
      `  ${wordListsUrl}`,
    ].join('\n');
  }
  return [
    `• ${child.childName}: החשבון מוכן! נשארה משימה ראשונה קצרה של 3 שלבים (בלי מיקרופון).`,
    `  כניסה לאזור ההורים: ${parentUrl}`,
  ].join('\n');
}

/** Builds the Wednesday weekly parent digest email (HTML + plain text). Zero Pro/pricing pitches. */
export function buildParentWeeklyEmail(params: {
  children: readonly ParentChildWeeklySummary[];
  appOrigin: string;
  unsubscribeUrl: string;
}): BuiltParentWeeklyEmail {
  const origin = params.appOrigin.replace(/\/+$/, '');
  const parentUrl = `${origin}/?parent`;
  const wordListsUrl = `${origin}/?open=word-lists`;
  const subject = pickSubject(params.children);

  const childrenHtml = params.children.map((c) => renderChildHtml(c, parentUrl, wordListsUrl)).join('');
  const childrenText = params.children.map((c) => renderChildText(c, parentUrl, wordListsUrl)).join('\n\n');

  const html = `<!doctype html>
<html lang="he" dir="rtl">
  <body style="margin:0;padding:0;background:#F6F3EE;font-family:Arial,Helvetica,sans-serif;color:#1C1917;direction:rtl;">
    <div style="max-width:540px;margin:0 auto;padding:24px 16px;">
      <div style="background:#FFFFFF;border:1px solid #E7E2D8;border-radius:24px;padding:24px;">
        <div style="font-size:13px;font-weight:700;color:#78716C;margin-bottom:6px;">EnglishVibe · עדכון שבועי להורים</div>
        <h1 style="margin:0 0 14px 0;font-size:20px;line-height:1.4;color:#1E3A5F;">שלום! הנה התמונה השבועית באנגלית</h1>
        ${childrenHtml}
        <p style="margin:16px 0 0 0;font-size:13px;line-height:1.6;color:#57534E;">
          אם משהו לא ברור, נתקעתם, או שיש רעיון לשיפור — אפשר פשוט להשיב למייל הזה. אני קורא הכול.
          <br />
          <strong style="color:#1C1917;">מיכאל, מייסד EnglishVibe</strong>
        </p>
      </div>
      <div style="text-align:center;margin-top:16px;font-size:11px;line-height:1.6;color:#78716C;">
        קיבלתם מייל זה כי פתחתם חשבון הורה ב-EnglishVibe.
        <br />
        <a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#57534E;text-decoration:underline;">הסרה מהסיכום השבועי בלחיצה אחת</a>
      </div>
    </div>
  </body>
</html>`;

  const text = [
    'שלום! הנה העדכון השבועי מ-EnglishVibe:',
    '',
    childrenText,
    '',
    'אם משהו לא ברור או שיש שאלה — אפשר פשוט להשיב למייל הזה, אני קורא הכול.',
    'מיכאל, מייסד EnglishVibe',
    '',
    `להסרה מהסיכום השבועי בלחיצה אחת: ${params.unsubscribeUrl}`,
  ].join('\n');

  return { subject, html, text };
}

export interface ParentWeeklyRunResult {
  sent: number;
  skippedOptOut: number;
  skippedNoEmail: number;
  skippedAlreadySent: number;
  failed: number;
}

export async function runParentWeeklyEmails(params: {
  admin: FirestoreAdmin;
  lookupAuthEmails: (uids: readonly string[]) => Promise<Map<string, string | null>>;
  appOrigin: string;
  unsubscribeSecret: string;
  nowMs: number;
  sendEmail: (message: ResendEmailMessage) => Promise<ResendSendResult>;
  /** Optional single parent UID for CRON_SECRET-authenticated test runs (bypasses testUsers & 5-day dedupe). */
  onlyUid?: string;
}): Promise<ParentWeeklyRunResult> {
  const { admin, lookupAuthEmails, appOrigin, unsubscribeSecret, nowMs, sendEmail, onlyUid } = params;
  const todayStr = getIsraelToday(nowMs);
  const origin = appOrigin.replace(/\/+$/, '');

  const [parents, links, snapshotDocs, testUsers, emailStates] = await Promise.all([
    admin.listDocuments('parents'),
    admin.listDocuments('parentLinks'),
    admin.listFieldsOf('reportSnapshots', ['activityLog', 'gender']),
    admin.listDocuments('testUsers'),
    admin.listDocuments(PARENT_EMAIL_STATE_COLLECTION),
  ]);

  const testUidSet = new Set(testUsers.map((doc) => doc.id));
  const snapshotByUid = new Map(snapshotDocs.map((doc) => [doc.id, doc.fields]));
  const stateByUid = new Map<string, PlainDocument>(emailStates.map((doc) => [doc.id, doc]));

  // Group linked children by parentUid
  const childrenByParent = new Map<string, Array<{ childUid: string; childName: string }>>();
  for (const link of links) {
    const parentUid = typeof link.fields.parentUid === 'string' ? link.fields.parentUid : '';
    const childUid = typeof link.fields.childUid === 'string' ? link.fields.childUid : '';
    const childName = typeof link.fields.childName === 'string' && link.fields.childName.trim() ? link.fields.childName.trim() : 'הילד/ה';
    if (!parentUid || !childUid) continue;
    if (!onlyUid && (testUidSet.has(parentUid) || testUidSet.has(childUid))) continue;
    const list = childrenByParent.get(parentUid) ?? [];
    list.push({ childUid, childName });
    childrenByParent.set(parentUid, list);
  }

  const candidateParentUids = onlyUid
    ? (childrenByParent.get(onlyUid)?.length ?? 0) > 0
      ? [onlyUid]
      : []
    : parents.map((p) => p.id).filter((uid) => !testUidSet.has(uid) && (childrenByParent.get(uid)?.length ?? 0) > 0);

  const authEmails = candidateParentUids.length > 0 ? await lookupAuthEmails(candidateParentUids) : new Map<string, string | null>();

  const result: ParentWeeklyRunResult = {
    sent: 0,
    skippedOptOut: 0,
    skippedNoEmail: 0,
    skippedAlreadySent: 0,
    failed: 0,
  };

  for (const parentUid of candidateParentUids) {
    const state = stateByUid.get(parentUid);
    if (state?.fields.optedOut === true) {
      result.skippedOptOut += 1;
      continue;
    }

    const lastSent = typeof state?.fields.lastSentDateStr === 'string' ? state.fields.lastSentDateStr : '';
    if (!onlyUid && lastSent && daysBetweenDateStr(lastSent, todayStr) < DEDUPE_DAYS) {
      result.skippedAlreadySent += 1;
      continue;
    }

    const email = authEmails.get(parentUid) ?? null;
    if (!email || email.endsWith(USERNAME_EMAIL_DOMAIN)) {
      result.skippedNoEmail += 1;
      continue;
    }

    const linked = childrenByParent.get(parentUid) ?? [];
    const summaries = linked.map((child) =>
      summarizeChildWeek(child.childName, snapshotByUid.get(child.childUid) ?? null, todayStr)
    );

    const token = signUnsubscribeToken(parentUid, unsubscribeSecret);
    const unsubscribeUrl = `${origin}/api/streak-reminder?unsubscribe=${encodeURIComponent(token)}`;
    const built = buildParentWeeklyEmail({ children: summaries, appOrigin: origin, unsubscribeUrl });

    const sendRes = await sendEmail({
      to: email,
      subject: built.subject,
      html: built.html,
      text: built.text,
      unsubscribeUrl,
    });

    if (!sendRes.ok) {
      result.failed += 1;
      continue;
    }

    await admin.commit([
      {
        collection: PARENT_EMAIL_STATE_COLLECTION,
        id: parentUid,
        fields: {
          optedOut: false,
          lastSentDateStr: todayStr,
          lastSentAt: new Date(nowMs).toISOString(),
        },
        mergeFields: ['optedOut', 'lastSentDateStr', 'lastSentAt'],
      },
    ]);
    result.sent += 1;
  }

  return result;
}
