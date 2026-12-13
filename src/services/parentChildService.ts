import { createUserWithEmailAndPassword, type User } from 'firebase/auth';
import { deleteDoc, doc, getDoc, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { db, openSecondaryFirebase, type SecondaryFirebase } from './firebase';
import { buildParentInvite, claimParentCode, writeParentInvite, type ParentConsent, type ParentResult } from './parentService';
import type { ParentLink } from '../data/parentLink';
import { getStoredAttribution, type Attribution } from '../data/attribution';
import { DEFAULT_PROFILE } from '../data/defaultProfile';
import type { GradeId, LearnerGender, LearnerProfile } from '../types/learner';
import { SUPPORTED_GRADES } from '../types/learner';
import { applyBasicsToProfile } from '../utils/applyBasicsToProfile';
import { isNewPin, normalizeIdentifierToEmail, pinToPassword, toUsernameSlug } from '../utils/username';
import { toLocalDateStr } from '../utils/dates';
import { resolveTheme } from '../themes/themeRegistry';

/**
 * A parent opens their child's account from the parent area (step 3 of the parent-first plan,
 * 2026-12-12). The child's account is a normal username + PIN learner account, created through a
 * second Firebase connection (`openSecondaryFirebase`) so the parent stays signed in: as the child it
 * saves the onboarded profile (the details the parent gave, the parent's agreement), the sign-up
 * record (`src: 'parent'`) and a parent code; then the parent claims that code, so the two are linked
 * at once. A failure before the link removes what was made, so the parent can try again with the
 * same username.
 */

export interface NewChildDetails {
  name: string;
  gender: LearnerGender;
  gradeId: GradeId;
  isShabbatObserver: boolean;
  username: string;
  pin: string;
}

export interface CreatedChild {
  link: ParentLink;
  username: string;
}

export const CHILD_USERNAME_MIN_LENGTH = 3;
export const CHILD_USERNAME_MAX_LENGTH = 30;
const CHILD_NAME_MAX_LENGTH = 24;
/** The sign-up record's source tag for an account a parent opened (`signups/{uid}.src`) */
export const PARENT_MADE_SOURCE = 'parent';

const GENERIC_ERROR_HE = 'לא הצלחנו לפתוח את החשבון. כדאי לנסות שוב.';
const NAME_TAKEN_HE = 'שם המשתמש הזה כבר תפוס. כדאי לבחור שם אחר.';
const OFFLINE_HE = 'אין חיבור לאינטרנט. כדאי לנסות שוב בעוד רגע.';

/** The first problem with the details, in Hebrew, or null when they can be used */
export function validateNewChild(details: NewChildDetails): string | null {
  if (!details.name.trim()) return 'מה השם של הילד או הילדה?';
  if (details.name.trim().length > CHILD_NAME_MAX_LENGTH) return 'השם ארוך מדי (עד 24 תווים).';
  if (!SUPPORTED_GRADES.some((grade) => grade.id === details.gradeId)) return 'באיזו כיתה?';
  const slug = toUsernameSlug(details.username);
  if (slug.length < CHILD_USERNAME_MIN_LENGTH) return 'שם המשתמש צריך לפחות 3 אותיות באנגלית או ספרות.';
  if (slug.length > CHILD_USERNAME_MAX_LENGTH) return 'שם המשתמש ארוך מדי (עד 30 תווים).';
  if (slug !== details.username.trim().toLowerCase()) return 'בשם המשתמש אפשר אותיות באנגלית, ספרות, נקודה, מקף וקו תחתון.';
  if (!isNewPin(details.pin)) return 'הקוד הסודי הוא 4 ספרות.';
  return null;
}

/**
 * The child's first profile: onboarded with the parent's details, the way the child's own sign-up
 * makes it (starting grade, tier and theme; age from the grade), with the agreement the parent gave.
 */
export function buildParentMadeProfile(details: NewChildDetails, now: Date): LearnerProfile {
  const iso = now.toISOString();
  const base: LearnerProfile = { ...DEFAULT_PROFILE, isShabbatObserver: details.isShabbatObserver, createdAt: iso, updatedAt: iso };
  const profile = applyBasicsToProfile(
    base,
    { name: details.name.trim(), gender: details.gender, gradeId: details.gradeId, hasParentConsent: true },
    now
  );
  // Firestore takes plain data only (no undefined), as every profile save sends it
  return JSON.parse(JSON.stringify(profile)) as LearnerProfile;
}

function describeError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  if (code === 'auth/email-already-in-use') return NAME_TAKEN_HE;
  if (code === 'auth/network-request-failed' || code === 'unavailable') return OFFLINE_HE;
  if (code === 'auth/too-many-requests') return 'היו יותר מדי ניסיונות. כדאי לחכות כמה דקות ולנסות שוב.';
  return GENERIC_ERROR_HE;
}

