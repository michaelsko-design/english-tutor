import { useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE } from './data/defaultProfile';
import { makeProfile } from './test/fixtures';
import type { LearnerProfile } from './types/learner';
import { App } from './App';
import { markAskedThisSession, resetReminderAskSessionForTests } from './services/push/reminderAskSession';

const fb = vi.hoisted(() => ({ configured: true }));
const authState = vi.hoisted(() => ({
  callback: null as null | ((user: unknown) => Promise<void>),
  unsubscribeAuth: vi.fn(),
  unsubscribeSnapshot: vi.fn(),
  snapshotNext: null as null | ((snap: unknown) => void),
  snapshotError: null as null | (() => void),
}));
const cloud = vi.hoisted(() => ({
  migrate: vi.fn(),
  merge: vi.fn((local: unknown, cloudData: unknown) => ({ ...(local as object), ...(cloudData as object) })),
  buildLogin: vi.fn((fresh: unknown, cloudData: unknown) => ({ ...(fresh as object), ...(cloudData as object) })),
  save: vi.fn(),
}));
const queue = vi.hoisted(() => ({
  schedule: vi.fn(),
  flush: vi.fn(async () => undefined),
  hold: vi.fn(),
  release: vi.fn(),
  discard: vi.fn(),
}));
const tracker = vi.hoisted(() => ({ onSeconds: null as null | ((s: number) => void) }));
const account = vi.hoisted(() => ({ deleteAccount: vi.fn() }));
const signOut = vi.hoisted(() => vi.fn(async () => undefined));
const inviteCleared = vi.hoisted(() => vi.fn());
const googleCheck = vi.hoisted(() => ({ check: vi.fn() }));
const funnel = vi.hoisted(() => ({ track: vi.fn() }));

vi.mock('./services/firebase', () => ({
  get isFirebaseConfigured() {
    return fb.configured;
  },
  get auth() {
    return fb.configured ? { name: 'auth' } : null;
  },
  get db() {
    return fb.configured ? { name: 'db' } : null;
  },
  app: null,
  appCheck: null,
  googleProvider: null,
  getAppCheckToken: async () => null,
}));
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, cb: (user: unknown) => Promise<void>) => {
    authState.callback = cb;
    return authState.unsubscribeAuth;
  },
  signOut,
}));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  onSnapshot: (_ref: unknown, next: (snap: unknown) => void, error: () => void) => {
    authState.snapshotNext = next;
    authState.snapshotError = error;
    return authState.unsubscribeSnapshot;
  },
}));
vi.mock('./services/cloudSync', () => ({
  buildLoginProfile: cloud.buildLogin,
  mergeLearnerProfiles: cloud.merge,
  migrateAndSyncProfileOnLogin: cloud.migrate,
  saveProfileToFirestore: cloud.save,
}));
vi.mock('./services/googleAccountCheck', () => ({ checkGoogleAccount: googleCheck.check }));
vi.mock('./services/analytics/funnel', () => ({ trackFunnel: funnel.track }));
const analyticsFlush = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('./services/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./services/analytics')>()),
  flushAnalytics: analyticsFlush,
}));
vi.mock('./services/profileSaveQueue', () => ({ createProfileSaveQueue: () => queue }));
vi.mock('./services/accountService', () => ({ deleteAccount: account.deleteAccount }));
vi.mock('./hooks/useActiveTimeTracker', () => ({ useActiveTimeTracker: (cb: (s: number) => void) => void (tracker.onSeconds = cb) }));
vi.mock('./hooks/useFriendPresence', () => ({ useFriendPresence: () => undefined }));
vi.mock('./hooks/useReportSnapshotPublisher', () => ({ useReportSnapshotPublisher: () => undefined }));
vi.mock('./hooks/useReminderSync', () => ({ useReminderSync: () => undefined }));
vi.mock('./hooks/useStickerImageSync', () => ({ useStickerImageSync: () => undefined }));
vi.mock('./hooks/usePendingInvite', () => ({ usePendingInvite: () => ['INVITE1', inviteCleared] }));
vi.mock('./hooks/useProAccess', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./hooks/useProAccess')>();
  return { ...actual, useLearnerProAccess: () => ({ isPro: false, isGatingOn: false }) };
});

