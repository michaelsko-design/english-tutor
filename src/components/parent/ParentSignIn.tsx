import React, { useEffect, useState } from 'react';
import { trackFunnel } from '../../services/analytics/funnel';
import type { ThemeDefinition } from '../../themes/themeRegistry';
import { PRIVACY_CONTACT_EMAIL } from '../../config/appInfo';
import { LegalQuickLinks } from '../LegalQuickLinks';
import { ParentAgreement } from './ParentAgreement';
import {
  PARENT_PASSWORD_MIN_LENGTH,
  submitParentCredentials,
  type ParentUsernameMode,
} from '../../services/parentUsernameAuth';

interface ParentSignInProps {
  theme: ThemeDefinition;
  /** Opened from the parents' page (`/?parent&signup=1`): the sign-up, with the parent's agreement */
  isSignupStart: boolean;
  /** The code from the link, shown so the parent knows it was kept */
  initialCode: string | null;
  isGoogleBusy: boolean;
  googleErrorHe: string | null;
  /** Google sign-in; `isSignup` when the parent ticked the agreement on the sign-up */
  onGoogle: (isSignup: boolean) => void;
  /** Called just before a username sign-up or sign-in, so the portal keeps the agreement only for a sign-up */
  onUsernameSubmit: (isSignup: boolean) => void;
}

const inputClass = 'w-full min-h-11 p-2.5 rounded-2xl text-sm font-bold border border-current/20 bg-white/80 dark:bg-slate-900/60';

/**
 * The signed-out parent area: Google is the main way in, and "no Google? choose a username" a smaller
 * fallback (owner decision 2026-12-12). On the sign-up the parent agrees to the terms and the privacy
 * notice first, for both ways.
 */
