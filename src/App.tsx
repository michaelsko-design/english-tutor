import React, { Suspense, useEffect, useRef, useState } from 'react';
import { isParentSignupPending } from './services/parentSignupPending';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  AuthUserSummary,
  CloudSyncStatus,
  LearnerProfile,
} from './types/learner';
import { auth, db, isFirebaseConfigured } from './services/firebase';
import {
  buildLoginProfile,
  mergeLearnerProfiles,
  migrateAndSyncProfileOnLogin,
  saveProfileToFirestore,
} from './services/cloudSync';
import { recordDiamondChange } from './data/diamondLedger';
import { useDailyQuestCarryOver } from './hooks/useDailyQuestCarryOver';
import { QuestCarryOverToast } from './components/home/QuestCarryOverToast';
import { createProfileSaveQueue } from './services/profileSaveQueue';
import { getDeviceId } from './utils/deviceId';
import { DashboardView } from './components/DashboardView';
import { AuthModal } from './components/AuthModal';
import { AppLogo } from './components/AppLogo';
import { addActiveSeconds, recordActivityLog } from './data/activityLog';
import { useActiveTimeTracker } from './hooks/useActiveTimeTracker';
import { getFirstLaunchSteps } from './data/homeBase';
import { resolveLearnerTheme } from './data/proGate';
import { ProAccessContext, useLearnerProAccess } from './hooks/useProAccess';
import { useFriendPresence } from './hooks/useFriendPresence';
import { useStopSpeechOnButtonPress } from './hooks/useSpeech';
import { useReportSnapshotPublisher } from './hooks/useReportSnapshotPublisher';
import { useReminderSync } from './hooks/useReminderSync';
import { useLoginReminderAsk } from './hooks/useLoginReminderAsk';
import { clearReminderAskSession } from './services/push/reminderAskSession';
import { ReminderAskScreen } from './components/home/ReminderAskScreen';
import { useStickerImageSync } from './hooks/useStickerImageSync';
import { usePendingInvite } from './hooks/usePendingInvite';
import { CloudLoadErrorScreen } from './components/CloudLoadErrorScreen';
import { WhoseGoogleAccountScreen } from './components/auth/WhoseGoogleAccountScreen';
import { checkGoogleAccount } from './services/googleAccountCheck';
import { writeAccountRole } from './services/accountRole';
import { AccessGateScreen } from './components/AccessGateScreen';
import { isAccessDeniedError } from './services/accessService';
import { ScreenLoading } from './components/ScreenLoading';
import { lazyNamed } from './utils/lazyNamed';
import { setListenerGender } from './services/tts';
import { HebrewAudioContext, playsHebrewAloud, startsWithLettersLesson } from './data/hebrewAudio';
import { AccountResult, deleteAccount } from './services/accountService';
import { DEFAULT_PROFILE, WELCOME_GIFT_DIAMONDS } from './data/defaultProfile';
import { flushAnalytics, setAnalyticsContext, trackEvent } from './services/analytics';
import { trackFunnel } from './services/analytics/funnel';
import { currentNewAccount, recordSignup } from './services/signupService';
import { getStoredAttribution } from './data/attribution';
import { clearSignupDraft, takeSignupDraft } from './data/signupDraft';
import { getCurrentStreak } from './data/streak';
import { toLocalDateStr } from './utils/dates';
import { applyBasicsToProfile } from './utils/applyBasicsToProfile';
import { isUnreadableProfile, parseStoredProfile } from './services/localProfile';
import { forgetUnsyncedProfile, readUnsyncedProfile, rememberUnsyncedProfile, resolveLoginProfile } from './services/unsyncedProfile';

// Screens most visits never open load in their own chunks
const OnboardingView = lazyNamed(() => import('./components/OnboardingView'), 'OnboardingView');
const SettingsView = lazyNamed(() => import('./components/settings/SettingsView'), 'SettingsView');
const FirstLaunchGreeting = lazyNamed(() => import('./components/home/FirstLaunchGreeting'), 'FirstLaunchGreeting');
const FirstWinScreen = lazyNamed(() => import('./components/home/FirstWinScreen'), 'FirstWinScreen');

