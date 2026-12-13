import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { writeAccountRole } from '../../services/accountRole';
import { getAccountKind } from '../../services/accountService';
import {
  finishParentAccount,
  hasLearnerProfile,
  hasLearnerUsername,
  isParentAccount,
  markParentAccount,
  readLearnerProfileState,
} from '../../services/parentService';
import { PARENT_SIGNUP_PENDING_KEY } from '../../services/parentSignupPending';
import { PENDING_PARENT_CONSENT_KEY } from './pendingParentConsent';
import { ParentPortal } from './ParentPortal';

const firebase = vi.hoisted(() => ({ auth: {} as object | null }));
vi.mock('../../services/firebase', () => ({
  get auth() {
    return firebase.auth;
  },
  googleProvider: {},
}));
const usernameAuth = vi.hoisted(() => ({ submitParentCredentials: vi.fn() }));
vi.mock('../../services/parentUsernameAuth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/parentUsernameAuth')>()),
  submitParentCredentials: usernameAuth.submitParentCredentials,
}));
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('../../services/accountService', () => ({ getAccountKind: vi.fn() }));
vi.mock('../../services/accountRole', () => ({ writeAccountRole: vi.fn() }));
vi.mock('../../services/parentService', () => ({
  hasLearnerProfile: vi.fn(),
  hasLearnerUsername: vi.fn(),
  isParentAccount: vi.fn(),
  markParentAccount: vi.fn(),
  finishParentAccount: vi.fn(),
  readLearnerProfileState: vi.fn(),
}));
const funnel = vi.hoisted(() => ({ trackFunnel: vi.fn() }));
vi.mock('../../services/analytics/funnel', () => funnel);
vi.mock('./ParentHome', () => ({
  ParentHome: ({ initialCode, onSignOut }: { initialCode: string | null; onSignOut: () => void }) => (
    <div>
      <p>בית ההורים {initialCode ?? 'ללא קוד'}</p>
      <button type="button" onClick={onSignOut}>יציאה מהבית</button>
    </div>
  ),
}));

const PARENT = { uid: 'parent-1' };
const USERNAME_PARENT = { uid: 'parent-1', email: 'dana.levi@peachnote.tutor.local' };
let emitAuth: (user: unknown) => void;

function renderPortal(initialCode: string | null = null) {
  render(<ParentPortal initialCode={initialCode} />);
}
const signIn = (user: unknown) => act(async () => { emitAuth(user); });

beforeEach(() => {
  firebase.auth = {};
  [onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, writeAccountRole, getAccountKind,
    hasLearnerProfile, hasLearnerUsername, isParentAccount, markParentAccount, finishParentAccount, readLearnerProfileState].forEach((fn) => vi.mocked(fn).mockReset());
  vi.mocked(onAuthStateChanged).mockImplementation(((_auth: unknown, next: (user: unknown) => void) => {
    emitAuth = next;
    return () => undefined;
  }) as never);
  vi.mocked(getAccountKind).mockReturnValue('google' as never);
  vi.mocked(hasLearnerProfile).mockResolvedValue(false);
  vi.mocked(hasLearnerUsername).mockResolvedValue(true);
  window.sessionStorage.clear();
  vi.mocked(isParentAccount).mockResolvedValue(false);
  vi.mocked(markParentAccount).mockResolvedValue(undefined);
  vi.mocked(finishParentAccount).mockResolvedValue(undefined);
  vi.mocked(readLearnerProfileState).mockResolvedValue('none');
  window.localStorage.clear();
  funnel.trackFunnel.mockReset();
  window.history.replaceState(null, '', '/?parent');
});

describe('ParentPortal Pro link', () => {
  it('counts a parent sign-in from a Pro ask link', async () => {
    window.history.replaceState(null, '', '/?parent=ABCD2345&pro=1');
    renderPortal('ABCD2345');
    await signIn(PARENT);

    expect(await screen.findByText('בית ההורים ABCD2345')).toBeInTheDocument();
    expect(funnel.trackFunnel).toHaveBeenCalledWith('parent_pro_signin_done');
  });

  it('does not count a sign-in from a plain parent link', async () => {
    renderPortal('ABCD2345');
    await signIn(PARENT);

    expect(await screen.findByText('בית ההורים ABCD2345')).toBeInTheDocument();
    expect(funnel.trackFunnel).not.toHaveBeenCalled();
  });
});