const btn = (name: string, onClick?: () => void) => (
  <button type="button" onClick={onClick}>
    {name}
  </button>
);

vi.mock('./components/DashboardView', () => ({
  DashboardView: (p: {
    profile: LearnerProfile;
    syncStatus: string;
    pendingInviteCode: string | null;
    onUpdateProfile: (p: LearnerProfile) => void;
    onSaveNow?: () => void;
    onEditOnboarding: () => void;
    onSignOut: () => Promise<void>;
    onInviteHandled: () => void;
    onFirstMissionDone?: (isFinished: boolean) => void;
    onFirstEverWin?: () => void;
    loginReminderAsk?: { isDue: boolean; finish: () => void };
    onNextMissionOpened?: () => void;
    onPlacementOpened?: () => void;
  }) => (
    <div>
      <span>{`dashboard:${p.profile.name}:${p.syncStatus}:${p.pendingInviteCode}`}</span>
      {p.onFirstMissionDone && <span>first-mission-mode</span>}
      {p.onFirstMissionDone && btn('first-mission-finished', () => p.onFirstMissionDone?.(true))}
      {p.onFirstMissionDone && btn('first-mission-abandoned', () => p.onFirstMissionDone?.(false))}
      {p.onFirstEverWin && btn('first-ever-win', p.onFirstEverWin)}
      {p.loginReminderAsk?.isDue && <span>home-reminder-ask</span>}
      {p.loginReminderAsk?.isDue && btn('home-reminder-ask-close', p.loginReminderAsk.finish)}
      {p.onPlacementOpened && btn('placement-opened', p.onPlacementOpened)}
      {p.onNextMissionOpened && <span>next-mission-mode</span>}
      {p.onNextMissionOpened && btn('next-mission-opened', p.onNextMissionOpened)}
      {btn('update-profile', () => p.onUpdateProfile({ ...p.profile, name: 'שינוי' }))}
      {btn('save-now', p.onSaveNow)}
      {btn('edit-profile', p.onEditOnboarding)}
      {btn('dash-sign-out', () => void p.onSignOut())}
      {btn('invite-handled', p.onInviteHandled)}
    </div>
  ),
}));
vi.mock('./components/AuthModal', () => ({
  AuthModal: (p: { isMandatory?: boolean; onSignOut: () => Promise<void> }) => <span>{`auth-gate:${p.isMandatory}`}</span>,
}));
vi.mock('./components/CloudLoadErrorScreen', () => ({
  CloudLoadErrorScreen: (p: { onRetry: () => void; onSignOut: () => void }) => (
    <div>
      {btn('retry-load', p.onRetry)}
      {btn('load-sign-out', p.onSignOut)}
    </div>
  ),
}));
vi.mock('./components/OnboardingView', () => ({
  OnboardingView: (p: { initialProfile: LearnerProfile; onComplete: (p: LearnerProfile) => void }) =>
    btn('finish-onboarding', () => p.onComplete({ ...p.initialProfile, name: 'חדשה', isOnboarded: true })),
}));
vi.mock('./components/settings/SettingsView', () => ({
  SettingsView: (p: { onClose: () => void; onOpenPlacement: () => void; onSignOut: () => Promise<void>; onDeleteAccount: (code: string | undefined, pin: string) => Promise<{ ok: boolean }> }) => {
    const [deleted, setDeleted] = useState('none');
    return (
      <div>
        {btn('close-settings', p.onClose)}
        {btn('settings-placement', p.onOpenPlacement)}
        {btn('settings-sign-out', () => void p.onSignOut())}
        {btn('delete-account', () => void p.onDeleteAccount('K7MP2Q', '1234').then((r) => setDeleted(String(r.ok))))}
        <span>{`deleted:${deleted}`}</span>
      </div>
    );
  },
}));
vi.mock('./components/home/FirstLaunchGreeting', () => ({ FirstLaunchGreeting: (p: { onDone: () => void }) => btn('greeting-done', p.onDone) }));
// The login reminder ask: a stand-in with its two ways out (its own logic is tested in ReminderAskScreen.test)
vi.mock('./components/home/ReminderAskScreen', () => ({
  ReminderAskScreen: (p: { source: string; onClose: () => void }) => (
    <div>
      <span>{`reminder-ask:${p.source}`}</span>
      {btn('reminder-ask-close', p.onClose)}
    </div>
  ),
}));
vi.mock('./components/home/FirstWinScreen', () => ({
  FirstWinScreen: (p: { onContinue: (next: 'home' | 'nextMission') => void }) => (
    <div>
      {btn('first-win-continue', () => p.onContinue('home'))}
      {btn('first-win-next-mission', () => p.onContinue('nextMission'))}
    </div>
  ),
}));