const STORAGE_KEY = 'english_tutor_learner_profile_v2';
/** Where unreadable saved text is kept before the next save replaces it */
const CORRUPT_BACKUP_KEY = 'english_tutor_learner_profile_v2_corrupt';
/** A burst of changes is saved to the cloud this long after the last one */
const SAVE_DELAY_MS = 1000;

export function App() {
  const [profile, setProfile] = useState<LearnerProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const loaded = parseStoredProfile(saved);
        if (isUnreadableProfile(saved)) localStorage.setItem(CORRUPT_BACKUP_KEY, saved);
        return loaded;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PROFILE;
  });

  const [isEditingOnboarding, setIsEditingOnboarding] = useState<boolean>(false);
  /** The first mission that opens by itself after the welcome chest (this session only); grades 1–3 get the letters mission, cut short */
  const [isOfferingFirstMission, setIsOfferingFirstMission] = useState<boolean>(false);
  /** After that mission is finished: the celebration and the reminder ask (this session only) */
  const [isOfferingFirstWin, setIsOfferingFirstWin] = useState<boolean>(false);
  // The first win's "next mission" button: the home screen opens the suggested mission once
  const [isOpeningNextMission, setIsOpeningNextMission] = useState<boolean>(false);
  // The settings' "which level fits me" button: the home screen opens the placement test once
  const [isOpeningPlacement, setIsOpeningPlacement] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [isAuthInitializing, setIsAuthInitializing] = useState<boolean>(isFirebaseConfigured);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('local-only');
  /** The first cloud read after sign-in failed: nothing is saved until it succeeds */
  const [isCloudLoadFailed, setIsCloudLoadFailed] = useState<boolean>(false);
  /** Closed early-tester phase: the account is not allowed yet and must enter its invite code */
  const [isAccessDenied, setIsAccessDenied] = useState<boolean>(false);
  const isCloudLoadedRef = useRef<boolean>(false);
  const retryCloudLoadRef = useRef<(() => void) | null>(null);
  /** A new Google account waits for "whose account is this?" before its profile is loaded (and made) */
  const [isAskingWhoseAccount, setIsAskingWhoseAccount] = useState<boolean>(false);
  const continueAsLearnerRef = useRef<(() => void) | null>(null);
  const [pendingInviteCode, clearPendingInvite] = usePendingInvite();

  const profileRef = useRef<LearnerProfile>(profile);
  // One cloud write per burst of changes; flushed when the app is hidden or closed
  const saveQueueRef = useRef(createProfileSaveQueue(saveProfileToFirestore, SAVE_DELAY_MS, setSyncStatus));

  useEffect(() => {
    const flush = () => saveQueueRef.current.flush();
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flushWhenHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flushWhenHidden);
    };
  }, []);
  profileRef.current = profile;

  // Pressing any button (e.g. "next") cuts off the reading in progress
  useStopSpeechOnButtonPress();

  // The Hebrew voice says words like "בנית" in the learner's form (banit / banita)
  useEffect(() => setListenerGender(profile.gender), [profile.gender]);

  // Always mirror profile to localStorage when logged in for instant offline access
  useEffect(() => {
    try {
      localStorage.removeItem('english_tutor_learner_profile_v1');
    } catch {
      // ignore storage errors
    }
    if (!authUser) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // ignore storage errors
    }
  }, [profile, authUser]);

  // Listen to Firebase Auth state & attach real-time Firestore onSnapshot listener
  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) {
      setSyncStatus('local-only');
      setIsAuthInitializing(false);
      return;
    }

    let unsubscribeSnapshot: (() => void) | null = null;
    // Each sign-in change bumps this, so a slow load of an earlier account is ignored
    let authGeneration = 0;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      // The previous account's waiting changes go out before anything switches
      saveQueueRef.current.flush();
      authGeneration += 1;
      const generation = authGeneration;
      const isCurrent = () => generation === authGeneration;
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }
      isCloudLoadedRef.current = false;
      retryCloudLoadRef.current = null;
      setIsCloudLoadFailed(false);
      setIsAccessDenied(false);
      setIsAskingWhoseAccount(false);
      continueAsLearnerRef.current = null;
      // Sign-out lives on the profile screen: whoever signs in next starts on the dashboard
      setIsEditingOnboarding(false);

      if (!firebaseUser) {
        setAuthUser(null);
        setProfile(DEFAULT_PROFILE);
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // ignore storage errors
        }
        forgetUnsyncedProfile(localStorage);
        setSyncStatus('local-only');
        setIsAuthInitializing(false);
        return;
      }

      const summary: AuthUserSummary = {
        uid: firebaseUser.uid,
        displayName: firebaseUser.displayName,
        email: firebaseUser.email,
        isAnonymous: firebaseUser.isAnonymous,
      };
      setAuthUser(summary);

      // A clean-slate profile for new users; for existing ones it only fills gaps
      const freshDefault: LearnerProfile = {
        ...DEFAULT_PROFILE,
        name: firebaseUser.displayName?.split(' ')[0] || '',
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString(),
      };

      // 1. Load the cloud profile. If that fails, the learner sees a retry screen: a default
      // profile must never reach onboarding, or finishing it would overwrite the cloud progress.
      const loadCloudProfile = async () => {
        setIsAuthInitializing(true);
        setSyncStatus('syncing');
        try {
          const cloudProfile = await migrateAndSyncProfileOnLogin(firebaseUser.uid, freshDefault);
          if (!isCurrent()) return;
          // A change this device made just before a reload or close may not have reached the cloud
          const { profile: loadedProfile, hasDeviceChanges } = resolveLoginProfile(
            cloudProfile,
            readUnsyncedProfile(localStorage, firebaseUser.uid)
          );
          isCloudLoadedRef.current = true;
          setProfile(loadedProfile);
          if (hasDeviceChanges) {
            saveQueueRef.current.schedule(firebaseUser.uid, loadedProfile);
            void saveQueueRef.current.flush();
          }
          setIsCloudLoadFailed(false);
          setIsAccessDenied(false);
          setSyncStatus('synced');
        } catch (error) {
          if (!isCurrent()) return;
          console.warn('Loading the cloud profile failed:', (error as { code?: string })?.code ?? error);
          if (isAccessDeniedError(error)) {
            // Not an outage: this account has no invite yet, so it sees the invite-code screen
            setIsAccessDenied(true);
            setIsCloudLoadFailed(false);
            setSyncStatus('local-only');
          } else {
            setIsCloudLoadFailed(true);
            setSyncStatus('offline-error');
          }
        } finally {
          if (isCurrent()) setIsAuthInitializing(false);
        }
      };

      // 2. Real-time cross-device sync via Firestore onSnapshot
      const startListener = () => {
        if (!db || unsubscribeSnapshot) return;
        const learnerDocRef = doc(db, 'learners', firebaseUser.uid);
        unsubscribeSnapshot = onSnapshot(
          learnerDocRef,
          (snapshot) => {
            if (!isCurrent() || !snapshot.exists()) return;
            const cloudData = snapshot.data() as Partial<LearnerProfile>;
            if (!isCloudLoadedRef.current) {
              // The first load failed but the document arrived now (back online)
              isCloudLoadedRef.current = true;
              setIsCloudLoadFailed(false);
              setProfile(buildLoginProfile(freshDefault, cloudData));
            } else {
              setProfile((currentLocal) => mergeLearnerProfiles(currentLocal, cloudData));
            }
            // Local writes fire a snapshot at once; the save itself reports "synced" once the
            // server has them
            setSyncStatus(snapshot.metadata.hasPendingWrites ? 'syncing' : 'synced');
          },
          (error) => {
            if (!isCurrent()) return;
            if (isAccessDeniedError(error)) {
              // The account was locked out while the app was open: stop saving and show the invite screen
              unsubscribeSnapshot?.();
              unsubscribeSnapshot = null;
              isCloudLoadedRef.current = false;
              setIsAccessDenied(true);
              setSyncStatus('local-only');
              return;
            }
            setSyncStatus('offline-error');
          }
        );
      };
      const startLearner = async () => {
        retryCloudLoadRef.current = () => void loadCloudProfile();
        await loadCloudProfile();
        if (!isCurrent()) return;
        // After a successful invite redeem the listener (ended by the refusal) starts again
        retryCloudLoadRef.current = () => void loadCloudProfile().then(() => startListener());
        startListener();
      };

      // 0. A Google account with no learner profile may be a parent's Gmail: ask before anything is made
      setIsAuthInitializing(true);
      const accountCheck = await checkGoogleAccount(firebaseUser);
      if (!isCurrent()) return;
      // A parent account: AppRoot opens the parent area; the learner app never loads a profile for it.
      // A parent sign-up in progress in another tab too: loading would create a learner profile for it
      if (accountCheck === 'parent' || isParentSignupPending(firebaseUser.email)) return;
      if (accountCheck === 'ask') {
        continueAsLearnerRef.current = () => {
          writeAccountRole(firebaseUser.uid, 'learner');
          setIsAskingWhoseAccount(false);
          void startLearner();
        };
        setIsAskingWhoseAccount(true);
        setIsAuthInitializing(false);
        return;
      }
      await startLearner();
    });

    return () => {
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      unsubscribeAuth();
    };
  }, []);

  /** Signs out once the waiting cloud save went out: after the sign-out, Firestore refuses it */
  const signOutAfterSaving = async (): Promise<void> => {
    await saveQueueRef.current.flush();
    // The last minute of analytics too, while the account may still write it
    await flushAnalytics();
    if (auth) await signOut(auth);
    // The next sign-in on this device is a login: the reminder ask comes up again
    clearReminderAskSession();
  };

  /**
   * Deletes the account once the saves on their way are done, and holds new ones meanwhile: a
   * save landing after the deletion would re-create the profile. A failed deletion lets them go.
   */
  const deleteAccountAfterSaving = async (friendCode: string | undefined, pin: string): Promise<AccountResult> => {
    const queue = saveQueueRef.current;
    await queue.flush();
    queue.hold();
    const result = await deleteAccount(friendCode, pin);
    if (result.ok) queue.discard();
    else queue.release();
    return result;
  };

  // Unified handler that updates local state and pushes to Firestore when logged in
  const handleUpdateProfile = (updated: LearnerProfile) => {
    const now = new Date();
    const previous = profileRef.current;
    // Every local change passes here, so the weekly report's log and this device's diamond
    // ledger record it once (cloud snapshots are merged, never recorded)
    const withLog = recordActivityLog(previous, updated, now);
    const stamped: LearnerProfile = {
      ...recordDiamondChange(previous, withLog, getDeviceId()),
      updatedAt: now.toISOString(),
    };
    // A second update before the next render then diffs against this one, not the older profile
    profileRef.current = stamped;
    setProfile(stamped);

    // Never save before the cloud profile loaded: a default profile would overwrite it
    if (authUser && isFirebaseConfigured && isCloudLoadedRef.current) {
      rememberUnsyncedProfile(localStorage, authUser.uid, stamped);
      saveQueueRef.current.schedule(authUser.uid, stamped);
    }
  };

  // Owner analytics: active time is logged into today's activityLog entry, never shown; off when a parent turned statistics off
  useActiveTimeTracker((seconds) => {
    if (!authUser || !isFirebaseConfigured || !isCloudLoadedRef.current || profileRef.current.isAnalyticsOptedOut) return;
    handleUpdateProfile(addActiveSeconds(profileRef.current, seconds, new Date()));
  }, !profile.isAnalyticsOptedOut);

  // Anonymous usage counters (docs/architecture.md, product analytics): one session_start per sign-in
  const analyticsUid = authUser?.uid;
  const analyticsGrade = profile.gradeId;
  // Counting waits for the cloud profile, so a parent's opt-out is known before the first event
  const isAnalyticsAllowed =
    Boolean(analyticsUid) && isFirebaseConfigured && !isAuthInitializing && !isCloudLoadFailed && !isAccessDenied && !profile.isAnalyticsOptedOut;
  useEffect(() => {
    if (!isAnalyticsAllowed || !analyticsUid) {
      setAnalyticsContext(null);
      return;
    }
    setAnalyticsContext({ uid: analyticsUid, gradeId: analyticsGrade ?? 'unknown' });
  }, [isAnalyticsAllowed, analyticsUid, analyticsGrade]);
  useEffect(() => {
    if (isAnalyticsAllowed) trackEvent('session_start');
  }, [isAnalyticsAllowed, analyticsUid]);

  // A new learner who told the sign-in screen who they are (name, gender, grade) skips the first-run
  // form: once their cloud profile loaded, those answers become the onboarded profile. An account
  // that is already onboarded just drops them.
  const isProfileReady = Boolean(authUser) && !isAuthInitializing && !isCloudLoadFailed && !isAccessDenied;
  useEffect(() => {
    if (!isProfileReady || !isCloudLoadedRef.current) return;
    if (profileRef.current.isOnboarded) {
      clearSignupDraft();
      return;
    }
    const draft = takeSignupDraft();
    if (!draft) return;
    handleUpdateProfile(applyBasicsToProfile(profileRef.current, draft, new Date()));
    trackEvent('onboarding_view');
    trackEvent('onboarding_done');
    // handleUpdateProfile only reads refs and state setters, so it never needs to re-run this effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isProfileReady, profile.isOnboarded]);

  // A new account is stored once with the link tag it arrived from (`?src=`), for the owner's funnel.
  // A Google account never passes the username form, so its "signed up" step is counted here.
  const signupUid = authUser?.uid;
  const isSignupGuest = authUser?.isAnonymous === true;
  useEffect(() => {
    if (!isProfileReady || !signupUid) return;
    const account = currentNewAccount(signupUid);
    if (!account) return;
    void recordSignup(account, getStoredAttribution()).then((isRecorded) => {
      if (isRecorded && !isSignupGuest) trackFunnel('signup_done');
    });
  }, [isProfileReady, signupUid, isSignupGuest]);

  const proAccess = useLearnerProAccess(authUser?.uid);
  const activeTheme = resolveLearnerTheme(profile.themeId, profile.companionId, proAccess);

  // Dark themes switch on the dark: colours, and the browser bar follows the theme
  useEffect(() => {
    document.documentElement.classList.toggle('dark', activeTheme.isDark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', activeTheme.themeColor);
  }, [activeTheme]);

  useStickerImageSync({
    uid: authUser?.uid,
    isReady: !isAuthInitializing && !isCloudLoadFailed && !isAccessDenied,
    profile,
    getLatestProfile: () => profileRef.current,
    onUpdateProfile: handleUpdateProfile,
  });

  useFriendPresence({
    authUser,
    profile,
    isSynced: !isAuthInitializing && syncStatus === 'synced',
    avatarEmoji: profile.equippedAvatarEmoji || activeTheme.companion.avatarEmoji,
    getLatestProfile: () => profileRef.current,
    onUpdateProfile: handleUpdateProfile,
  });

  // A new day pays the last day's uncollected quests (owner decision 2026-12-11)
  const { carriedDiamonds, dismiss: dismissCarriedDiamonds } = useDailyQuestCarryOver({
    isReady: !isAuthInitializing && !isCloudLoadFailed && !isAccessDenied && (!authUser || isCloudLoadedRef.current),
    countersDateStr: profile.dailyCounters?.dateStr,
    getLatestProfile: () => profileRef.current,
    onUpdateProfile: handleUpdateProfile,
  });

  useReportSnapshotPublisher({ authUser, profile, isSynced: !isAuthInitializing && syncStatus === 'synced' });
  useReminderSync({ authUser, profile, isSynced: !isAuthInitializing && syncStatus === 'synced', proAccess });
  // The daily-reminder ask at sign-up and every login (owner decision 2026-12-12): at sign-up before the
  // welcome chest; later over the home screen, once no mission or toast is in front (DashboardView)
  const loginReminderAsk = useLoginReminderAsk({
    uid: authUser && !authUser.isAnonymous ? authUser.uid : null,
    isReady: !isAuthInitializing && profile.isOnboarded && isCloudLoadedRef.current && !isCloudLoadFailed && !isAccessDenied,
  });

  if (isAuthInitializing) {
    return (
      <div
        className={`min-h-screen w-full ${activeTheme.pageBgClass} flex items-center justify-center p-6`}
      >
        <div className="text-center space-y-3">
          <AppLogo size={80} className="mx-auto shadow-xl animate-bounce" />
          <p className="font-extrabold text-sm md:text-base">
            בודק חיבור לחשבון...
          </p>
        </div>
      </div>
    );
  }

  // Mandatory Login Gate: require authenticated user before accessing the app
  if (!authUser) {
    return (
      <div className={`min-h-screen w-full ${activeTheme.pageBgClass}`}>
        <AuthModal
          authUser={authUser}
          syncStatus={syncStatus}
          gender={profile.gender}
          learnerName={profile.name}
          theme={activeTheme}
          isMandatory={true}
          onSignOut={signOutAfterSaving}
        />
      </div>
    );
  }

  if (isAskingWhoseAccount) {
    return (
      <WhoseGoogleAccountScreen
        theme={activeTheme}
        email={authUser.email}
        onMine={() => continueAsLearnerRef.current?.()}
        onSignOut={() =>
          signOutAfterSaving().catch((error: unknown) => console.warn('Signing out failed:', error))
        }
      />
    );
  }

  if (isAccessDenied) {
    return (
      <AccessGateScreen
        theme={activeTheme}
        onRedeemed={() => {
          // A fresh start: the refused load and the ended live listener leave no state to untangle
          // (a reload is also what an allowed account does anyway). Falls back to a retry in tests.
          if (typeof window.location.reload === 'function' && !import.meta.env.VITEST) {
            window.location.reload();
            return;
          }
          setIsAccessDenied(false);
          retryCloudLoadRef.current?.();
        }}
        onSignOut={() =>
          signOutAfterSaving().catch((error: unknown) => console.warn('Signing out failed:', error))
        }
      />
    );
  }

  if (isCloudLoadFailed) {
    return (
      <CloudLoadErrorScreen
        theme={activeTheme}
        onRetry={() => retryCloudLoadRef.current?.()}
        onSignOut={() =>
          signOutAfterSaving().catch((error: unknown) => console.warn('Signing out failed:', error))
        }
      />
    );
  }

  if (!profile.isOnboarded) {
    return (
      <ProAccessContext.Provider value={proAccess}>
      <Suspense fallback={<ScreenLoading />}>
      <OnboardingView
        initialProfile={profile}
        onComplete={(updated) => {
          handleUpdateProfile(updated);
          trackEvent('onboarding_done');
        }}
      />
      </Suspense>
      </ProAccessContext.Provider>
    );
  }

  if (isEditingOnboarding) {
    return (
      <ProAccessContext.Provider value={proAccess}>
      <Suspense fallback={<ScreenLoading />}>
      <SettingsView
        profile={profile}
        onProfileChange={handleUpdateProfile}
        onClose={() => setIsEditingOnboarding(false)}
        onOpenPlacement={() => {
          setIsOpeningPlacement(true);
          setIsEditingOnboarding(false);
        }}
        onSignOut={signOutAfterSaving}
        onDeleteAccount={deleteAccountAfterSaving}
      />
      </Suspense>
      </ProAccessContext.Provider>
    );
  }

  // A new learner's ask comes right after the sign-up, before the welcome chest and the first mission.
  // It closes by itself when there is nothing to ask. (A returning learner's is over the home screen,
  // so one whose reminder is on never waits for the check.)
  if (loginReminderAsk.isDue && !profile.hasSeenWelcomeGiftModal) {
    return (
      <ProAccessContext.Provider value={proAccess}>
        {/* The app's own page behind the ask (it shows nothing for the moment the server is checked) */}
        <div className={`min-h-screen w-full ${activeTheme.pageBgClass} flex items-center justify-center p-6`}>
          <AppLogo size={80} className="mx-auto shadow-xl" />
        </div>
        <ReminderAskScreen
          profile={profile}
          theme={activeTheme}
          source="login"
          onUpdateProfile={handleUpdateProfile}
          onClose={loginReminderAsk.finish}
        />
      </ProAccessContext.Provider>
    );
  }

  // First launch, one screen after another: the companion's greeting with the welcome chest, then the
  // first mission (grades 1–3: the A, B, C letters mission cut short, data/firstMission.ts), then the first win. The app tour and the
  // placement test are home-screen tips now (data/homeTips.ts).
  const firstLaunchSteps = getFirstLaunchSteps({
    hasSeenWelcomeGift: Boolean(profile.hasSeenWelcomeGiftModal),
    isOfferingFirstMission,
    isOfferingFirstWin,
  });

  if (firstLaunchSteps[0] === 'greeting') {
    return (
      <Suspense fallback={<ScreenLoading />}>
      <FirstLaunchGreeting
        theme={activeTheme}
        gender={profile.gender}
        name={profile.name}
        welcomeGems={WELCOME_GIFT_DIAMONDS}
        nextStep={
          Object.keys(profile.missionProgress ?? {}).length > 0
            ? 'start'
            : startsWithLettersLesson(profile.gradeId)
            ? 'lesson'
            : 'mission'
        }
        onDone={() => {
          handleUpdateProfile({ ...profileRef.current, hasSeenWelcomeGiftModal: true });
          trackEvent('greeting_done');
          // Everyone who has not played yet starts on their first mission (grades 1–3: the first letters)
          const isNewPlayer = Object.keys(profileRef.current.missionProgress ?? {}).length === 0;
          setIsOfferingFirstMission(isNewPlayer);
        }}
      />
      </Suspense>
    );
  }

  if (firstLaunchSteps[0] === 'firstWin') {
    return (
      <Suspense fallback={<ScreenLoading />}>
        <FirstWinScreen
          profile={profile}
          theme={activeTheme}
          streakDays={getCurrentStreak(profile, toLocalDateStr(new Date()))}
          onUpdateProfile={handleUpdateProfile}
          onContinue={(exit) => {
            setIsOfferingFirstWin(false);
            setIsOpeningNextMission(exit === 'nextMission');
          }}
        />
      </Suspense>
    );
  }

  return (
    <ProAccessContext.Provider value={proAccess}>
    <HebrewAudioContext.Provider value={playsHebrewAloud(profile)}>
    <DashboardView
      profile={profile}
      authUser={authUser}
      syncStatus={syncStatus}
      onUpdateProfile={handleUpdateProfile}
      onSaveNow={() => void saveQueueRef.current.flush()}
      onEditOnboarding={() => setIsEditingOnboarding(true)}
      onSignOut={signOutAfterSaving}
      pendingInviteCode={pendingInviteCode}
      onInviteHandled={clearPendingInvite}
      onFirstMissionDone={
        firstLaunchSteps[0] === 'firstMission'
          ? (isFinished) => {
              setIsOfferingFirstMission(false);
              if (isFinished) setIsOfferingFirstWin(true);
            }
          : undefined
      }
      onFirstEverWin={() => setIsOfferingFirstWin(true)}
      loginReminderAsk={loginReminderAsk}
      onNextMissionOpened={isOpeningNextMission ? () => setIsOpeningNextMission(false) : undefined}
      onPlacementOpened={isOpeningPlacement ? () => setIsOpeningPlacement(false) : undefined}
    />
    <QuestCarryOverToast diamonds={carriedDiamonds} theme={activeTheme} onClose={dismissCarriedDiamonds} />
    </HebrewAudioContext.Provider>
    </ProAccessContext.Provider>
  );
}

export default App;
