import { GradeId, LearnerProfile, ProficiencyTier, ThemeId, getAgeForGrade } from '../types/learner';
import type { SignupDraft } from '../data/signupDraft';
import { buildSavedProfile } from './buildSavedProfile';
import { DEFAULT_VOICE_PREFERENCE } from './ttsVoice';
import { buildTermsConsent } from './termsConsent';

/**
 * English starts in 3rd grade in Israel, so a new learner in grades 1–3 practises grade 1 until a
 * placement test moves them (the grade they picked stays their school grade).
 */
const EARLY_GRADES: readonly GradeId[] = ['grade-1', 'grade-2', 'grade-3'];
const EARLY_START_GRADE: GradeId = 'grade-1';

/** Every new learner starts on the easiest tier, so the first missions are winnable */
export const STARTING_TIER: ProficiencyTier = 'explorer';

/** The grade a new learner practises first, given the grade they are in at school. */
export function getStartingGradeId(schoolGradeId: GradeId): GradeId {
  return EARLY_GRADES.includes(schoolGradeId) ? EARLY_START_GRADE : schoolGradeId;
}

const DEFAULT_THEME_ID: ThemeId = 'cozy-studio';
const OLDER_STARTER_THEME_ID: ThemeId = 'urban-night';
/** Junior high (grade 7, age 12) and up start on the grown-up free theme */
export const OLDER_STARTER_MIN_AGE = 12;

/** The free theme a new learner starts on, given the grade they are in at school. */
export function getStartingThemeId(schoolGradeId: GradeId): ThemeId {
  return getAgeForGrade(schoolGradeId) >= OLDER_STARTER_MIN_AGE ? OLDER_STARTER_THEME_ID : DEFAULT_THEME_ID;
}

function pickThemeId(initialProfile: LearnerProfile, schoolGradeId: GradeId): ThemeId {
  const saved = initialProfile.themeId || DEFAULT_THEME_ID;
  const isStillDefault = saved === DEFAULT_THEME_ID;
  return !initialProfile.isOnboarded && isStillDefault ? getStartingThemeId(schoolGradeId) : saved;
}

/**
 * The onboarded profile a learner gets from the basics they gave (name, gender, grade, consent).
 * The age follows from the grade. Theme and Shabbat are not asked: a learner onboarding for the
 * first time on the default theme starts on the theme for their grade (`getStartingThemeId`),
 * otherwise the saved choice stays, and the settings change it later. A learner onboarding for
 * the first time starts on the starting grade and the easiest tier. Ticking the consent box
 * records the agreement to the terms and the privacy notice, with their versions (`termsConsent`).
 */
export function applyBasicsToProfile(initialProfile: LearnerProfile, basics: SignupDraft, now: Date): LearnerProfile {
  const themeId = pickThemeId(initialProfile, basics.gradeId);
  const saved = buildSavedProfile(
    initialProfile,
    {
      name: basics.name,
      age: getAgeForGrade(basics.gradeId),
      gender: basics.gender,
      gradeId: basics.gradeId,
      themeId,
      isShabbatObserver: initialProfile.isShabbatObserver ?? false,
      isFriendsHubOn: false,
      isUsernameSearchOn: false,
      voicePreference: initialProfile.voicePreference ?? DEFAULT_VOICE_PREFERENCE,
      hasParentConsent: basics.hasParentConsent,
    },
    now
  );
  const withConsent: LearnerProfile = basics.hasParentConsent
    ? { ...saved, termsConsent: buildTermsConsent(now, getAgeForGrade(basics.gradeId)) }
    : saved;
  if (initialProfile.isOnboarded) return withConsent;
  return {
    ...withConsent,
    schoolGradeId: basics.gradeId,
    gradeId: getStartingGradeId(basics.gradeId),
    preferredTier: STARTING_TIER,
  };
}