const USER = { uid: 'u1', displayName: 'נועה כהן', email: 'n@x.test', isAnonymous: false };
const ONBOARDED = () => makeProfile({ name: 'נועה', hasSeenWelcomeGiftModal: true });

const signIn = (user: unknown = USER) => act(async () => { await authState.callback!(user); });

beforeEach(() => {
  fb.configured = true;
  authState.callback = null;
  authState.snapshotNext = null;
  authState.snapshotError = null;
  [authState.unsubscribeAuth, authState.unsubscribeSnapshot, cloud.migrate, cloud.merge, cloud.save, queue.schedule, queue.hold, queue.release, queue.discard, account.deleteAccount, signOut, inviteCleared].forEach((fn) => fn.mockClear());
  queue.flush.mockClear();
  cloud.migrate.mockResolvedValue(ONBOARDED());
  googleCheck.check.mockReset().mockResolvedValue('load');
  funnel.track.mockClear();
  account.deleteAccount.mockResolvedValue({ ok: true });
  tracker.onSeconds = null;
  localStorage.clear();
  sessionStorage.clear();
  resetReminderAskSessionForTests();
  // Most tests are about other screens: this session's reminder ask is already behind them
  markAskedThisSession(USER.uid);
  document.head.innerHTML = '<meta name="theme-color" content="#000000">';
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

describe('App sign-in gate', () => {
  it('shows a connection check until Firebase reports who is signed in', () => {
    render(<App />);
    expect(screen.getByText('בודק חיבור לחשבון...')).toBeInTheDocument();
  });

  it('shows the mandatory sign-in when nobody is signed in, and forgets the local copy', async () => {
    localStorage.setItem('english_tutor_learner_profile_v2', JSON.stringify(ONBOARDED()));
    render(<App />);
    await signIn(null);
    expect(screen.getByText('auth-gate:true')).toBeInTheDocument();
    expect(localStorage.getItem('english_tutor_learner_profile_v2')).toBeNull();
  });

  it('goes straight to the sign-in when Firebase is not configured', () => {
    fb.configured = false;
    render(<App />);
    expect(screen.getByText('auth-gate:true')).toBeInTheDocument();
    expect(authState.callback).toBeNull();
  });
});

describe('App cloud load', () => {
  it('loads the cloud profile and opens the dashboard as synced, mirrored to local storage', async () => {
    render(<App />);
    await signIn();
    expect(await screen.findByText('dashboard:נועה:synced:INVITE1')).toBeInTheDocument();
    expect(cloud.migrate).toHaveBeenCalledWith('u1', expect.objectContaining({ name: 'נועה' }));
    expect(JSON.parse(localStorage.getItem('english_tutor_learner_profile_v2')!).name).toBe('נועה');
  });

  it('shows a retry screen when the first cloud read fails, never the onboarding', async () => {
    cloud.migrate.mockRejectedValueOnce({ code: 'unavailable' });
    render(<App />);
    await signIn();
    expect(screen.getByRole('button', { name: 'retry-load' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'finish-onboarding' })).not.toBeInTheDocument();
    await act(async () => {
      screen.getByRole('button', { name: 'retry-load' }).click();
    });
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
  });

  it('signs out from the retry screen after saving', async () => {
    cloud.migrate.mockRejectedValueOnce(new Error('offline'));
    render(<App />);
    await signIn();
    await act(async () => {
      screen.getByRole('button', { name: 'load-sign-out' }).click();
    });
    expect(queue.flush).toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('sends the waiting analytics before signing out, while the account can still write them', async () => {
    cloud.migrate.mockRejectedValueOnce(new Error('offline'));
    render(<App />);
    await signIn();
    analyticsFlush.mockClear();
    await act(async () => {
      screen.getByRole('button', { name: 'load-sign-out' }).click();
    });
    expect(analyticsFlush).toHaveBeenCalledTimes(1);
    expect(analyticsFlush.mock.invocationCallOrder[0]).toBeLessThan(signOut.mock.invocationCallOrder[0]);
  });

  it('ignores a slow load of an earlier sign-in once the account changed', async () => {
    let finishFirst: (p: LearnerProfile) => void = () => undefined;
    cloud.migrate.mockImplementationOnce(() => new Promise<LearnerProfile>((resolve) => { finishFirst = resolve; }));
    render(<App />);
    const first = authState.callback!(USER);
    // The slow load has started (after the account check) before the account changes
    await waitFor(() => expect(cloud.migrate).toHaveBeenCalledTimes(1));
    await act(async () => {
      await authState.callback!(null);
    });
    await act(async () => {
      finishFirst(makeProfile({ name: 'ישנה', hasSeenWelcomeGiftModal: true }));
      await first;
    });
    expect(screen.getByText('auth-gate:true')).toBeInTheDocument();
    expect(screen.queryByText(/dashboard:ישנה/)).not.toBeInTheDocument();
  });

  it('starts a new account from a clean profile named after the Google display name', async () => {
    cloud.migrate.mockResolvedValue(makeProfile({ isOnboarded: false, name: 'נועה' }));
    render(<App />);
    await signIn();
    expect(cloud.migrate.mock.calls[0][1]).toMatchObject({ name: 'נועה', createdAt: new Date(0).toISOString() });
  });
});

describe('App live sync', () => {
  it('merges a later cloud snapshot and follows its pending-write state', async () => {
    render(<App />);
    await signIn();
    act(() => authState.snapshotNext!({ exists: () => true, data: () => ({ name: 'מהענן' }), metadata: { hasPendingWrites: true } }));
    expect(await screen.findByText('dashboard:מהענן:syncing:INVITE1')).toBeInTheDocument();
    expect(cloud.merge).toHaveBeenCalled();
    act(() => authState.snapshotNext!({ exists: () => true, data: () => ({ name: 'מהענן' }), metadata: { hasPendingWrites: false } }));
    expect(await screen.findByText('dashboard:מהענן:synced:INVITE1')).toBeInTheDocument();
  });

  it('ignores a snapshot of a missing document', async () => {
    render(<App />);
    await signIn();
    act(() => authState.snapshotNext!({ exists: () => false }));
    expect(screen.getByText('dashboard:נועה:synced:INVITE1')).toBeInTheDocument();
  });

  it('shows an offline error when the listener fails', async () => {
    render(<App />);
    await signIn();
    act(() => authState.snapshotError!());
    expect(await screen.findByText('dashboard:נועה:offline-error:INVITE1')).toBeInTheDocument();
  });

  it('accepts the first snapshot as the profile when the first read failed, then opens the dashboard', async () => {
    cloud.migrate.mockRejectedValueOnce(new Error('offline'));
    render(<App />);
    await signIn();
    act(() => authState.snapshotNext!({ exists: () => true, data: () => ({ name: 'חזרנו', isOnboarded: true, hasSeenWelcomeGiftModal: true }), metadata: { hasPendingWrites: false } }));
    expect(cloud.buildLogin).toHaveBeenCalled();
    expect(await screen.findByText(/^dashboard:חזרנו/)).toBeInTheDocument();
  });

  it('stops listening when it unmounts', async () => {
    const { unmount } = render(<App />);
    await signIn();
    unmount();
    expect(authState.unsubscribeSnapshot).toHaveBeenCalled();
    expect(authState.unsubscribeAuth).toHaveBeenCalled();
  });
});

describe('App saving', () => {
  it('stamps a local change and schedules one cloud save for the signed-in learner', async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'update-profile' }));
    expect(queue.schedule).toHaveBeenCalledTimes(1);
    const [uid, saved] = queue.schedule.mock.calls[0] as [string, LearnerProfile];
    expect(uid).toBe('u1');
    expect(saved.name).toBe('שינוי');
    expect(Date.parse(saved.updatedAt ?? "")).toBeGreaterThan(0);
    expect(await screen.findByText(/^dashboard:שינוי/)).toBeInTheDocument();
  });

  it('keeps each scheduled change for this account until the cloud has it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'update-profile' }));
    const kept = JSON.parse(localStorage.getItem('english_tutor_unsynced_profile_v1')!);
    expect(kept.uid).toBe('u1');
    expect(kept.profile.name).toBe('שינוי');
  });

  it('merges a device change the cloud never got (a reload right after it) and saves it at once', async () => {
    const cloudCopy = { ...ONBOARDED(), updatedAt: '2026-12-09T10:00:00.000Z' };
    cloud.migrate.mockResolvedValue(cloudCopy);
    const device = { ...ONBOARDED(), missionProgress: { 'g1-u1-m3': 3 }, updatedAt: '2026-12-09T10:00:05.000Z' };
    localStorage.setItem('english_tutor_unsynced_profile_v1', JSON.stringify({ uid: 'u1', profile: device }));
    render(<App />);
    await signIn();
    await screen.findByText(/^dashboard:/);
    expect(cloud.merge).toHaveBeenCalledWith(
      expect.objectContaining({ missionProgress: { 'g1-u1-m3': 3 } }),
      cloudCopy
    );
    expect(queue.schedule).toHaveBeenCalledWith('u1', expect.anything());
    expect(queue.flush).toHaveBeenCalled();
  });

  it("ignores a kept change the cloud already has, or another account's", async () => {
    const cloudCopy = { ...ONBOARDED(), updatedAt: '2026-12-09T10:00:05.000Z' };
    cloud.migrate.mockResolvedValue(cloudCopy);
    const older = { ...ONBOARDED(), updatedAt: '2026-12-09T10:00:00.000Z' };
    localStorage.setItem('english_tutor_unsynced_profile_v1', JSON.stringify({ uid: 'u1', profile: older }));
    render(<App />);
    await signIn();
    await screen.findByText(/^dashboard:/);
    expect(cloud.merge).not.toHaveBeenCalled();
    expect(queue.schedule).not.toHaveBeenCalled();
  });

  it('forgets the kept change on sign-out', async () => {
    localStorage.setItem('english_tutor_unsynced_profile_v1', JSON.stringify({ uid: 'u1', profile: ONBOARDED() }));
    render(<App />);
    await signIn(null);
    expect(localStorage.getItem('english_tutor_unsynced_profile_v1')).toBeNull();
  });

  it('never saves before the cloud profile has loaded', async () => {
    cloud.migrate.mockRejectedValueOnce(new Error('offline'));
    render(<App />);
    await signIn();
    act(() => tracker.onSeconds?.(30));
    expect(queue.schedule).not.toHaveBeenCalled();
  });

  it('logs the active seconds of a signed-in learner', async () => {
    render(<App />);
    await signIn();
    await screen.findByText(/^dashboard:/);
    act(() => tracker.onSeconds!(30));
    expect(queue.schedule).toHaveBeenCalledTimes(1);
    const saved = queue.schedule.mock.calls[0][1] as LearnerProfile;
    expect(JSON.stringify(saved.activityLog)).toContain('30');
  });

  it('sends the waiting save out at once when the dashboard asks (a finished mission)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    queue.flush.mockClear();
    await user.click(await screen.findByRole('button', { name: 'save-now' }));
    expect(queue.flush).toHaveBeenCalledTimes(1);
  });

  it('sends waiting changes out when the page is hidden or closed', async () => {
    render(<App />);
    await signIn();
    queue.flush.mockClear();
    window.dispatchEvent(new Event('pagehide'));
    expect(queue.flush).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(queue.flush).toHaveBeenCalledTimes(2);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(queue.flush).toHaveBeenCalledTimes(2);
  });

  it('passes the invite code on and clears it when handled', async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'invite-handled' }));
    expect(inviteCleared).toHaveBeenCalledTimes(1);
  });
});

