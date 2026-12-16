import React, { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../../services/firebase';
import { writeAccountRole } from '../../services/accountRole';
import { trackFunnel } from '../../services/analytics/funnel';
import { APP_NAME } from '../../config/appInfo';
import type { GradeId } from '../../types/learner';
import type { ThemeDefinition } from '../../themes/themeRegistry';
import { normalizeIdentifierToEmail, pinToPassword } from '../../utils/username';
import { ShareTextActions } from '../ShareTextActions';
import type { NewChildAccount } from './AddChildPanel';

interface ChildHandoverProps {
  child: NewChildAccount;
  theme: ThemeDefinition;
  /** `resend`: details sent again from the child's card, with a new PIN (2026-12-13) */
  variant?: 'new' | 'resend';
  onDone: () => void;
  /** Leaves the parent area for the learner app (a page load); injectable for tests */
  openLearnerApp?: () => void;
}

const buttonClass = 'w-full min-h-11 px-4 rounded-2xl text-sm font-extrabold';
const YOUNG_HANDOVER_GRADES: ReadonlySet<GradeId> = new Set(['grade-1', 'grade-2', 'grade-3']);

/** Grades 1–3 usually play on a parent's or shared device; Grade 4+ usually have their own phone. */
export function prefersStartOnThisPhone(gradeId?: GradeId): boolean {
  return !gradeId || YOUNG_HANDOVER_GRADES.has(gradeId);
}

/** The message the parent sends to the child's own phone: the pre-filled link, the username and the PIN */
export function buildHandoverMessage(
  child: Pick<NewChildAccount, 'name' | 'username' | 'pin'>,
  origin: string,
  variant: 'new' | 'resend' = 'new'
): string {
  const opening = variant === 'new' ? `${child.name}, פתחתי לך חשבון ב-${APP_NAME} ללמוד אנגלית!` : `${child.name}, הנה הפרטים לכניסה ל-${APP_NAME}:`;
  return [
    opening,
    `נכנסים כאן: ${origin}/?u=${encodeURIComponent(child.username)}`,
    `שם משתמש: ${child.username}`,
    `קוד סודי: ${child.pin}`,
  ].join('\n');
}

/** Sign-in reminder message when sharing from the child's card without resetting the PIN. */
export function buildSignInLinkMessage(childName: string, origin: string): string {
  return [
    `${childName}, הנה הקישור לכניסה ל-${APP_NAME}:`,
    `${origin}/`,
    'נכנסים עם שם המשתמש והקוד הסודי שלך.',
  ].join('\n');
}

/**
 * Right after the parent opened the child's account (step 4 of the parent-first plan): start the
 * child here, on this phone (the app signs in as the child and opens the learner app, where the
 * reminder ask and the first mission come first), or send the sign-in to the child's own phone. The
 * PIN is shown only here; later the parent can set a new one from the child's card.
 */
export const ChildHandover: React.FC<ChildHandoverProps> = ({
  child,
  theme,
  variant = 'new',
  onDone,
  openLearnerApp = () => window.location.assign('/'),
}) => {
  const [isBusy, setIsBusy] = useState(false);
  const [errorHe, setErrorHe] = useState<string | null>(null);
  const startHereFirst =
    variant === 'new' ? prefersStartOnThisPhone(child.gradeId) : Boolean(child.gradeId && prefersStartOnThisPhone(child.gradeId));

  const handleStartHere = async () => {
    if (!auth) return;
    setIsBusy(true);
    setErrorHe(null);
    trackFunnel('parent_handover_here');
    try {
      // Replaces the parent's sign-in on this phone with the child's
      await signInWithEmailAndPassword(auth, normalizeIdentifierToEmail(child.username), pinToPassword(child.pin));
      writeAccountRole(child.childUid, 'learner');
      openLearnerApp();
    } catch (error) {
      console.warn('[parent] starting the child here failed:', (error as { code?: string })?.code ?? 'unknown');
      setErrorHe('לא הצלחנו להיכנס לחשבון של הילד או הילדה. בדקו את החיבור ונסו שוב.');
      setIsBusy(false);
    }
  };

  const credentialsBox = (
    <div className="space-y-2">
      <p className="text-sm font-bold">כך נכנסים לאפליקציה. כדאי לשמור את הפרטים:</p>
      <dl className={`grid grid-cols-2 gap-2 p-3 rounded-2xl text-sm font-bold ${theme.inputBgClass}`}>
        <dt>שם משתמש</dt>
        <dd dir="ltr" lang="en" className="font-black text-left">
          {child.username}
        </dd>
        <dt>קוד סודי</dt>
        <dd dir="ltr" className="font-black tracking-widest text-left">
          {child.pin}
        </dd>
      </dl>
    </div>
  );

  const shareBlock = (isPrimary: boolean) => (
    <div className="space-y-1.5">
      <p className="text-sm font-bold">
        {isPrimary
          ? `שולחים ל${child.name} קישור מהיר לטלפון (שם המשתמש כבר ממולא, רק להקליד קוד סודי):`
          : 'או שולחים לטלפון אחר:'}
      </p>
      <ShareTextActions
        text={buildHandoverMessage(child, window.location.origin, variant)}
        shareTitle={APP_NAME}
        shareLabel="שליחה"
        copyLabel="העתקה"
        copiedLabel="הועתק!"
        copyFailedLabel="ההעתקה לא הצליחה"
        theme={theme}
        variant={isPrimary ? 'primary' : 'secondary'}
        onShare={() => trackFunnel('parent_handover_share')}
      />
    </div>
  );

  const startHereBlock = (isPrimary: boolean) => (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={isBusy}
        onClick={() => void handleStartHere()}
        className={`${buttonClass} ${isPrimary ? theme.primaryBtnClass : theme.secondaryBtnClass} disabled:opacity-50`}
      >
        {isBusy ? 'נכנסים…' : isPrimary ? 'מתחילים עכשיו בטלפון הזה (5 דקות ניסיון ביחד)' : 'או מתחילים כאן, בטלפון הזה'}
      </button>
      <p className={`text-xs font-bold ${theme.mutedTextClass}`}>
        {isPrimary
          ? 'מנסים יחד משימה קצרה של 3 שלבים — ותמיד אפשר לחזור לאזור ההורים דרך ההגדרות.'
          : `הטלפון יעבור לחשבון של ${child.name} (אפשר לחזור לאזור ההורים דרך ההגדרות).`}
      </p>
    </div>
  );

  return (
    <section className={`p-4 rounded-3xl space-y-3 ${theme.cardBgClass}`} aria-label={variant === 'new' ? 'החשבון מוכן' : 'פרטי הכניסה'}>
      <h2 className="text-base font-extrabold">
        {variant === 'new' ? `החשבון של ${child.name} מוכן ומחובר אליכם 🎉` : `פרטי הכניסה של ${child.name}`}
      </h2>
      {startHereFirst ? (
        <>
          {startHereBlock(true)}
          {credentialsBox}
          {shareBlock(false)}
        </>
      ) : (
        <>
          {shareBlock(true)}
          {credentialsBox}
          {startHereBlock(false)}
        </>
      )}
      {errorHe && (
        <p role="alert" className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
          {errorHe}
        </p>
      )}
      <button type="button" onClick={onDone} className={`${buttonClass} ${theme.secondaryBtnClass}`}>
        סיום, חזרה לאזור ההורים
      </button>
    </section>
  );
};
