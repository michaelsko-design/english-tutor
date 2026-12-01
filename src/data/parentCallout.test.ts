import { describe, expect, it } from 'vitest';
import { inflectHebrew } from '../utils/hebrewGender';
import {
  PARENT_CALLOUT_BODY_HE,
  PARENT_CALLOUT_SPOKEN_HE,
  PARENT_CALLOUT_TITLE_HE,
  readsParentCalloutAloud,
  showsParentCallout,
} from './parentCallout';

describe('parent call-out above the consent box (onboarding audit step 8)', () => {
  it('tells a child to call a parent', () => {
    expect(PARENT_CALLOUT_TITLE_HE).toBe('קוראים להורה ✋');
    expect(PARENT_CALLOUT_BODY_HE).toContain('הורה');
  });

  it('shows while no grade is picked and for every grade where a parent agrees (under 13)', () => {
    expect(showsParentCallout(null)).toBe(true);
    expect(showsParentCallout('grade-1')).toBe(true);
    expect(showsParentCallout('grade-7')).toBe(true);
  });

  it('is gone from grade 8, where the learner agrees', () => {
    expect(showsParentCallout('grade-8')).toBe(false);
    expect(showsParentCallout('grade-12')).toBe(false);
  });

  it('is read aloud only once grade 1 or 2 is picked', () => {
    expect(readsParentCalloutAloud('grade-1')).toBe(true);
    expect(readsParentCalloutAloud('grade-2')).toBe(true);
    expect(readsParentCalloutAloud('grade-3')).toBe(false);
    expect(readsParentCalloutAloud(null)).toBe(false);
  });

  it('speaks one gender-neutral line without the emoji', () => {
    expect(PARENT_CALLOUT_SPOKEN_HE).not.toContain('✋');
    expect(PARENT_CALLOUT_SPOKEN_HE).toContain(PARENT_CALLOUT_BODY_HE);
    expect(inflectHebrew(PARENT_CALLOUT_SPOKEN_HE, 'girl')).toBe(PARENT_CALLOUT_SPOKEN_HE);
    expect(inflectHebrew(PARENT_CALLOUT_SPOKEN_HE, 'boy')).toBe(PARENT_CALLOUT_SPOKEN_HE);
  });
});
