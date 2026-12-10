import { describe, expect, it } from 'vitest';
import { makeProfile } from '../test/fixtures';
import type { GradeId } from '../types/learner';
import type { SignupDraft } from '../data/signupDraft';
import { applyBasicsToProfile, getStartingGradeId, getStartingThemeId } from './applyBasicsToProfile';
import { PRIVACY_VERSION, TERMS_VERSION } from '../config/appInfo';

const NOW = new Date('2026-11-11T10:00:00.000Z');
const newProfile = () => makeProfile({ isOnboarded: false, preferredTier: 'challenger' });
const basics = (gradeId: GradeId): SignupDraft => ({ name: 'נועה', gender: 'girl', gradeId, hasParentConsent: true });

describe('getStartingGradeId', () => {
  it.each<GradeId>(['grade-1', 'grade-2', 'grade-3'])('starts %s on grade 1 (English starts in 3rd grade)', (gradeId) => {
    expect(getStartingGradeId(gradeId)).toBe('grade-1');
  });

  it.each<GradeId>(['grade-4', 'grade-8', 'grade-12'])('starts %s on its own grade', (gradeId) => {
    expect(getStartingGradeId(gradeId)).toBe(gradeId);
  });
});

describe('getStartingThemeId', () => {
  it('starts grade 6 on Cozy Studio and grade 7 (junior high) on Urban Night', () => {
    expect(getStartingThemeId('grade-6')).toBe('cozy-studio');
    expect(getStartingThemeId('grade-7')).toBe('urban-night');
  });
});

describe('applyBasicsToProfile', () => {
  it("records the agreement to the terms and privacy notice, a parent's under 13 and the learner's from 13", () => {
    const child = applyBasicsToProfile(newProfile(), basics('grade-2'), NOW);
    expect(child.termsConsent).toEqual({
      acceptedAt: NOW.toISOString(),
      termsVersion: TERMS_VERSION,
      privacyVersion: PRIVACY_VERSION,
      isParentConsent: true,
    });
    expect(child.parentalConsentAt).toBe(NOW.toISOString());
    const teen = applyBasicsToProfile(newProfile(), basics('grade-10'), NOW);
    expect(teen.termsConsent).toMatchObject({ isParentConsent: false, termsVersion: TERMS_VERSION });
    expect(teen.parentalConsentAt).toBeUndefined();
  });

  it('records no agreement when the box was not ticked', () => {
    const saved = applyBasicsToProfile(newProfile(), { ...basics('grade-10'), hasParentConsent: false }, NOW);
    expect(saved.termsConsent).toBeUndefined();
  });

  it.each<GradeId>(['grade-1', 'grade-2', 'grade-3'])(
    'puts a new %s learner on grade 1 and keeps the picked grade as the school grade',
    (gradeId) => {
      const saved = applyBasicsToProfile(newProfile(), basics(gradeId), NOW);
      expect(saved).toMatchObject({ isOnboarded: true, gradeId: 'grade-1', schoolGradeId: gradeId });
    }
  );

  it('keeps grades 4 and up on the picked grade', () => {
    const saved = applyBasicsToProfile(newProfile(), basics('grade-8'), NOW);
    expect(saved).toMatchObject({ gradeId: 'grade-8', schoolGradeId: 'grade-8' });
  });

  it.each<GradeId>(['grade-2', 'grade-5', 'grade-11'])('starts a new %s learner on the explorer tier', (gradeId) => {
    expect(applyBasicsToProfile(newProfile(), basics(gradeId), NOW).preferredTier).toBe('explorer');
  });

  it('leaves the grade and tier of an already onboarded learner as the basics and profile say', () => {
    const onboarded = makeProfile({ gradeId: 'grade-3', schoolGradeId: 'grade-3', preferredTier: 'master' });
    const saved = applyBasicsToProfile(onboarded, basics('grade-3'), NOW);
    expect(saved).toMatchObject({ gradeId: 'grade-3', preferredTier: 'master' });
  });

  it.each<GradeId>(['grade-1', 'grade-4', 'grade-6'])('starts a new %s learner on Cozy Studio', (gradeId) => {
    expect(applyBasicsToProfile(newProfile(), basics(gradeId), NOW).themeId).toBe('cozy-studio');
  });

  it.each<GradeId>(['grade-7', 'grade-8', 'grade-12'])('starts a new %s learner on Urban Night', (gradeId) => {
    expect(applyBasicsToProfile(newProfile(), basics(gradeId), NOW).themeId).toBe('urban-night');
  });

  it('keeps a theme a new learner already picked', () => {
    const picked = makeProfile({ isOnboarded: false, themeId: 'starlight-rpg' });
    expect(applyBasicsToProfile(picked, basics('grade-9'), NOW).themeId).toBe('starlight-rpg');
  });

  it('keeps the theme of an already onboarded learner who moves to an older grade', () => {
    const onboarded = makeProfile({ themeId: 'cozy-studio', gradeId: 'grade-5' });
    expect(applyBasicsToProfile(onboarded, basics('grade-10'), NOW).themeId).toBe('cozy-studio');
  });

  it('does not change the profile it was given', () => {
    const profile = newProfile();
    applyBasicsToProfile(profile, basics('grade-3'), NOW);
    expect(profile).toMatchObject({ isOnboarded: false, gradeId: 'grade-1', preferredTier: 'challenger' });
  });
});