describe('App screens', () => {
  it('opens the settings from the dashboard and comes back', async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'edit-profile' }));
    await user.click(await screen.findByRole('button', { name: 'close-settings' }));
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
  });

  it("the settings' placement button goes back home and opens the test once", async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'edit-profile' }));
    await user.click(await screen.findByRole('button', { name: 'settings-placement' }));
    await user.click(await screen.findByRole('button', { name: 'placement-opened' }));
    expect(screen.queryByRole('button', { name: 'placement-opened' })).not.toBeInTheDocument();
    expect(screen.getByText(/^dashboard:/)).toBeInTheDocument();
  });

  it('signs out after saving, from the dashboard and from the settings', async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'dash-sign-out' }));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: 'edit-profile' }));
    await user.click(await screen.findByRole('button', { name: 'settings-sign-out' }));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(2));
    expect(queue.flush).toHaveBeenCalled();
  });

  it('deletes the account after saving and discards held saves on success', async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'edit-profile' }));
    await user.click(await screen.findByRole('button', { name: 'delete-account' }));
    await waitFor(() => expect(queue.discard).toHaveBeenCalledTimes(1));
    expect(account.deleteAccount).toHaveBeenCalledWith('K7MP2Q', '1234');
    expect(queue.hold).toHaveBeenCalledTimes(1);
    expect(queue.release).not.toHaveBeenCalled();
  });

  it('lets saves go again when the deletion fails', async () => {
    account.deleteAccount.mockResolvedValue({ ok: false });
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'edit-profile' }));
    await user.click(await screen.findByRole('button', { name: 'delete-account' }));
    await waitFor(() => expect(queue.release).toHaveBeenCalledTimes(1));
    expect(queue.discard).not.toHaveBeenCalled();
  });

  it('applies the learner’s theme to the page and the browser bar', async () => {
    render(<App />);
    await signIn();
    await screen.findByText(/^dashboard:/);
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).not.toBe('#000000');
  });
});

