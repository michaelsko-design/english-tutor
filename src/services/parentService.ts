import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where, writeBatch, type Firestore } from 'firebase/firestore';
import { auth, db, getAppCheckToken } from './firebase';
import { isNewPin, toUsernameSlug } from '../utils/username';
import { APP_CHECK_HEADER, TTS_TOKEN_HEADER } from './tts/ttsText';
import {
  ParentInvite,
  ParentLink,
  ReportSnapshot,
  generateParentCode,
  getInviteExpiry,
  isInviteExpired,
  isParentCode,
  normalizeParentCode,
  parentLinkId,
} from '../data/parentLink';

/**
 * Firestore access for the optional parent features (see data/parentLink.ts and firestore.rules).
 * Learner side: a one-time parent code, the paired parents and the report snapshot. Parent side:
 * claiming a code, the paired children and their snapshots. Calls return typed results with a
 * Hebrew error; none of it is needed for the learner app to work.
 */

export type ParentResult<T = void> = { ok: true; value: T } | { ok: false; errorHe: string };

const GENERIC_ERROR_HE = 'משהו השתבש. כדאי לנסות שוב.';
const OFFLINE_ERROR_HE = 'אין חיבור לאינטרנט. כדאי לנסות שוב בעוד רגע.';
const MAX_CODE_ATTEMPTS = 3;
const MAX_NAME_LENGTH = 24;

function describeError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  return code === 'unavailable' || code === 'network-request-failed' ? OFFLINE_ERROR_HE : GENERIC_ERROR_HE;
}

const activeCodeKey = (uid: string) => `english_tutor_parent_code_${uid}`;

function readActiveCode(uid: string): string | null {
  try {
    return localStorage.getItem(activeCodeKey(uid));
  } catch {
    return null;
  }
}

function saveActiveCode(uid: string, code: string | null): void {
  try {
    if (code) localStorage.setItem(activeCodeKey(uid), code);
    else localStorage.removeItem(activeCodeKey(uid));
  } catch {
    // Without storage the learner just makes a new code next time
  }
}

/** A valid code the learner can still hand out, or null. */
export async function getActiveParentInvite(uid: string, now: Date = new Date()): Promise<{ code: string; invite: ParentInvite } | null> {
  const code = readActiveCode(uid);
  if (!db || !code) return null;
  try {
    const snap = await getDoc(doc(db, 'parentInvites', code));
    const invite = snap.exists() ? (snap.data() as ParentInvite) : null;
    if (invite && invite.childUid === uid && !isInviteExpired(invite, now)) return { code, invite };
  } catch {
    // Offline: the learner can make a new code
  }
  return null;
}

/** Makes a new parent code (replacing the previous one) for the signed-in learner. */
export async function createParentInvite(
  uid: string,
  childName: string,
  childAvatar: string,
  now: Date = new Date()
): Promise<ParentResult<{ code: string; invite: ParentInvite }>> {
  if (!db) return { ok: false, errorHe: GENERIC_ERROR_HE };
  const invite = buildParentInvite(uid, childName, childAvatar, now);
  try {
    const previous = readActiveCode(uid);
    const code = await writeParentInvite(db, invite);
    saveActiveCode(uid, code);
    if (previous && previous !== code) await deleteInvite(db, previous);
    return { ok: true, value: { code, invite } };
  } catch (error) {
    return { ok: false, errorHe: describeError(error) };
  }
}

/** The invite as the signed-in learner `childUid` writes it: name trimmed, expiry from `now` */
export function buildParentInvite(childUid: string, childName: string, childAvatar: string, now: Date): ParentInvite {
  return {
    childUid,
    childName: childName.trim().slice(0, MAX_NAME_LENGTH) || 'לומד/ת',
    childAvatar,
    expiresAtMs: getInviteExpiry(now),
  };
}

/**
 * Saves the invite under a new code and returns the code. A code already taken by someone else is
 * refused like any write, so up to `MAX_CODE_ATTEMPTS` codes are tried. Throws on any other failure.
 * `firestore` is signed in as the learner (the app's own, or a parent's second connection).
 */
