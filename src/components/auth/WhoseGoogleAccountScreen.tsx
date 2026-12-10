import React from 'react';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { trackFunnel } from '../../services/analytics/funnel';

const PARENT_AREA_URL = '/?parent';

interface WhoseGoogleAccountScreenProps {
  theme: ThemeDefinition;
  /** The Google account's email, so the person sees which account they picked */
  email: string | null;
  /** The account is the learner's own: the app loads and creates the learner profile */
  onMine: () => void;
  onSignOut: () => void;
}

/**
 * Shown once, before anything is saved, when a Google account with no learner profile signs in to
 * the learner app. Many parents sign in with their own Gmail for the child; that Gmail then becomes
 * a learner and can't open the parent area. "Of a parent" opens the parent area with it instead, so
 * no learner profile is ever made for it. Gender-neutral: nothing is known about who answers yet.
 */
export const WhoseGoogleAccountScreen: React.FC<WhoseGoogleAccountScreenProps> = ({ theme, email, onMine, onSignOut }) => (
  <div className={`min-h-screen w-full ${theme.pageBgClass} flex items-center justify-center p-6`}>
    <main className={`max-w-sm w-full rounded-3xl p-6 text-center space-y-4 ${theme.cardBgClass}`}>
      <h1 className="font-extrabold text-lg">של מי חשבון ה-Google הזה?</h1>
      {email && (
        <p dir="ltr" lang="en" className="text-sm font-bold break-all">
          {email}
        </p>
      )}
      <p className={`text-sm ${theme.mutedTextClass}`}>
        חשבון Google של הורה משמש לאזור ההורים: שם רואים דוח שבועי ומחברים את הילד או הילדה. לילד או לילדה פותחים שם
        משתמש משלהם.
      </p>
      <button
        type="button"
        onClick={() => {
          trackFunnel('google_whose_mine');
          onMine();
        }}
        className={`w-full min-h-11 rounded-2xl font-extrabold ${theme.primaryBtnClass}`}
      >
        שלי, אני הלומד/ת
      </button>
      <a
        href={PARENT_AREA_URL}
        onClick={() => trackFunnel('google_whose_parent')}
        className={`w-full min-h-11 rounded-2xl font-extrabold flex items-center justify-center ${theme.secondaryBtnClass}`}
      >
        של הורה: לאזור ההורים
      </a>
      <button type="button" onClick={onSignOut} className="min-h-[44px] px-2 text-xs font-bold underline opacity-80 hover:opacity-100">
        חזרה
      </button>
    </main>
  </div>
);
