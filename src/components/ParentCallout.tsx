import React from 'react';
import type { GradeId } from '../types/learner';
import {
  PARENT_CALLOUT_BODY_HE,
  PARENT_CALLOUT_SPOKEN_HE,
  PARENT_CALLOUT_TITLE_HE,
  readsParentCalloutAloud,
} from '../data/parentCallout';
import { useAutoSpeakHebrew } from '../hooks/useAutoSpeakHebrew';
import { HebrewSpeakButton } from './drills/HebrewSpeakButton';

interface ParentCalloutProps {
  gradeId: GradeId | null;
}

/** Waits a beat after the grade tap before the voice starts. */
const SPEAK_AFTER_PICK_MS = 600;

/**
 * "קוראים להורה ✋" right above the consent box (data/parentCallout.ts). Grades 1–2 hear it once the
 * grade is picked, with a 🔊 to hear it again; the app's read-aloud context isn't set before sign-up,
 * so it goes by the grade picked here.
 */
export const ParentCallout: React.FC<ParentCalloutProps> = ({ gradeId }) => {
  const readsAloud = readsParentCalloutAloud(gradeId);
  useAutoSpeakHebrew(PARENT_CALLOUT_SPOKEN_HE, readsAloud, SPEAK_AFTER_PICK_MS, true);
  const [title] = PARENT_CALLOUT_TITLE_HE.split(' ✋');
  return (
    <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-amber-100 text-amber-950 dark:bg-amber-300/15 dark:text-amber-50">
      <span className="text-2xl leading-none" aria-hidden="true">
        ✋
      </span>
      <p className="flex-1 min-w-0 text-sm leading-snug">
        <strong className="block text-base font-extrabold">{title}</strong>
        <span>{PARENT_CALLOUT_BODY_HE}</span>
      </p>
      {readsAloud && <HebrewSpeakButton text={PARENT_CALLOUT_SPOKEN_HE} label="הקשבה להורה" isAlways />}
    </div>
  );
};
