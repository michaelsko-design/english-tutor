import React, { useEffect, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../../services/firebase';
import { getAccountKind } from '../../services/accountService';
import { writeAccountRole } from '../../services/accountRole';
import { hasLearnerProfile, hasLearnerUsername, isParentAccount, markParentAccount, type ParentConsent } from '../../services/parentService';
import { usernameFromEmail } from '../../utils/username';
import { isParentSignupRoute } from '../../data/parentLink';
import { resolveTheme } from '../../themes/themeRegistry';
import { IS_PRO_PLAN_VISIBLE } from '../../config/proTier';
import { parseParentProRoute } from '../../data/parentProRoute';
import { trackFunnel } from '../../services/analytics/funnel';
import { ParentHome } from './ParentHome';
import { ParentSignIn } from './ParentSignIn';
import { FinishParentSignup } from './FinishParentSignup';
import { buildParentConsent, readPendingConsent, savePendingConsent } from './pendingParentConsent';

interface ParentPortalProps {
  /** The code from the link (`/?parent=CODE`), when there is one */
  initialCode: string | null;
}

const theme = resolveTheme('cozy-studio');

/** `unfinished`: a parent username account whose marker was never saved (closed tab, failed write) */
type AccountCheck = 'checking' | 'ok' | 'not-google' | 'is-learner' | 'unfinished' | 'error';

const messageClass = 'p-5 rounded-3xl text-center space-y-3';

/**
 * Google accounts become parents on their first sign-in here (as before). A username account is a
 * parent's only when it already has the marker, or was just opened on this page's parent sign-up
 * (`consent` given): a learner's username account (it has a profile or a registered name) is never
 * turned into a parent. One with neither was a parent sign-up cut short: it may finish with the agreement.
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
      if (await hasLearnerProfile(user.uid)) return 'not-google';
      if (!consent) {
        // A learner registers its name; a parent username account never does
        const username = usernameFromEmail(user.email);
        return !username || (await hasLearnerUsername(username)) ? 'not-google' : 'unfinished';
      }
      await markParentAccount(user.uid, new Date(), consent);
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
  } catch {
    return 'error';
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

  useEffect(() => {
    if (!auth) {
      setUser(null);
      return undefined;
    }
    return onAuthStateChanged(auth, (next) => {
      setCheck('checking');
      setUser(next);
    });
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let isCancelled = false;
    // The agreement ticked on the sign-up (kept through Google's redirect); dropped only once it is saved
    const consent = readPendingConsent();
    void checkParentAccount(user, consent).then((result) => {
      if (result === 'ok') savePendingConsent(null);
      if (isCancelled) return;
      if (result === 'ok' && isProLink) trackFunnel('parent_pro_signin_done');
      setCheck(result);
    });
    return () => {
      isCancelled = true;
    };
  }, [user, isProLink]);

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
    if (user) writeAccountRole(user.uid, null);
    if (auth) void signOut(auth);
  };

  const shell = (children: React.ReactNode) => (
    <div className={`min-h-screen w-full ${theme.pageBgClass}`}>
      <main className="max-w-xl mx-auto p-4 space-y-4">
        <h1 className="text-xl font-extrabold">אזור הורים</h1>
        {children}
      </main>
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
          await markParentAccount(user.uid, new Date(), consent);
          writeAccountRole(user.uid, 'parent');
          savePendingConsent(null);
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

  return shell(<ParentHome user={user} theme={theme} initialCode={initialCode} onSignOut={handleSignOut} />);
};