export async function writeParentInvite(firestore: Firestore, invite: ParentInvite): Promise<string> {
  for (let attempt = 0; ; attempt += 1) {
    const code = generateParentCode();
    try {
      await setDoc(doc(firestore, 'parentInvites', code), invite);
      return code;
    } catch (error) {
      if ((error as { code?: string })?.code === 'permission-denied' && attempt < MAX_CODE_ATTEMPTS - 1) continue;
      throw error;
    }
  }
}

/** Best-effort delete of an invite code: a failure is logged, since the code expires by itself anyway. */
async function deleteInvite(firestore: Firestore, code: string): Promise<void> {
  try {
    await deleteDoc(doc(firestore, 'parentInvites', code));
  } catch (error) {
    console.warn('parentService: could not delete a parent invite', error);
  }
}

export async function withdrawParentInvite(uid: string): Promise<void> {
  const code = readActiveCode(uid);
  saveActiveCode(uid, null);
  if (db && code) await deleteInvite(db, code);
}

async function listLinks(field: 'childUid' | 'parentUid', uid: string): Promise<ParentLink[]> {
  if (!db) return [];
  const snapshot = await getDocs(query(collection(db, 'parentLinks'), where(field, '==', uid)));
  return snapshot.docs.map((d) => d.data() as ParentLink).sort((a, b) => a.linkedAt.localeCompare(b.linkedAt));
}

/** The parents paired with a learner. */
export function listParentsOfChild(childUid: string): Promise<ParentLink[]> {
  return listLinks('childUid', childUid);
}

/** The learners paired with a parent. */
export function listChildrenOfParent(parentUid: string): Promise<ParentLink[]> {
  return listLinks('parentUid', parentUid);
}

export async function unlinkParent(link: Pick<ParentLink, 'parentUid' | 'childUid'>): Promise<ParentResult> {
  if (!db) return { ok: false, errorHe: GENERIC_ERROR_HE };
  try {
    await deleteDoc(doc(db, 'parentLinks', parentLinkId(link.parentUid, link.childUid)));
    return { ok: true, value: undefined };
  } catch (error) {
    return { ok: false, errorHe: describeError(error) };
  }
}

/** The parent's own agreement on the parent sign-up (2026-12-12): the versions and when */
export interface ParentConsent {
  termsVersion: string;
  privacyVersion: string;
  acceptedAt: string;
}

/**
 * Marks the signed-in account as a parent account (so the learner app can tell), with the parent's
 * agreement when they signed up on the parent sign-up. An existing marker is left as it is.
 */
export async function markParentAccount(uid: string, now: Date = new Date(), consent: ParentConsent | null = null): Promise<void> {
  if (!db) return;
  const ref = doc(db, 'parents', uid);
  if (!(await getDoc(ref)).exists()) await setDoc(ref, { createdAt: now.toISOString(), ...(consent ?? {}) });
}

export async function isParentAccount(uid: string): Promise<boolean> {
  if (!db) return false;
  return (await getDoc(doc(db, 'parents', uid))).exists();
}

/** Whether a learner registered this username (`usernames/{slug}`); a parent username account has none. */
export async function hasLearnerUsername(username: string): Promise<boolean> {
  if (!db) return false;
  return (await getDoc(doc(db, 'usernames', toUsernameSlug(username)))).exists();
}

/**
 * `empty`: a learner profile nobody ever used (not onboarded, no name, no mission). An older learner
 * app open in another tab makes one for a parent account signed up beside it (staging, 2026-12-12).
 */
export type LearnerProfileState = 'none' | 'empty' | 'used';

export async function readLearnerProfileState(uid: string): Promise<LearnerProfileState> {
  if (!db) return 'none';
  try {
    const snapshot = await getDoc(doc(db, 'learners', uid));
    if (!snapshot.exists()) return 'none';
    const data = snapshot.data() as { isOnboarded?: boolean; name?: string; stats?: { missionsCompleted?: number } };
    const isUnused = !data.isOnboarded && !data.name?.trim() && !(data.stats?.missionsCompleted ?? 0);
    return isUnused ? 'empty' : 'used';
  } catch (error) {
    if ((error as { code?: unknown })?.code === 'permission-denied') return 'none';
    throw error;
  }
}

/**
 * Makes a username account a parent's: the marker with the parent's agreement, then the unused learner
 * profile an old learner tab may have made for it is deleted (an adult's account keeps no child profile).
 */
