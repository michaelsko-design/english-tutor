import React, { useEffect, useState } from 'react';
import { isParentSignupPending } from '../services/parentSignupPending';
import { User, onAuthStateChanged } from 'firebase/auth';
import App from '../App';
import { isParentRoute, parseParentParam } from '../data/parentLink';
import { parseParentProRoute } from '../data/parentProRoute';
import { trackFunnel } from '../services/analytics/funnel';
import { auth } from '../services/firebase';
import { getAccountKind } from '../services/accountService';
import { readAccountRole, writeAccountRole } from '../services/accountRole';
import { hasLearnerProfile, isParentAccount } from '../services/parentService';
import { lazyNamed } from '../utils/lazyNamed';
import { retryOnDenied } from '../utils/retryOnDenied';
import { ScreenLoading } from './ScreenLoading';

// The parent area is a separate, lazy screen: it never starts the learner app or its cloud sync
const ParentPortal = lazyNamed(() => import('./parent/ParentPortal'), 'ParentPortal');

// The owner's stats page (`?owner`): lazy, separate from the learner app; the server checks the owner
const OwnerDashboard = lazyNamed(() => import('./owner/OwnerDashboard'), 'OwnerDashboard');
// Two doors to the same page: `/?owner` (browser) and `/owner/` (the installable mini-app, owner/index.html)
export const isOwnerRoute = (pathname: string, search: string): boolean =>
  /^\/owner\/?$/.test(pathname) || new URLSearchParams(search).has('owner');

type Screen = 'checking' | 'app' | 'parent';

/**
 * An account that is a parent's (marked when it signed in to the parent area: Google, or a parent
 * username account) opens the parent area, not the learner's onboarding. Everyone else, including
 * signed-out visitors, guests and username + PIN learners, goes straight to the app.
 */
/** How long a username account's open waits for the parent-marker check */
export const PASSWORD_ROLE_CHECK_MS = 2500;
/** A refused marker read right after a sign-in (another tab not caught up yet): read again this often */
const ROLE_DENIED_RETRY_MS = 700;
const ROLE_DENIED_RETRIES = 2;
const readParentMarker = (uid: string) =>
  retryOnDenied(() => isParentAccount(uid), ROLE_DENIED_RETRIES, ROLE_DENIED_RETRY_MS);

/** The promise's value, or null when it takes longer than `ms` */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

async function resolveScreen(user: User | null): Promise<Screen> {
  if (!user || user.isAnonymous) return 'app';
  const cached = readAccountRole(user.uid);
  if (cached) return cached === 'parent' ? 'parent' : 'app';
  try {
    // A username account is a learner's unless it carries the parent marker (parent username
    // accounts, 2026-12-12); checked once per device, then remembered
    // A slow or offline phone does not keep a learner waiting: past the limit the app opens, nothing is
    // remembered, and the next open asks again
    if (getAccountKind(user) === 'password') {
      // A parent sign-up still being finished (here or in another tab): never a learner
      if (isParentSignupPending(user.email)) return 'parent';
      const isParent = await withTimeout(readParentMarker(user.uid), PASSWORD_ROLE_CHECK_MS);
      if (isParent === null) return 'app';
      writeAccountRole(user.uid, isParent ? 'parent' : 'learner');
      return isParent ? 'parent' : 'app';
    }
    // The parent marker wins: a parent account never becomes a learner (firestore.rules refuses it
    // a new learner profile), even one that got a profile before that rule
    if (await readParentMarker(user.uid)) {
      writeAccountRole(user.uid, 'parent');
      return 'parent';
    }
    if (await hasLearnerProfile(user.uid)) {
      writeAccountRole(user.uid, 'learner');
      return 'app';
    }
  } catch {
    // Offline or no access: open the app, which handles its own sign-in
  }
  return 'app';
}

export const AppRoot: React.FC = () => {
  if (isOwnerRoute(window.location.pathname, window.location.search)) {
    return (
      <React.Suspense fallback={<ScreenLoading />}>
        <OwnerDashboard />
      </React.Suspense>
    );
  }
  return <LearnerOrParentRoot />;
};

const LearnerOrParentRoot: React.FC = () => {
  const isParentView = isParentRoute(window.location.search);
  const [screen, setScreen] = useState<Screen>(isParentView ? 'parent' : 'checking');

  // The funnel: count a parent opening an invite link (`/?parent` alone is a returning parent)
  useEffect(() => {
    const { search } = window.location;
    if (!isParentView || parseParentParam(search) === null) return;
    trackFunnel('parent_link_open');
    if (parseParentProRoute(search).hasProIntent) trackFunnel('parent_pro_link_open');
  }, [isParentView]);

  useEffect(() => {
    if (isParentView) return undefined;
    if (!auth) {
      setScreen('app');
      return undefined;
    }
    let isCancelled = false;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      void resolveScreen(user).then((next) => {
        if (!isCancelled) setScreen(next);
      });
    });
    return () => {
      isCancelled = true;
      unsubscribe();
    };
  }, [isParentView]);

  if (screen === 'checking') return <ScreenLoading />;
  if (screen === 'app') return <App />;
  return (
    <React.Suspense fallback={<ScreenLoading />}>
      <ParentPortal initialCode={parseParentParam(window.location.search)} />
    </React.Suspense>
  );
};
