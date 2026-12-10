import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { TEST_THEME } from '../test/fixtures';
import { AuthModal } from './AuthModal';
import { pinToPassword } from '../utils/username';

// A stand-in auth object, so the form doesn't take the "Firebase is off" early exit
vi.mock('../services/firebase', () => ({
  auth: { currentUser: null },
  googleProvider: {},
  isFirebaseConfigured: true,
  getAppCheckToken: async () => null,
}));

vi.mock('firebase/auth', () => ({
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  signInAnonymously: vi.fn(),
  signOut: vi.fn(),
  updateProfile: vi.fn(),
}));

vi.mock('../services/accountService', () => ({
  saveGuestWithGoogle: vi.fn(),
  saveGuestWithUsername: vi.fn(),
}));

const PIN = '2468';

function renderGate(props: { isMandatory?: boolean; onClose?: () => void } = {}) {
  render(
    <AuthModal
      authUser={null}
      syncStatus="local-only"
      gender="girl"
      learnerName="נועה"
      theme={TEST_THEME}
      isMandatory={props.isMandatory ?? true}
      onClose={props.onClose}
      onSignOut={async () => {}}
    />
  );
}

/** Fills the sign-in form (or opens the new-account steps with "חדש/ה כאן?"), and submits */
async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  username: string,
  pin: string,
  mode: 'new' | 'existing' = 'existing'
) {
  // The screen opens on the sign-in form; a new learner taps "חדש/ה כאן?" under it
  if (mode === 'new') {
    await user.click(screen.getByRole('button', { name: /חדש\/ה כאן/ }));
    // A new learner first says who they are (grade 10: no parent consent), then picks the username
    await user.type(screen.getByPlaceholderText('למשל: נועה'), 'נועה');
    await user.click(screen.getByRole('button', { name: /בת/ }));
    await user.click(screen.getByRole('button', { name: 'כיתה י׳' }));
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'המשך' }));
    await user.clear(screen.getByLabelText(/שם משתמש/));
  }
  if (username) await user.type(screen.getByLabelText(/שם משתמש/), username);
  await user.type(screen.getByLabelText(/^(בחר )?קוד סודי/), pin);
  await user.click(screen.getByRole('button', { name: mode === 'new' ? /יצירת חשבון/ : /^כניסה$/ }));
}

describe('AuthModal', () => {
  beforeEach(() => {
    vi.mocked(signInWithEmailAndPassword).mockReset();
    vi.mocked(createUserWithEmailAndPassword).mockReset();
  });

  it('signs a username in with its internal sign-in address', async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithEmailAndPassword).mockResolvedValue({} as never);
    renderGate();

    await fillAndSubmit(user, 'Noa12', PIN);

    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(
      expect.anything(),
      'noa12@peachnote.tutor.local',
      pinToPassword(PIN)
    );
    expect(await screen.findByText(/ברוכה השבה!/)).toBeInTheDocument();
  });

  it('creates a new account in register mode', async () => {
    const user = userEvent.setup();
    vi.mocked(createUserWithEmailAndPassword).mockResolvedValue({ user: {} } as never);
    renderGate();

    await fillAndSubmit(user, 'noa12', PIN, 'new');

    expect(createUserWithEmailAndPassword).toHaveBeenCalledWith(
      expect.anything(),
      'noa12@peachnote.tutor.local',
      pinToPassword(PIN)
    );
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('rejects a PIN shorter than 4 digits without calling Firebase', async () => {
    const user = userEvent.setup();
    renderGate();

    await fillAndSubmit(user, 'noa12', '123');

    expect(screen.getByText(/4 ספרות/)).toBeInTheDocument();
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('refuses a Hebrew username without calling Firebase', async () => {
    const user = userEvent.setup();
    renderGate();

    await fillAndSubmit(user, 'נועה', PIN, 'new');

    expect(screen.getByRole('alert')).toHaveTextContent(/באותיות באנגלית ובמספרים בלבד/);
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('shows a wrong-PIN message when Firebase rejects the credentials', async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithEmailAndPassword).mockRejectedValue({ code: 'auth/invalid-credential' });
    renderGate();

    await fillAndSubmit(user, 'noa12', PIN);

    expect(await screen.findByText(/שם המשתמש או הסיסמה לא נכונים/)).toBeInTheDocument();
  });

  it('the mandatory sign-in gate cannot be closed', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderGate({ isMandatory: true, onClose });

    await user.keyboard('{Escape}');

    expect(screen.getByRole('dialog', { name: 'התחברות' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'סגירה' })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('the cloud panel closes with Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderGate({ isMandatory: false, onClose });

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
