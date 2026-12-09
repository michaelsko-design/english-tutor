import React from 'react';
import type { OwnerCohort } from '../../services/ownerStatsService';
import { PUBLIC_LAUNCH_DAY } from '../../config/appInfo';

const STORAGE_KEY = 'english_tutor_owner_cohort';

/** The launch day as the owner reads it, e.g. "9 Dec" */
const LAUNCH_LABEL = new Date(`${PUBLIC_LAUNCH_DAY}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const OPTIONS: ReadonlyArray<{ id: OwnerCohort; label: string }> = [
  { id: 'launch', label: `Since launch (${LAUNCH_LABEL})` },
  { id: 'all', label: 'All users' },
];

/** The owner's last choice on this device; the launch view by default */
export function readSavedCohort(): OwnerCohort {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'all' ? 'all' : 'launch';
  } catch {
    return 'launch';
  }
}

export function saveCohort(cohort: OwnerCohort): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, cohort);
  } catch {
    // Private mode or storage full: the choice just isn't remembered
  }
}

interface CohortSwitchProps {
  cohort: OwnerCohort;
  onChange: (cohort: OwnerCohort) => void;
  disabled?: boolean;
}

/** Which learners the numbers cover: only those who joined from the launch day on, or everyone */
export const CohortSwitch: React.FC<CohortSwitchProps> = ({ cohort, onChange, disabled = false }) => (
  <div role="group" aria-label="Which learners to count" className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-800">
    {OPTIONS.map((option) => {
      const isActive = option.id === cohort;
      return (
        <button
          key={option.id}
          type="button"
          aria-pressed={isActive}
          disabled={disabled}
          onClick={() => !isActive && onChange(option.id)}
          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-70 ${
            isActive
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
          }`}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
