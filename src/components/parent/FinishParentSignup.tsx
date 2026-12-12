import React, { useState } from 'react';
import type { ThemeDefinition } from '../../themes/themeRegistry';
import type { ParentConsent } from '../../services/parentService';
import { ParentAgreement } from './ParentAgreement';
import { buildParentConsent } from './pendingParentConsent';

interface FinishParentSignupProps {
  theme: ThemeDefinition;
  /** Saves the parent marker with the agreement; throws when it could not */
  onFinish: (consent: ParentConsent) => Promise<void>;
  onSignOut: () => void;
}

const buttonClass = 'w-full min-h-11 p-2.5 rounded-2xl text-sm font-extrabold';

/**
 * A parent username account whose sign-up was cut short (the tab closed, or the save failed) finishes
 * here with the agreement, instead of being locked out: it has no email to recover through.
 */
export const FinishParentSignup: React.FC<FinishParentSignupProps> = ({ theme, onFinish, onSignOut }) => {
  const [hasAgreed, setHasAgreed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorHe, setErrorHe] = useState<string | null>(null);

  const handleFinish = async () => {
    setIsBusy(true);
    setErrorHe(null);
    try {
      await onFinish(buildParentConsent());
    } catch {
      setErrorHe('לא הצלחנו לשמור. בדקו את החיבור ונסו שוב.');
      setIsBusy(false);
    }
  };

  return (
    <section className={`p-5 rounded-3xl space-y-3 ${theme.cardBgClass}`} aria-labelledby="finish-parent-title">
      <h2 id="finish-parent-title" className="text-lg font-extrabold text-center">
        עוד צעד אחד
      </h2>
      <p className="font-bold text-sm text-center">פתיחת חשבון ההורה לא הסתיימה. כדי לסיים, אשרו את התנאים:</p>
      <ParentAgreement theme={theme} hasAgreed={hasAgreed} onChange={setHasAgreed} />
      {errorHe && (
        <p role="alert" className="text-xs font-extrabold text-rose-700 dark:text-rose-300 text-center">
          {errorHe}
        </p>
      )}
      <button
        type="button"
        onClick={() => void handleFinish()}
        disabled={!hasAgreed || isBusy}
        className={`${buttonClass} ${theme.primaryBtnClass} disabled:opacity-50`}
      >
        {isBusy ? 'שומרים…' : 'סיום פתיחת החשבון'}
      </button>
      <button type="button" onClick={onSignOut} disabled={isBusy} className={`${buttonClass} ${theme.secondaryBtnClass}`}>
        התנתקות
      </button>
    </section>
  );
};