describe('App first launch', () => {
  it('walks a new grade 1-3 learner through onboarding, the welcome chest, the first (letters) mission and the first win', async () => {
    const user = userEvent.setup();
    cloud.migrate.mockResolvedValue(makeProfile({ isOnboarded: false, name: '' }));
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'finish-onboarding' }));
    await user.click(await screen.findByRole('button', { name: 'greeting-done' }));
    expect(queue.schedule.mock.calls.some(([, p]) => (p as LearnerProfile).hasSeenWelcomeGiftModal)).toBe(true);
    // Grades 1–3 play too: the letters mission opens by itself (cut short inside, data/firstMission.ts)
    expect(await screen.findByText('first-mission-mode')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'first-mission-finished' }));
    // The first win (celebration and the reminder ask), then the home screen: no tour, no placement test
    await user.click(await screen.findByRole('button', { name: 'first-win-continue' }));
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
    expect(screen.queryByText(/placement:/)).not.toBeInTheDocument();
  });

  it('leaving the first mission early earns no first win', async () => {
    const user = userEvent.setup();
    cloud.migrate.mockResolvedValue(makeProfile({ isOnboarded: false, name: '' }));
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'finish-onboarding' }));
    await user.click(await screen.findByRole('button', { name: 'greeting-done' }));
    await user.click(await screen.findByRole('button', { name: 'first-mission-abandoned' }));
    expect(screen.queryByRole('button', { name: 'first-win-continue' })).not.toBeInTheDocument();
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
  });

  it('goes straight home after the chest for a learner who already played (no lesson, no mission, no tour)', async () => {
    const user = userEvent.setup();
    cloud.migrate.mockResolvedValue(
      makeProfile({ name: 'נועה', gradeId: 'grade-4', hasSeenWelcomeGiftModal: false, missionProgress: { 'g4-u1-m1': 2 } })
    );
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'greeting-done' }));
    expect(screen.queryByText('first-mission-mode')).not.toBeInTheDocument();
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
  });

  it('starts a new grade 3+ learner on their first mission, then the first win, then home', async () => {
    const user = userEvent.setup();
    cloud.migrate.mockResolvedValue(makeProfile({ name: 'נועה', gradeId: 'grade-4', hasSeenWelcomeGiftModal: false, missionProgress: {} }));
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'greeting-done' }));
    expect(await screen.findByText('first-mission-mode')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'first-mission-finished' }));
    await user.click(await screen.findByRole('button', { name: 'first-win-continue' }));
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
    expect(screen.queryByText('first-mission-mode')).not.toBeInTheDocument();
    expect(screen.queryByText('next-mission-mode')).not.toBeInTheDocument();
  });

  it("the first win's next-mission button opens the next mission once (onboarding step 6)", async () => {
    const user = userEvent.setup();
    cloud.migrate.mockResolvedValue(makeProfile({ name: 'נועה', gradeId: 'grade-4', hasSeenWelcomeGiftModal: false, missionProgress: {} }));
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'greeting-done' }));
    await user.click(await screen.findByRole('button', { name: 'first-mission-finished' }));
    await user.click(await screen.findByRole('button', { name: 'first-win-next-mission' }));
    expect(await screen.findByText('next-mission-mode')).toBeInTheDocument();
    expect(screen.queryByText('first-mission-mode')).not.toBeInTheDocument();
    // Once opened it is an ordinary home screen: coming back to it (from settings) opens nothing
    await user.click(screen.getByRole('button', { name: 'next-mission-opened' }));
    expect(screen.queryByText('next-mission-mode')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'edit-profile' }));
    await user.click(await screen.findByRole('button', { name: 'close-settings' }));
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
    expect(screen.queryByText('next-mission-mode')).not.toBeInTheDocument();
  });

  it('goes home without a first win when the first mission was left', async () => {
    const user = userEvent.setup();
    cloud.migrate.mockResolvedValue(makeProfile({ name: 'נועה', gradeId: 'grade-4', hasSeenWelcomeGiftModal: false, missionProgress: {} }));
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'greeting-done' }));
    await user.click(await screen.findByRole('button', { name: 'first-mission-abandoned' }));
    expect(screen.queryByRole('button', { name: 'first-win-continue' })).not.toBeInTheDocument();
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
    expect(screen.queryByText('first-mission-mode')).not.toBeInTheDocument();
  });
});