export async function finishParentAccount(uid: string, consent: ParentConsent, now: Date = new Date()): Promise<void> {
  await markParentAccount(uid, now, consent);
  if (!db || (await readLearnerProfileState(uid)) !== 'empty') return;
  try {
    await deleteDoc(doc(db, 'learners', uid));
  } catch (error) {
    // The marker already wins over the profile (AppRoot, rules), so the parent is not held up by it
    console.warn('Removing the unused learner profile failed:', (error as { code?: string })?.code ?? 'unknown');
  }
}

/**
 * Whether the account has a learner profile, so it can't also be a parent account. While access is
 * closed (early testers), the rules refuse this read to an account that is not allowed: such an
 * account has no usable learner profile, so a parent's Google account is not blocked by it.
 */
export async function hasLearnerProfile(uid: string): Promise<boolean> {
  if (!db) return false;
  try {
    return (await getDoc(doc(db, 'learners', uid))).exists();
  } catch (error) {
    if ((error as { code?: unknown })?.code === 'permission-denied') return false;
    throw error;
  }
}

/** A parent claims a code: the link is created and the one-time code deleted in the same write. */
export async function claimParentCode(
  parentUid: string,
  rawCode: string,
  now: Date = new Date(),
  parentLabel = ''
): Promise<ParentResult<ParentLink>> {
  const code = normalizeParentCode(rawCode);
  if (!db || !isParentCode(code)) return { ok: false, errorHe: 'הקוד לא נראה תקין. כדאי לבדוק אותו עם הילד או הילדה.' };
  try {
    const inviteRef = doc(db, 'parentInvites', code);
    const snap = await getDoc(inviteRef);
    const invite = snap.exists() ? (snap.data() as ParentInvite) : null;
    if (!invite || isInviteExpired(invite, now)) {
      return { ok: false, errorHe: 'הקוד לא נמצא או שפג תוקפו. אפשר לבקש קוד חדש בהגדרות של האפליקציה.' };
    }
    if (invite.childUid === parentUid) return { ok: false, errorHe: 'אי אפשר לחבר חשבון לעצמו.' };
    const link: ParentLink = {
      parentUid,
      childUid: invite.childUid,
      childName: invite.childName,
      childAvatar: invite.childAvatar,
      inviteCode: code,
      linkedAt: now.toISOString(),
      ...(parentLabel ? { parentLabel } : {}),
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'parentLinks', parentLinkId(parentUid, invite.childUid)), link);
    batch.delete(inviteRef);
    await batch.commit();
    return { ok: true, value: link };
  } catch (error) {
    return { ok: false, errorHe: describeError(error) };
  }
}

export async function publishReportSnapshot(uid: string, snapshot: ReportSnapshot): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'reportSnapshots', uid), snapshot);
}

export async function loadReportSnapshot(childUid: string): Promise<ReportSnapshot | null> {
  if (!db) return null;
  const snap = await getDoc(doc(db, 'reportSnapshots', childUid));
  return snap.exists() ? (snap.data() as ReportSnapshot) : null;
}

/** Removes everything the learner has for parents (account deletion). */
export async function deleteLearnerParentData(uid: string): Promise<void> {
  if (!db) return;
  const links = await listLinks('childUid', uid);
  await Promise.all(links.map((link) => deleteDoc(doc(db!, 'parentLinks', parentLinkId(link.parentUid, uid)))));
  const code = readActiveCode(uid);
  if (code) await deleteInvite(db, code);
  saveActiveCode(uid, null);
  await deleteDoc(doc(db, 'reportSnapshots', uid));
}

/** Removes a parent account's links and marker (the parent's own account deletion). */
export async function deleteParentAccountData(uid: string): Promise<void> {
  if (!db) return;
  const links = await listLinks('parentUid', uid);
  await Promise.all(links.map((link) => deleteDoc(doc(db!, 'parentLinks', parentLinkId(uid, link.childUid)))));
  await deleteDoc(doc(db, 'parents', uid));
}