/** Best effort: removes a half-made child account (its profile, then the sign-in) */
async function removeHalfMadeChild(firestore: Firestore, child: User): Promise<void> {
  try {
    await deleteDoc(doc(firestore, 'learners', child.uid));
    await child.delete();
  } catch (error) {
    console.warn('[parent] removing a half-made child account failed:', (error as { code?: string })?.code ?? 'unknown');
  }
}

/** Best effort: the funnel record must never stop a parent */
async function recordParentMadeSignup(firestore: Firestore, uid: string, attribution: Attribution, now: Date): Promise<void> {
  // How the parent came (`wa-parents`, `landing`…) is kept as the campaign; their campaign when direct
  const campaign = attribution.src !== 'direct' ? attribution.src : (attribution.campaign ?? undefined);
  try {
    await setDoc(doc(firestore, 'signups', uid), {
      uid,
      day: toLocalDateStr(now),
      src: PARENT_MADE_SOURCE,
      ...(campaign ? { campaign } : {}),
    });
  } catch (error) {
    console.warn('[parent] the sign-up record failed:', (error as { code?: string })?.code ?? 'unknown');
  }
}

export interface CreateChildDeps {
  openSecondary?: () => SecondaryFirebase | null;
  claim?: typeof claimParentCode;
  attribution?: () => Attribution;
  now?: () => Date;
}

/** Opens the child's account and links it to the signed-in parent `parentUid` */
export async function createChildForParent(
  parentUid: string,
  details: NewChildDetails,
  deps: CreateChildDeps = {}
): Promise<ParentResult<CreatedChild>> {
  const { openSecondary = openSecondaryFirebase, claim = claimParentCode, attribution = getStoredAttribution, now = () => new Date() } = deps;
  const invalidHe = validateNewChild(details);
  if (invalidHe) return { ok: false, errorHe: invalidHe };
  const connection = openSecondary();
  if (!connection) return { ok: false, errorHe: GENERIC_ERROR_HE };
  const moment = now();
  const username = toUsernameSlug(details.username);
  let child: User | null = null;
  try {
    child = (await createUserWithEmailAndPassword(connection.auth, normalizeIdentifierToEmail(username), pinToPassword(details.pin))).user;
    const profile = buildParentMadeProfile(details, moment);
    await setDoc(doc(connection.db, 'learners', child.uid), profile);
    await recordParentMadeSignup(connection.db, child.uid, attribution(), moment);
    const avatar = resolveTheme(profile.themeId).companion.avatarEmoji;
    const code = await writeParentInvite(connection.db, buildParentInvite(child.uid, profile.name, avatar, moment));
    const linked = await claim(parentUid, code, moment);
    if (!linked.ok) {
      // The account is ready: the code (valid for days) still links it from this screen
      return { ok: false, errorHe: `החשבון של ${profile.name} נפתח, אבל החיבור לא הצליח. אפשר לחבר אותו עם הקוד ${code}.` };
    }
    return { ok: true, value: { link: linked.value, username } };
  } catch (error) {
    if (child) await removeHalfMadeChild(connection.db, child);
    return { ok: false, errorHe: describeError(error) };
  } finally {
    await connection.close();
  }
}

/** Whether the parent's marker already carries their agreement to the terms and privacy notice */
export async function hasParentAgreement(parentUid: string): Promise<boolean> {
  if (!db) return false;
  const snap = await getDoc(doc(db, 'parents', parentUid));
  return Boolean(snap.exists() && snap.data().acceptedAt);
}

/** Saves the parent's agreement on a marker made before the parent sign-up stored one */
export async function addParentAgreement(parentUid: string, consent: ParentConsent): Promise<void> {
  if (!db) throw new Error('Firestore is not configured');
  await updateDoc(doc(db, 'parents', parentUid), { ...consent });
}