describe('App local profile', () => {
  it('keeps unreadable saved text as a backup before it is replaced', async () => {
    localStorage.setItem('english_tutor_learner_profile_v2', '{broken');
    render(<App />);
    expect(localStorage.getItem('english_tutor_learner_profile_v2_corrupt')).toBe('{broken');
    await signIn(null);
  });

  it('starts from the default profile when nothing is saved', async () => {
    render(<App />);
    await signIn(null);
    expect(screen.getByText('auth-gate:true')).toBeInTheDocument();
    expect(DEFAULT_PROFILE.isOnboarded).toBe(false);
  });
});

describe('App: whose Google account is this?', () => {
  it('asks before anything is loaded or saved when a new Google account signs in', async () => {
    googleCheck.check.mockResolvedValue('ask');
    render(<App />);
    await signIn();

    expect(screen.getByRole('heading', { name: 'של מי חשבון ה-Google הזה?' })).toBeInTheDocument();
    expect(screen.getByText('n@x.test')).toBeInTheDocument();
    expect(cloud.migrate).not.toHaveBeenCalled();
  });

  it("goes on as a learner after 'mine', and remembers it on this device", async () => {
    googleCheck.check.mockResolvedValue('ask');
    const user = userEvent.setup();
    render(<App />);
    await signIn();

    await user.click(screen.getByRole('button', { name: /שלי, אני הלומד\/ת/ }));

    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
    expect(cloud.migrate).toHaveBeenCalledWith('u1', expect.anything());
    expect(localStorage.getItem('english_tutor_account_role_u1')).toBe('learner');
    expect(funnel.track).toHaveBeenCalledWith('google_whose_mine');
  });

  it("sends a parent's account to the parent area, with no learner profile made", async () => {
    googleCheck.check.mockResolvedValue('ask');
    const user = userEvent.setup();
    render(<App />);
    await signIn();

    const link = screen.getByRole('link', { name: /של הורה/ });
    expect(link).toHaveAttribute('href', '/?parent');
    link.addEventListener('click', (event) => event.preventDefault());
    await user.click(link);

    expect(funnel.track).toHaveBeenCalledWith('google_whose_parent');
    expect(cloud.migrate).not.toHaveBeenCalled();
    expect(localStorage.getItem('english_tutor_account_role_u1')).toBeNull();
  });

  it('signs out from the question', async () => {
    googleCheck.check.mockResolvedValue('ask');
    const user = userEvent.setup();
    render(<App />);
    await signIn();

    await user.click(screen.getByRole('button', { name: 'חזרה' }));

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(cloud.migrate).not.toHaveBeenCalled();
  });

  it("leaves a parent account to the parent area and never loads a learner profile for it", async () => {
    googleCheck.check.mockResolvedValue('parent');
    render(<App />);
    await signIn();

    expect(screen.getByText('בודק חיבור לחשבון...')).toBeInTheDocument();
    expect(cloud.migrate).not.toHaveBeenCalled();
  });

  it('never loads (and so never creates) a learner profile for a parent sign-up finishing in another tab', async () => {
    googleCheck.check.mockResolvedValue('load');
    localStorage.setItem('english_tutor_parent_signup_pending', JSON.stringify({ email: 'dana@peachnote.tutor.local', atMs: Date.now() }));
    render(<App />);
    await signIn({ uid: 'p9', displayName: null, email: 'dana@peachnote.tutor.local', isAnonymous: false });

    expect(cloud.migrate).not.toHaveBeenCalled();
    localStorage.removeItem('english_tutor_parent_signup_pending');
  });

  it('forgets an open question when the account signs out', async () => {
    googleCheck.check.mockResolvedValue('ask');
    render(<App />);
    await signIn();
    await signIn(null);

    expect(screen.getByText('auth-gate:true')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'של מי חשבון ה-Google הזה?' })).not.toBeInTheDocument();
  });
});