/** Who a code belongs to, shown to the parent before they confirm. */
export async function previewParentCode(rawCode: string, now: Date = new Date()): Promise<ParentResult<ParentInvite>> {
  const code = normalizeParentCode(rawCode);
  if (!db || !isParentCode(code)) return { ok: false, errorHe: 'הקוד לא נראה תקין. כדאי לבדוק אותו עם הילד או הילדה.' };
  try {
    const snap = await getDoc(doc(db, 'parentInvites', code));
    const invite = snap.exists() ? (snap.data() as ParentInvite) : null;
    if (!invite || isInviteExpired(invite, now)) {
      return { ok: false, errorHe: 'הקוד לא נמצא או שפג תוקפו. אפשר לבקש קוד חדש בהגדרות של האפליקציה.' };
    }
    return { ok: true, value: invite };
  } catch (error) {
    return { ok: false, errorHe: describeError(error) };
  }
}

const RESET_PIN_URL = '/api/parent-reset-pin';
const RESET_ERRORS_HE: Record<number, string> = {
  401: 'צריך להתחבר מחדש כהורה ולנסות שוב.',
  403: 'אין הרשאה לשנות את הקוד של הלומד הזה. אולי החיבור נותק.',
  404: 'לא מצאנו את החשבון של הלומד.',
  409: 'הלומד הזה נכנס עם Google ואין לו קוד סודי להחלפה.',
  503: 'החלפת קוד על ידי הורה עדיין לא זמינה.',
};

/** A parent sets a paired learner's PIN (the server checks the pairing and changes the sign-in). */
/** What a PIN reset hands back: the learner's username (null for an account without one), for the new sign-in details */
export interface PinResetResult {
  username: string | null;
}

async function readResetUsername(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { username?: unknown };
    return typeof body.username === 'string' && body.username.length > 0 ? body.username : null;
  } catch {
    return null;
  }
}

async function parentAuthHeaders(): Promise<Record<string, string> | null> {
  const user = auth?.currentUser;
  if (!user) return null;
  const [idToken, appCheckToken] = await Promise.all([user.getIdToken(), getAppCheckToken()]);
  return {
    'Content-Type': 'application/json',
    [TTS_TOKEN_HEADER]: idToken,
    ...(appCheckToken ? { [APP_CHECK_HEADER]: appCheckToken } : {}),
  };
}

export async function resetChildPin(childUid: string, newPin: string): Promise<ParentResult<PinResetResult>> {
  if (!isNewPin(newPin)) return { ok: false, errorHe: 'הקוד החדש צריך להיות 4 ספרות.' };
  try {
    const headers = await parentAuthHeaders();
    if (!headers) return { ok: false, errorHe: 'צריך להתחבר כהורה.' };
    const response = await fetch(RESET_PIN_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ childUid, newPin: newPin.trim() }),
    });
    if (response.ok) return { ok: true, value: { username: await readResetUsername(response) } };
    return { ok: false, errorHe: RESET_ERRORS_HE[response.status] ?? GENERIC_ERROR_HE };
  } catch {
    // fetch only throws when there is no connection
    return { ok: false, errorHe: OFFLINE_ERROR_HE };
  }
}

const PARENT_EMAIL_PREFS_URL = '/api/streak-reminder?prefs=parent';

export async function getParentWeeklyEmailPref(): Promise<boolean> {
  try {
    const headers = await parentAuthHeaders();
    if (!headers) return true;
    const response = await fetch(PARENT_EMAIL_PREFS_URL, { method: 'GET', headers });
    if (!response.ok) return true;
    const body = (await response.json()) as { weeklyEmailEnabled?: unknown };
    return body.weeklyEmailEnabled !== false;
  } catch {
    return true;
  }
}

export async function setParentWeeklyEmailPref(weeklyEmailEnabled: boolean): Promise<ParentResult<boolean>> {
  try {
    const headers = await parentAuthHeaders();
    if (!headers) return { ok: false, errorHe: 'צריך להתחבר כהורה.' };
    const response = await fetch(PARENT_EMAIL_PREFS_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ weeklyEmailEnabled }),
    });
    if (!response.ok) return { ok: false, errorHe: GENERIC_ERROR_HE };
    const body = (await response.json()) as { weeklyEmailEnabled?: unknown };
    return { ok: true, value: body.weeklyEmailEnabled !== false };
  } catch {
    return { ok: false, errorHe: OFFLINE_ERROR_HE };
  }
}
