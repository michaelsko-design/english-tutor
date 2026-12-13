import React, { useEffect, useState } from 'react';
import { LogOut, Settings } from 'lucide-react';
import { User, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../../services/firebase';
import { getAccountKind } from '../../services/accountService';
import { writeAccountRole } from '../../services/accountRole';
import {
  finishParentAccount,
  hasLearnerProfile,
  hasLearnerUsername,
  isParentAccount,
  markParentAccount,
  readLearnerProfileState,
  type ParentConsent,
} from '../../services/parentService';
import { clearParentSignupPending, isParentSignupPending } from '../../services/parentSignupPending';
import { usernameFromEmail } from '../../utils/username';
import { isParentSignupRoute } from '../../data/parentLink';
import { APP_NAME } from '../../config/appInfo';
import { IS_PRO_PLAN_VISIBLE } from '../../config/proTier';
import { parseParentProRoute } from '../../data/parentProRoute';
import { trackFunnel } from '../../services/analytics/funnel';
import { PARENT_THEME } from './parentTheme';
import { ParentHome } from './ParentHome';
import { ParentSignIn } from './ParentSignIn';
import { FinishParentSignup } from './FinishParentSignup';
import { buildParentConsent, readPendingConsent, savePendingConsent } from './pendingParentConsent';

interface ParentPortalProps {
  /** The code from the link (`/?parent=CODE`), when there is one */
  initialCode: string | null;
}

const theme = PARENT_THEME;

/**
 * `unfinished`: a parent username account whose marker was never saved (closed tab, failed write).
 * `denied`: the rules refused a read, which right after a sign-in is often only another open tab of
 * this browser that has not seen the new sign-in yet (the tabs share one Firestore connection).
 */
type AccountCheck = 'checking' | 'ok' | 'not-google' | 'is-learner' | 'unfinished' | 'denied' | 'error';

const messageClass = 'p-5 rounded-3xl text-center space-y-3';
/** Another tab of this browser is finishing the parent sign-up: look again this often, this many times */
export const SIGNUP_RECHECK_MS = 1500;
const SIGNUP_RECHECK_LIMIT = 8;
/** A refused read right after a sign-in: try again this often, this many times, before the error */
export const DENIED_RETRY_MS = 1000;
const DENIED_RETRY_LIMIT = 3;

/**
 * Google accounts become parents on their first sign-in here (as before). A username account is a
 * parent's only when it already has the marker, or was just opened on this page's parent sign-up
 * (`consent` given): a learner's username account (a profile it played with, or a registered name) is
 * never turned into a parent. One with neither was a parent sign-up cut short, or one an older learner
 * tab gave an unused profile: it may finish with the agreement, and the unused profile is removed.
 */
async function checkParentAccount(user: User, consent: ParentConsent | null): Promise<AccountCheck> {
  const kind = getAccountKind(user);
  if (kind === 'guest') return 'not-google';
  try {
    if (kind === 'password') {
      if (await isParentAccount(user.uid)) {
        writeAccountRole(user.uid, 'parent');
        return 'ok';
      }
      // A learner who played has a used profile; one who registered a name is a learner too
      if ((await readLearnerProfileState(user.uid)) === 'used') return 'not-google';
      const username = usernameFromEmail(user.email);
      if (!username || (await hasLearnerUsername(username))) return 'not-google';
      if (!consent) return 'unfinished';
      await finishParentAccount(user.uid, consent);
      writeAccountRole(user.uid, 'parent');
      return 'ok';
    }
    // A Google learner has a profile; a real parent account has the marker instead
    if ((await hasLearnerProfile(user.uid)) && !(await isParentAccount(user.uid))) {
      writeAccountRole(user.uid, 'learner');
      return 'is-learner';
    }
    await markParentAccount(user.uid, new Date(), consent);
    // The app icon now opens this screen for this account (AppRoot)
    writeAccountRole(user.uid, 'parent');
    return 'ok';
  } catch (error) {
    // Only the error's code: it says which step failed, without anything about the account
    const code = (error as { code?: string })?.code ?? 'unknown';
    console.warn('[parent] account check failed:', code);
    return code === 'permission-denied' ? 'denied' : 'error';
  }
}

/**
 * The parent area (`/?parent`): a parent signs in or signs up with their own Google account, or a
 * parent username + password (`ParentSignIn`; `/?parent&signup=1` opens on the sign-up), joins a learner
 * with the code from the learner's settings, and reads the learner's weekly report. It is separate
 * from the learner app and never creates a learner profile.
 */
export const ParentPortal: React.FC<ParentPortalProps> = ({ initialCode }) => {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [check, setCheck] = useState<AccountCheck>('checking');
  const [isBusy, setIsBusy] = useState(false);
  const [errorHe, setErrorHe] = useState<string | null>(null);
  // A learner's Pro ask link: the parent's sign-in is counted as a step to paying
  const [isProLink] = useState(() => IS_PRO_PLAN_VISIBLE && parseParentProRoute(window.location.search).hasProIntent);
  const [isSignupStart] = useState(() => isParentSignupRoute(window.location.search));
  const [recheckCount, setRecheckCount] = useState(0);
  const [deniedCount, setDeniedCount] = useState(0);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useEffect(() => {
    if (!auth) {
      setUser(null);
      return undefined;
    }
    return onAuthStateChanged(auth, (next) => {
      setCheck('checking');
      setDeniedCount(0);
      setUser(next);
    });
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let isCancelled = false;
    // The agreement ticked on the sign-up (kept through Google's redirect); dropped only once it is saved
    const consent = readPendingConsent();
    let timer: ReturnType<typeof setTimeout> | undefined;
    void checkParentAccount(user, consent).then((result) => {
      if (result === 'ok') {
        // The agreement waits only on the sign-up: an account that just signed up
        if (consent) trackFunnel('parent_signup_done');
        savePendingConsent(null);
        clearParentSignupPending();
      }
      if (isCancelled) return;
      // The sign-up is still being finished in another tab (its marker is on the way): wait for it
      // instead of asking this tab to finish it again
      if (result === 'unfinished' && isParentSignupPending(user.email) && recheckCount < SIGNUP_RECHECK_LIMIT) {
        timer = setTimeout(() => setRecheckCount((count) => count + 1), SIGNUP_RECHECK_MS);
        return;
      }
      if (result === 'denied' && deniedCount < DENIED_RETRY_LIMIT) {
        timer = setTimeout(() => setDeniedCount((count) => count + 1), DENIED_RETRY_MS);
        return;
      }
      if (result === 'ok' && isProLink) trackFunnel('parent_pro_signin_done');
      setCheck(result === 'denied' ? 'error' : result);
    });
    return () => {
      isCancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [user, isProLink, recheckCount, deniedCount]);

  const handleSignIn = async (isSignup: boolean) => {
    if (!auth || !googleProvider) return;
    savePendingConsent(isSignup ? buildParentConsent() : null);
    setIsBusy(true);
    setErrorHe(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, googleProvider).catch(() => setErrorHe('הדפדפן חסם את חלון ההתחברות של Google.'));
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setErrorHe('לא הצלחנו להתחבר עם Google. בדקו את החיבור ונסו שוב.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleSignOut = () => {
    setIsSettingsOpen(false);
    if (user) writeAccountRole(user.uid, null);
    if (auth) void signOut(auth);
  };

  const shell = (children: React.ReactNode, showTopActions = false) => (
    <div className={`min-h-screen w-full ${theme.pageBgClass}`}>
      <header className={`sticky top-0 z-20 ${theme.hudBgClass}`}>
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <bdi dir="ltr" lang="en" className="block text-xs font-extrabold tracking-wide text-[#78716C] leading-none">
              {APP_NAME}
            </bdi>
            <h1 className="text-base font-extrabold text-[#1C1917] leading-tight mt-0.5">אזור הורים</h1>
          </div>
          {showTopActions && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="הגדרות"
                aria-expanded={isSettingsOpen}
                onClick={() => setIsSettingsOpen((open) => !open)}
                className={`h-10 w-10 rounded-full flex items-center justify-center text-[#57534E] hover:bg-[#EFEAE0] transition ${
                  isSettingsOpen ? 'bg-[#EFEAE0]' : ''
                }`}
              >
                <Settings className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="h-10 px-3 rounded-full flex items-center gap-1.5 text-xs font-bold text-[#44403C] bg-[#EFEAE0] hover:bg-[#E5DEC9] transition"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>התנתקות</span>
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="max-w-xl mx-auto p-4 space-y-4">{children}</main>
    </div>
  );

  if (user === undefined || (user && check === 'checking')) {
    return shell(
      <p role="status" className="font-bold">
        טוענים…
      </p>
    );
  }

  if (!user) {
    return shell(
      <ParentSignIn
        theme={theme}
        isSignupStart={isSignupStart}
        initialCode={initialCode}
        isGoogleBusy={isBusy || !auth}
        googleErrorHe={errorHe}
        onGoogle={(isSignup) => void handleSignIn(isSignup)}
        onUsernameSubmit={(isSignup) => {
          savePendingConsent(isSignup ? buildParentConsent() : null);
        }}
      />
    );
  }

  if (check === 'unfinished') {
    return shell(
      <FinishParentSignup
        theme={theme}
        onFinish={async (consent: ParentConsent) => {
          await finishParentAccount(user.uid, consent);
          writeAccountRole(user.uid, 'parent');
          trackFunnel('parent_signup_done');
          savePendingConsent(null);
          clearParentSignupPending();
          setCheck('ok');
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  if (check === 'not-google' || check === 'is-learner' || check === 'error') {
    const text =
      check === 'is-learner'
        ? 'חשבון ה-Google הזה משמש כחשבון של לומד או לומדת. כדי להיות הורה צריך להיכנס עם חשבון Google אחר.'
        : check === 'not-google'
          ? 'מחוברים כרגע לחשבון של לומד או לומדת. כדי להיכנס כהורה צריך להתנתק ולהיכנס עם החשבון של ההורה.'
          : 'לא הצלחנו לבדוק את החשבון. בדקו את החיבור ונסו שוב.';
    return shell(
      <section role="alert" className={`${messageClass} ${theme.cardBgClass}`}>
        <p className="font-bold text-sm">{text}</p>
        {check === 'error' && (
          <button
            type="button"
            onClick={() => {
              setCheck('checking');
              setDeniedCount(0);
              setRecheckCount((count) => count + 1);
            }}
            className={`w-full min-h-11 p-2.5 rounded-2xl text-sm font-extrabold ${theme.primaryBtnClass}`}
          >
            נסו שוב
          </button>
        )}
        <button
          type="button"
          onClick={handleSignOut}
          className={`w-full min-h-11 p-2.5 rounded-2xl text-sm font-extrabold ${theme.secondaryBtnClass}`}
        >
          התנתקות
        </button>
      </section>
    );
  }

  return shell(
    <ParentHome
      user={user}
      theme={theme}
      initialCode={initialCode}
      isSettingsOpen={isSettingsOpen}
      onCloseSettings={() => setIsSettingsOpen(false)}
      onSignOut={handleSignOut}
    />,
    true
  );
};