describe('App reminder ask at sign-up and every login (owner decision 2026-12-12)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    resetReminderAskSessionForTests();
  });

  it("asks a returning learner over the home screen (no wait in front of it), once per session", async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
    expect(screen.getByText('home-reminder-ask')).toBeInTheDocument();
    expect(screen.queryByText('reminder-ask:login')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'home-reminder-ask-close' }));
    expect(screen.queryByText('home-reminder-ask')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'update-profile' }));
    expect(screen.queryByText('home-reminder-ask')).not.toBeInTheDocument();
  });

  it('asks again on the next app open (a new session)', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'home-reminder-ask-close' }));
    unmount();
    // Closing the app ends the session: its storage and in-memory marks are gone
    sessionStorage.clear();
    resetReminderAskSessionForTests();
    render(<App />);
    await signIn();
    expect(await screen.findByText('home-reminder-ask')).toBeInTheDocument();
  });

  it('asks again after a sign-out and a new sign-in in the same tab', async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'home-reminder-ask-close' }));
    await user.click(screen.getByRole('button', { name: 'dash-sign-out' }));
    await signIn(null);
    await signIn();
    expect(await screen.findByText('home-reminder-ask')).toBeInTheDocument();
  });

  it('asks a new learner right after onboarding, before the welcome chest', async () => {
    const user = userEvent.setup();
    cloud.migrate.mockResolvedValue(makeProfile({ isOnboarded: false, name: '' }));
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'finish-onboarding' }));
    expect(await screen.findByText('reminder-ask:login')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'greeting-done' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'reminder-ask-close' }));
    expect(await screen.findByRole('button', { name: 'greeting-done' })).toBeInTheDocument();
    // Asked once: not again on the home screen in this session
    await user.click(screen.getByRole('button', { name: 'greeting-done' }));
    await user.click(await screen.findByRole('button', { name: 'first-mission-abandoned' }));
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
    expect(screen.queryByText('home-reminder-ask')).not.toBeInTheDocument();
  });

  it('never asks a guest, who cannot receive reminders', async () => {
    render(<App />);
    await signIn({ ...USER, uid: 'guest-1', isAnonymous: true });
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
    expect(screen.queryByText('home-reminder-ask')).not.toBeInTheDocument();
  });
});

describe('App first win after the first mission finished outside the onboarding one', () => {
  it('shows the celebration when the dashboard reports a first-ever win, then goes home', async () => {
    const user = userEvent.setup();
    render(<App />);
    await signIn();
    await user.click(await screen.findByRole('button', { name: 'first-ever-win' }));
    await user.click(await screen.findByRole('button', { name: 'first-win-continue' }));
    expect(await screen.findByText(/^dashboard:/)).toBeInTheDocument();
  });
});
