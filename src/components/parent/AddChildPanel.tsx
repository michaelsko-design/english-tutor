import React, { useEffect, useRef, useState } from 'react';
import type { ThemeDefinition } from '../../themes/themeRegistry';
import { SUPPORTED_GRADES, type GradeId, type LearnerGender } from '../../types/learner';
import {
  addParentAgreement,
  createChildForParent,
  hasParentAgreement,
  validateNewChild,
  type NewChildDetails,
} from '../../services/parentChildService';
import { trackFunnel } from '../../services/analytics/funnel';
import { NEW_PIN_LENGTH, suggestUsername } from '../../utils/username';
import { ParentAgreement } from './ParentAgreement';
import { buildParentConsent } from './pendingParentConsent';

/** What the hand-over screen needs once the account is open (the PIN is shown there once) */
export interface NewChildAccount {
  childUid: string;
  name: string;
  username: string;
  pin: string;
}

interface AddChildPanelProps {
  parentUid: string;
  theme: ThemeDefinition;
  onCreated: (child: NewChildAccount) => void;
  /** Absent when there is no child yet (the panel is the main thing on the screen) */
  onCancel?: () => void;
}

const fieldClass = 'mt-1 w-full px-3 py-2.5 rounded-xl text-base font-bold outline-none';
const buttonClass = 'min-h-11 px-4 rounded-2xl text-sm font-extrabold';
const DEFAULT_GRADE: GradeId = 'grade-3';

/**
 * The parent opens their child's account (step 3 of the parent-first plan): the child's name, gender,
 * grade and Shabbat, the username and 4-digit PIN the child signs in with. A parent marked before the
 * parent sign-up stored an agreement ticks it here first. The parent confirms being the parent.
 */
export const AddChildPanel: React.FC<AddChildPanelProps> = ({ parentUid, theme, onCreated, onCancel }) => {
  const [name, setName] = useState('');
  const [gender, setGender] = useState<LearnerGender>('girl');
  const [gradeId, setGradeId] = useState<GradeId>(DEFAULT_GRADE);
  const [isShabbatObserver, setIsShabbatObserver] = useState(false);
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [isGuardian, setIsGuardian] = useState(false);
  const [needsAgreement, setNeedsAgreement] = useState(false);
  const [hasAgreed, setHasAgreed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorHe, setErrorHe] = useState<string | null>(null);
  const isUsernameEditedRef = useRef(false);
  // Fixed per panel, so the suggestion only changes with the name
  const [suggestionSeed] = useState(() => Math.random());

  useEffect(() => {
    let isCancelled = false;
    hasParentAgreement(parentUid)
      .then((hasIt) => {
        if (!isCancelled) setNeedsAgreement(!hasIt);
      })
      .catch(() => {
        // Unknown: asking again does no harm
        if (!isCancelled) setNeedsAgreement(true);
      });
    return () => {
      isCancelled = true;
    };
  }, [parentUid]);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!isUsernameEditedRef.current) setUsername(value.trim() ? suggestUsername(value, () => suggestionSeed) : '');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const details: NewChildDetails = { name, gender, gradeId, isShabbatObserver, username, pin };
    const invalidHe = validateNewChild(details);
    if (invalidHe) return setErrorHe(invalidHe);
    setIsBusy(true);
    setErrorHe(null);
    try {
      if (needsAgreement) {
        await addParentAgreement(parentUid, buildParentConsent());
        setNeedsAgreement(false);
      }
      const result = await createChildForParent(parentUid, details);
      if (!result.ok) return setErrorHe(result.errorHe);
      trackFunnel('parent_child_created');
      onCreated({ childUid: result.value.link.childUid, name: name.trim(), username: result.value.username, pin });
    } catch (error) {
      console.warn('[parent] adding a child failed:', (error as { code?: string })?.code ?? 'unknown');
      setErrorHe('לא הצלחנו לשמור. בדקו את החיבור ונסו שוב.');
    } finally {
      setIsBusy(false);
    }
  };

  const canSubmit = !isBusy && isGuardian && (!needsAgreement || hasAgreed);

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className={`p-4 rounded-3xl space-y-3 ${theme.cardBgClass}`} aria-label="פתיחת חשבון לילד או לילדה">
      <h2 className="text-base font-extrabold">פתיחת חשבון לילד או לילדה</h2>
      <p className={`text-sm font-bold ${theme.mutedTextClass}`}>
        ממלאים פעם אחת, והחשבון מחובר אליכם מיד: תראו את ההתקדמות ותקבלו את הדוח השבועי.
      </p>
      <label className="block text-sm font-bold">
        השם של הילד או הילדה
        <input type="text" value={name} maxLength={24} onChange={(e) => handleNameChange(e.target.value)} className={`${fieldClass} ${theme.inputBgClass}`} />
      </label>
      <fieldset className="text-sm font-bold">
        <legend>פונים אל הילד או הילדה כ:</legend>
        <div className="mt-1 flex gap-2">
          {(['girl', 'boy'] as const).map((value) => (
            <label key={value} className={`flex-1 flex items-center justify-center gap-2 min-h-11 rounded-xl ${theme.inputBgClass}`}>
              <input type="radio" name="child-gender" checked={gender === value} onChange={() => setGender(value)} className="w-4 h-4" />
              {value === 'girl' ? 'בת' : 'בן'}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm font-bold">
        כיתה
        <select value={gradeId} onChange={(e) => setGradeId(e.target.value as GradeId)} className={`${fieldClass} ${theme.inputBgClass}`}>
          {SUPPORTED_GRADES.map((grade) => (
            <option key={grade.id} value={grade.id}>
              {grade.labelHe}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" checked={isShabbatObserver} onChange={(e) => setIsShabbatObserver(e.target.checked)} className="w-5 h-5 shrink-0" />
        שישי ושבת בלי לחץ (הרצף מוגן אוטומטית בימי שישי ושבת)
      </label>
      <label className="block text-sm font-bold">
        שם משתמש לכניסה (אותיות באנגלית וספרות)
        <input
          type="text"
          dir="ltr"
          lang="en"
          autoCapitalize="none"
          autoComplete="off"
          value={username}
          onChange={(e) => {
            isUsernameEditedRef.current = true;
            setUsername(e.target.value);
          }}
          className={`${fieldClass} ${theme.inputBgClass}`}
        />
      </label>
      <label className="block text-sm font-bold">
        קוד סודי לכניסה ({NEW_PIN_LENGTH} ספרות)
        <input
          type="text"
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          maxLength={NEW_PIN_LENGTH}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          className={`${fieldClass} tracking-widest ${theme.inputBgClass}`}
        />
      </label>
      <label className="flex items-start gap-2 text-xs sm:text-sm font-bold">
        <input type="checkbox" checked={isGuardian} onChange={(e) => setIsGuardian(e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0" />
        אני ההורה או האפוטרופוס של הילד או הילדה, ואני מאשר/ת לפתוח לו או לה חשבון.
      </label>
      {needsAgreement && <ParentAgreement theme={theme} hasAgreed={hasAgreed} onChange={setHasAgreed} />}
      {errorHe && (
        <p role="alert" className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
          {errorHe}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={!canSubmit} className={`${buttonClass} flex-1 ${theme.primaryBtnClass} disabled:opacity-50`}>
          {isBusy ? 'פותחים…' : 'פתיחת החשבון'}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={`${buttonClass} ${theme.secondaryBtnClass}`}>
            ביטול
          </button>
        )}
      </div>
    </form>
  );
};