export const ParentSignIn: React.FC<ParentSignInProps> = ({
  theme,
  isSignupStart,
  initialCode,
  isGoogleBusy,
  googleErrorHe,
  onGoogle,
  onUsernameSubmit,
}) => {
  const [isSignup, setIsSignup] = useState(isSignupStart);
  const [hasAgreed, setHasAgreed] = useState(false);
  const [isUsernameOpen, setIsUsernameOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isShowingPassword, setIsShowingPassword] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [usernameErrorHe, setUsernameErrorHe] = useState<string | null>(null);

  // The funnel: a parent saw the sign-up (once per visit of this screen in sign-up mode)
  useEffect(() => {
    if (isSignup) trackFunnel('parent_signup_view');
  }, [isSignup]);

  const mode: ParentUsernameMode = isSignup ? 'signup' : 'signin';
  const isBlockedByAgreement = isSignup && !hasAgreed;

  const handleUsernameSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isBlockedByAgreement) return;
    setIsSending(true);
    setUsernameErrorHe(null);
    onUsernameSubmit(mode === 'signup');
    const result = await submitParentCredentials(mode, username, password);
    // On success the portal moves on by itself (it hears the new sign-in)
    if (!result.ok) {
      setUsernameErrorHe(result.errorHe);
      setIsSending(false);
    }
  };

  const switchMode = () => {
    setIsSignup((value) => !value);
    setUsernameErrorHe(null);
  };

  return (
    <section className={`p-5 rounded-3xl space-y-3 ${theme.cardBgClass}`}>
      <h2 className="text-lg font-extrabold text-center">{isSignup ? 'הרשמה להורים' : 'כניסה להורים'}</h2>
      <p className="font-bold text-sm text-center">
        {isSignup
          ? 'נרשמים פעם אחת, ואז פותחים חשבון לילד או לילדה, מקבלים דוח שבועי ותזכורת לתרגול.'
          : 'כאן הורים רואים דוח שבועי של ההתקדמות באנגלית. נכנסים עם החשבון של ההורה (לא של הילד או הילדה).'}
      </p>
      {initialCode && (
        <p className="text-sm font-bold text-center">
          קוד ההורים: <span dir="ltr" lang="en" className="font-black tracking-widest">{initialCode}</span>
        </p>
      )}

      {isSignup && <ParentAgreement theme={theme} hasAgreed={hasAgreed} onChange={setHasAgreed} />}

      {googleErrorHe && (
        <p role="alert" className="text-xs font-extrabold text-rose-700 dark:text-rose-300 text-center">
          {googleErrorHe}
        </p>
      )}
      <button
        type="button"
        disabled={isGoogleBusy || isBlockedByAgreement}
        onClick={() => onGoogle(isSignup)}
        className={`w-full min-h-11 p-2.5 rounded-2xl text-sm font-extrabold disabled:opacity-50 ${theme.primaryBtnClass}`}
      >
        {isSignup ? 'הרשמה עם Google' : 'כניסה עם Google'}
      </button>

      {!isUsernameOpen ? (
        <button
          type="button"
          onClick={() => setIsUsernameOpen(true)}
          className={`block mx-auto min-h-11 px-2 text-xs font-bold underline ${theme.mutedTextClass}`}
        >
          {isSignup ? 'אין לכם Google? בחרו שם משתמש' : 'נרשמתם עם שם משתמש? כניסה כאן'}
        </button>
      ) : (
        <form onSubmit={(e) => void handleUsernameSubmit(e)} className="space-y-2 border-t border-current/10 pt-3" noValidate>
          <label className="block text-sm font-bold" htmlFor="parent-username">
            שם משתמש (אותיות באנגלית וספרות)
          </label>
          <input
            id="parent-username"
            dir="ltr"
            lang="en"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={inputClass}
          />
          <label className="block text-sm font-bold" htmlFor="parent-password">
            {isSignup ? `סיסמה (לפחות ${PARENT_PASSWORD_MIN_LENGTH} תווים)` : 'סיסמה'}
          </label>
          <div className="flex gap-2">
            <input
              id="parent-password"
              dir="ltr"
              type={isShowingPassword ? 'text' : 'password'}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => setIsShowingPassword((value) => !value)}
              className={`shrink-0 min-h-11 px-3 rounded-2xl text-xs font-extrabold ${theme.secondaryBtnClass}`}
            >
              {isShowingPassword ? 'הסתרה' : 'הצגה'}
            </button>
          </div>
          {isSignup && (
            <p className={`text-xs font-bold ${theme.mutedTextClass}`}>
              אין איפוס סיסמה במייל, כי אין מייל בחשבון. כדאי לשמור את הסיסמה. שכחתם? כתבו ל-
              <span dir="ltr" lang="en">{PRIVACY_CONTACT_EMAIL}</span> את שם המשתמש שלכם, ואת שם המשתמש והקוד הסודי של
              ילד או ילדה שמחוברים לחשבון: כך נדע שהחשבון שלכם.
            </p>
          )}
          {usernameErrorHe && (
            <p role="alert" className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
              {usernameErrorHe}
            </p>
          )}
          <button
            type="submit"
            disabled={isSending || isBlockedByAgreement}
            className={`w-full min-h-11 p-2.5 rounded-2xl text-sm font-extrabold disabled:opacity-50 ${theme.secondaryBtnClass}`}
          >
            {isSending ? 'רגע…' : isSignup ? 'פתיחת חשבון הורה' : 'כניסה'}
          </button>
        </form>
      )}

      <button type="button" onClick={switchMode} className="block mx-auto min-h-11 px-2 text-sm font-bold underline">
        {isSignup ? 'כבר רשומים? כניסה' : 'חדשים כאן? הרשמה להורים'}
      </button>
      {/* A child who opened the parents' link switches to the children's sign-in here (owner, 2026-12-13) */}
      <a href="/" className="block min-h-11 py-2.5 text-sm font-extrabold underline text-center">
        ילד או ילדה? לכניסה של הלומדים
      </a>
      <div className="flex flex-wrap justify-center gap-x-4 empty:hidden">
        <LegalQuickLinks />
      </div>
    </section>
  );
};