describe('ParentPortal signed out', () => {
  it('shows loading until Firebase reports who is signed in', () => {
    renderPortal();

    expect(screen.getByRole('status')).toHaveTextContent('טוענים');
  });

  it('invites the parent to sign in with Google and shows the code from the link', async () => {
    renderPortal('ABCD2345');
    await signIn(null);

    expect(screen.getByRole('heading', { name: 'אזור הורים' })).toBeInTheDocument();
    expect(screen.getByText('ABCD2345')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ילד או ילדה? לכניסה של הלומדים' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: 'כניסה עם Google' })).toBeEnabled();
  });

  it('cannot sign in when Firebase is not configured', async () => {
    firebase.auth = null;
    renderPortal();

    expect(await screen.findByRole('button', { name: 'כניסה עם Google' })).toBeDisabled();
  });

  it('signs in with the Google popup', async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithPopup).mockResolvedValue({} as never);
    renderPortal();
    await signIn(null);

    await user.click(screen.getByRole('button', { name: 'כניסה עם Google' }));

    expect(signInWithPopup).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request'])('says nothing when the parent closes the popup (%s)', async (code) => {
    const user = userEvent.setup();
    vi.mocked(signInWithPopup).mockRejectedValue({ code });
    renderPortal();
    await signIn(null);

    await user.click(screen.getByRole('button', { name: 'כניסה עם Google' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows an error for any other sign-in failure', async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithPopup).mockRejectedValue({ code: 'auth/internal-error' });
    renderPortal();
    await signIn(null);

    await user.click(screen.getByRole('button', { name: 'כניסה עם Google' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו להתחבר עם Google');
  });

  it('redirects when the popup is blocked, and explains when that fails too', async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithPopup).mockRejectedValue({ code: 'auth/popup-blocked' });
    vi.mocked(signInWithRedirect).mockResolvedValueOnce(undefined as never);
    renderPortal();
    await signIn(null);

    await user.click(screen.getByRole('button', { name: 'כניסה עם Google' }));
    expect(signInWithRedirect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    vi.mocked(signInWithRedirect).mockRejectedValueOnce(new Error('no'));
    await user.click(screen.getByRole('button', { name: 'כניסה עם Google' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('הדפדפן חסם');
  });
});

describe('ParentPortal signed in', () => {
  it('marks a new Google account as a parent and opens the parent home with the code', async () => {
    renderPortal('ABCD2345');
    await signIn(PARENT);

    expect(await screen.findByText('בית ההורים ABCD2345')).toBeInTheDocument();
    expect(markParentAccount).toHaveBeenCalledWith('parent-1', expect.any(Date), null);
    expect(writeAccountRole).toHaveBeenCalledWith('parent-1', 'parent');
  });

  it('lets a Google account that is both a learner and a marked parent in', async () => {
    vi.mocked(hasLearnerProfile).mockResolvedValue(true);
    vi.mocked(isParentAccount).mockResolvedValue(true);
    renderPortal();
    await signIn(PARENT);

    expect(await screen.findByText(/בית ההורים/)).toBeInTheDocument();
  });

  it('turns away a Google account that is a learner account', async () => {
    vi.mocked(hasLearnerProfile).mockResolvedValue(true);
    renderPortal();
    await signIn(PARENT);

    expect(await screen.findByRole('alert')).toHaveTextContent('משמש כחשבון של לומד');
    expect(writeAccountRole).toHaveBeenCalledWith('parent-1', 'learner');
    expect(markParentAccount).not.toHaveBeenCalled();
  });

  it('turns away a username learner account', async () => {
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    renderPortal();
    await signIn(PARENT);

    expect(await screen.findByRole('alert')).toHaveTextContent('מחוברים כרגע לחשבון של לומד');
    expect(markParentAccount).not.toHaveBeenCalled();
  });

  it('asks to try again when the account check fails', async () => {
    vi.mocked(hasLearnerProfile).mockRejectedValue(new Error('offline'));
    renderPortal();
    await signIn(PARENT);

    expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו לבדוק את החשבון');
  });

  it('reads again when a read is refused right after the sign-in (another tab not caught up yet)', async () => {
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    vi.mocked(isParentAccount)
      .mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'permission-denied' }))
      .mockResolvedValue(true);
    renderPortal();
    await signIn(USERNAME_PARENT);

    expect(await screen.findByText(/בית ההורים/, {}, { timeout: 2500 })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(isParentAccount).toHaveBeenCalledTimes(2);
  });

  it('checks the account again from the error screen', async () => {
    const user = userEvent.setup();
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    vi.mocked(isParentAccount).mockRejectedValueOnce({ code: 'unavailable' }).mockResolvedValue(true);
    renderPortal();
    await signIn(USERNAME_PARENT);
    expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו לבדוק את החשבון');

    await user.click(screen.getByRole('button', { name: 'נסו שוב' }));

    expect(await screen.findByText(/בית ההורים/)).toBeInTheDocument();
  });

  it('signs out from the refusal screen and forgets the role', async () => {
    const user = userEvent.setup();
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    renderPortal();
    await signIn(PARENT);

    await user.click(await screen.findByRole('button', { name: 'התנתקות' }));

    expect(writeAccountRole).toHaveBeenLastCalledWith('parent-1', null);
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('signs out from the parent home', async () => {
    const user = userEvent.setup();
    renderPortal();
    await signIn(PARENT);

    await user.click(await screen.findByRole('button', { name: 'יציאה מהבית' }));

    expect(writeAccountRole).toHaveBeenLastCalledWith('parent-1', null);
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe('ParentPortal sign-up (parents page, owner decision 2026-12-12)', () => {
  beforeEach(() => {
    usernameAuth.submitParentCredentials.mockReset().mockResolvedValue({ ok: true });
    window.history.replaceState(null, '', '/?parent&signup=1');
  });

  it('opens on the sign-up with Google first, and both ways wait for the agreement', async () => {
    const user = userEvent.setup();
    renderPortal();
    await signIn(null);

    expect(screen.getByRole('heading', { name: 'הרשמה להורים' })).toBeInTheDocument();
    const google = screen.getByRole('button', { name: 'הרשמה עם Google' });
    expect(google).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'אין לכם Google? בחרו שם משתמש' }));
    expect(screen.getByRole('button', { name: 'פתיחת חשבון הורה' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox'));
    expect(google).toBeEnabled();
    expect(screen.getByRole('button', { name: 'פתיחת חשבון הורה' })).toBeEnabled();
  });

  it('saves the agreement with a new Google parent', async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithPopup).mockResolvedValue({} as never);
    renderPortal();
    await signIn(null);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'הרשמה עם Google' }));
    await signIn(PARENT);

    expect(await screen.findByText(/בית ההורים/)).toBeInTheDocument();
    expect(markParentAccount).toHaveBeenCalledWith(
      'parent-1',
      expect.any(Date),
      expect.objectContaining({ termsVersion: expect.any(String), privacyVersion: expect.any(String), acceptedAt: expect.any(String) })
    );
  });

  it('opens a username parent account and marks it with the agreement', async () => {
    const user = userEvent.setup();
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    vi.mocked(hasLearnerUsername).mockResolvedValue(false);
    renderPortal();
    await signIn(null);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'אין לכם Google? בחרו שם משתמש' }));
    await user.type(screen.getByLabelText(/שם משתמש/), 'dana.levi');
    await user.type(screen.getByLabelText(/סיסמה/), 'long-pass-1');
    await user.click(screen.getByRole('button', { name: 'פתיחת חשבון הורה' }));
    expect(usernameAuth.submitParentCredentials).toHaveBeenCalledWith('signup', 'dana.levi', 'long-pass-1');
    window.localStorage.setItem(PARENT_SIGNUP_PENDING_KEY, '{}');
    await signIn(USERNAME_PARENT);

    expect(await screen.findByText(/בית ההורים/)).toBeInTheDocument();
    expect(finishParentAccount).toHaveBeenCalledWith('parent-1', expect.objectContaining({ termsVersion: expect.any(String) }));
    expect(writeAccountRole).toHaveBeenCalledWith('parent-1', 'parent');
    // The note that kept other tabs off this account is gone once it is a parent's
    expect(window.localStorage.getItem(PARENT_SIGNUP_PENDING_KEY)).toBeNull();
  });

  it('shows why a username sign-up failed and stays on the form', async () => {
    const user = userEvent.setup();
    usernameAuth.submitParentCredentials.mockResolvedValue({ ok: false, errorHe: 'שם המשתמש הזה כבר תפוס. כדאי לבחור שם אחר.' });
    renderPortal();
    await signIn(null);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'אין לכם Google? בחרו שם משתמש' }));
    await user.type(screen.getByLabelText(/שם משתמש/), 'noa12');
    await user.type(screen.getByLabelText(/סיסמה/), 'long-pass-1');
    await user.click(screen.getByRole('button', { name: 'פתיחת חשבון הורה' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('כבר תפוס');
    expect(screen.getByRole('button', { name: 'פתיחת חשבון הורה' })).toBeEnabled();
  });

  it('lets a username parent sign in again, without a new agreement', async () => {
    const user = userEvent.setup();
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    vi.mocked(isParentAccount).mockResolvedValue(true);
    renderPortal();
    await signIn(null);
    await user.click(screen.getByRole('button', { name: 'כבר רשומים? כניסה' }));
    await user.click(screen.getByRole('button', { name: 'נרשמתם עם שם משתמש? כניסה כאן' }));
    await user.type(screen.getByLabelText(/שם משתמש/), 'dana.levi');
    await user.type(screen.getByLabelText(/סיסמה/), 'long-pass-1');
    await user.click(screen.getByRole('button', { name: 'כניסה' }));
    expect(usernameAuth.submitParentCredentials).toHaveBeenCalledWith('signin', 'dana.levi', 'long-pass-1');
    await signIn(PARENT);

    expect(await screen.findByText(/בית ההורים/)).toBeInTheDocument();
    expect(markParentAccount).not.toHaveBeenCalled();
  });

  it('keeps the agreement through the Google redirect, when the popup is blocked', async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithPopup).mockRejectedValue({ code: 'auth/popup-blocked' });
    vi.mocked(signInWithRedirect).mockResolvedValue(undefined as never);
    renderPortal();
    await signIn(null);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'הרשמה עם Google' }));
    expect(signInWithRedirect).toHaveBeenCalled();

    // Back from Google: a new page load
    document.body.innerHTML = '';
    renderPortal();
    await signIn(PARENT);

    expect(await screen.findByText(/בית ההורים/)).toBeInTheDocument();
    expect(markParentAccount).toHaveBeenCalledWith('parent-1', expect.any(Date), expect.objectContaining({ termsVersion: expect.any(String) }));
    expect(window.sessionStorage.getItem(PENDING_PARENT_CONSENT_KEY)).toBeNull();
  });

  it('keeps the agreement when saving the marker failed, so the next try still has it', async () => {
    window.sessionStorage.setItem(
      PENDING_PARENT_CONSENT_KEY,
      JSON.stringify({ termsVersion: 't', privacyVersion: 'p', acceptedAt: new Date().toISOString() })
    );
    vi.mocked(markParentAccount).mockRejectedValue(new Error('offline'));
    renderPortal();
    await signIn(PARENT);

    expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו לבדוק את החשבון');
    expect(window.sessionStorage.getItem(PENDING_PARENT_CONSENT_KEY)).not.toBeNull();
  });

  it('lets a username parent whose sign-up was cut short finish it with the agreement', async () => {
    const user = userEvent.setup();
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    vi.mocked(hasLearnerUsername).mockResolvedValue(false);
    renderPortal();
    await signIn(USERNAME_PARENT);

    expect(await screen.findByRole('heading', { name: 'עוד צעד אחד' })).toBeInTheDocument();
    const finish = screen.getByRole('button', { name: 'סיום פתיחת החשבון' });
    expect(finish).toBeDisabled();
    await user.click(screen.getByRole('checkbox'));
    await user.click(finish);

    expect(await screen.findByText(/בית ההורים/)).toBeInTheDocument();
    expect(finishParentAccount).toHaveBeenCalledWith('parent-1', expect.objectContaining({ termsVersion: expect.any(String) }));
    expect(writeAccountRole).toHaveBeenCalledWith('parent-1', 'parent');
  });

  it('waits for a sign-up another tab is finishing, instead of asking to finish it here', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    vi.mocked(hasLearnerUsername).mockResolvedValue(false);
    window.localStorage.setItem(PARENT_SIGNUP_PENDING_KEY, JSON.stringify({ email: USERNAME_PARENT.email, atMs: Date.now() }));
    renderPortal();
    await signIn(USERNAME_PARENT);
    expect(screen.queryByRole('heading', { name: 'עוד צעד אחד' })).not.toBeInTheDocument();

    // The other tab saved the marker
    vi.mocked(isParentAccount).mockResolvedValue(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(1600); });

    expect(await screen.findByText(/בית ההורים/)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('lets a parent whose account an older learner tab gave an unused profile finish too', async () => {
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    vi.mocked(hasLearnerUsername).mockResolvedValue(false);
    vi.mocked(readLearnerProfileState).mockResolvedValue('empty');
    renderPortal();
    await signIn(USERNAME_PARENT);

    expect(await screen.findByRole('heading', { name: 'עוד צעד אחד' })).toBeInTheDocument();
  });

  it('never lets a username learner who played become a parent', async () => {
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    vi.mocked(hasLearnerUsername).mockResolvedValue(false);
    vi.mocked(readLearnerProfileState).mockResolvedValue('used');
    window.sessionStorage.setItem(
      PENDING_PARENT_CONSENT_KEY,
      JSON.stringify({ termsVersion: 't', privacyVersion: 'p', acceptedAt: new Date().toISOString() })
    );
    renderPortal();
    await signIn(USERNAME_PARENT);

    expect(await screen.findByRole('alert')).toHaveTextContent('מחוברים כרגע לחשבון של לומד');
    expect(finishParentAccount).not.toHaveBeenCalled();
  });

  it('never turns a username learner who signs in here into a parent', async () => {
    const user = userEvent.setup();
    vi.mocked(getAccountKind).mockReturnValue('password' as never);
    renderPortal();
    await signIn(null);
    await user.click(screen.getByRole('button', { name: 'כבר רשומים? כניסה' }));
    await user.click(screen.getByRole('button', { name: 'נרשמתם עם שם משתמש? כניסה כאן' }));
    await user.type(screen.getByLabelText(/שם משתמש/), 'noa12');
    await user.type(screen.getByLabelText(/סיסמה/), 'long-pass-1');
    await user.click(screen.getByRole('button', { name: 'כניסה' }));
    await signIn(PARENT);

    expect(await screen.findByRole('alert')).toHaveTextContent('מחוברים כרגע לחשבון של לומד');
    expect(markParentAccount).not.toHaveBeenCalled();
  });

  it('shows EnglishVibe, gear button and logout button in the top bar when signed in', async () => {
    const user = userEvent.setup();
    renderPortal();
    await signIn(PARENT);

    expect(await screen.findByText('EnglishVibe')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'הגדרות' })).toBeInTheDocument();
    const logoutBtn = screen.getByRole('button', { name: 'התנתקות' });
    expect(logoutBtn).toBeInTheDocument();
    await user.click(logoutBtn);
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
