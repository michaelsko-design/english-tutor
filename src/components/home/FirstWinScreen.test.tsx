import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProfile, TEST_THEME } from '../../test/fixtures';
import { FirstWinScreen } from './FirstWinScreen';

const firebase = vi.hoisted(() => ({ auth: { currentUser: { uid: 'child-1', isAnonymous: false } as { uid: string; isAnonymous: boolean } } }));
vi.mock('../../services/firebase', () => ({
  auth: firebase.auth,
  isFirebaseConfigured: true,
  getAppCheckToken: async () => null,
}));

const push = vi.hoisted(() => ({
  getReminderSupport: vi.fn(),
  isReminderOn: vi.fn(),
  enableReminder: vi.fn(),
  getNotificationPermission: vi.fn(),
}));
vi.mock('../../services/push/pushSubscription', () => push);

const analytics = vi.hoisted(() => ({ trackEvent: vi.fn() }));
vi.mock('../../services/analytics', () => analytics);

const parents = vi.hoisted(() => ({ listParentsOfChild: vi.fn(), createParentInvite: vi.fn() }));
vi.mock('../../services/parentService', () => parents);

const onUpdateProfile = vi.fn();
const onContinue = vi.fn();

beforeEach(() => {
  firebase.auth.currentUser = { uid: 'child-1', isAnonymous: false };
  Object.values(push).forEach((fn) => fn.mockReset());
  push.getReminderSupport.mockReturnValue('supported');
  push.isReminderOn.mockResolvedValue(false);
  push.enableReminder.mockResolvedValue({ ok: true });
  push.getNotificationPermission.mockReturnValue('default');
  parents.listParentsOfChild.mockReset().mockResolvedValue([]);
  parents.createParentInvite.mockReset().mockResolvedValue({ ok: true, value: { code: 'ABC123', invite: {} } });
  Object.defineProperty(navigator, 'share', { value: vi.fn().mockResolvedValue(undefined), configurable: true });
  onUpdateProfile.mockReset();
  onContinue.mockReset();
  analytics.trackEvent.mockReset();
});

function renderScreenWith(profile: ReturnType<typeof makeProfile>) {
  return render(
    <FirstWinScreen profile={profile} theme={TEST_THEME} streakDays={1} onUpdateProfile={onUpdateProfile} onContinue={onContinue} />
  );
}

function renderScreen(profile = makeProfile({ name: 'נועה' })) {
  render(
    <FirstWinScreen profile={profile} theme={TEST_THEME} streakDays={1} onUpdateProfile={onUpdateProfile} onContinue={onContinue} />
  );
  return userEvent.setup();
}

type User = ReturnType<typeof userEvent.setup>;
const askYes = () => screen.findByRole('button', { name: 'כן, תזכירו לי' });
async function declineAsk(user: User) {
  await user.click(await screen.findByRole('button', { name: 'לא עכשיו' }));
}
const showOffHeading = () => screen.findByRole('heading', { name: /שלחו להורים/ });

describe('FirstWinScreen', () => {
  it('shows the stars the first mission earned, not always three', () => {
    const { unmount } = renderScreenWith(makeProfile({ name: 'נועה', missionProgress: { 'g4-u1-m1': 1 } }));
    // The stars are drawn as pictures (emoji become images), so the row is checked by its label
    expect(screen.getByRole('img', { name: 'כוכב אחד' }).children).toHaveLength(1);
    unmount();
    renderScreenWith(makeProfile({ name: 'נועה', missionProgress: { 'g4-u1-m1': 3 } }));
    expect(screen.getByRole('img', { name: '3 כוכבים' }).children).toHaveLength(3);
  });

  it('shows no stars after a lesson with nothing to score', () => {
    renderScreenWith(makeProfile({ name: 'נועה', missionProgress: {} }));
    expect(screen.queryByRole('img', { name: /כוכב/ })).not.toBeInTheDocument();
  });

  it('counts the first win once when it shows', () => {
    const { rerender } = renderScreenWith(makeProfile({ name: 'נועה' }));
    rerender(
      <FirstWinScreen profile={makeProfile({ name: 'נועה' })} theme={TEST_THEME} streakDays={1} onUpdateProfile={onUpdateProfile} onContinue={onContinue} />
    );
    expect(analytics.trackEvent.mock.calls.filter(([name]) => name === 'first_win_shown')).toHaveLength(1);
  });

  it("tells a new learner about tomorrow's gift, and not one who already claimed it", async () => {
    const { unmount } = renderScreenWith(makeProfile({ name: 'נועה' }));
    expect(screen.getByText(/מחר מחכה לכם מתנה: 20/)).toBeInTheDocument();
    unmount();
    renderScreenWith(makeProfile({ name: 'נועה', hasClaimedWelcomeBack: true }));
    expect(screen.queryByText(/מחר מחכה לכם מתנה/)).not.toBeInTheDocument();
  });

  describe('the reminder ask is part of the celebration (onboarding step 6)', () => {
    it('asks on the celebration itself, with no extra screen or tap', async () => {
      renderScreen();
      expect(screen.getByRole('heading', { name: /כל הכבוד/ })).toBeInTheDocument();
      expect(screen.getByText(/יום 1 ברצף/)).toBeInTheDocument();
      // The ask covers "tomorrow", so the streak line no longer says it
      expect(screen.queryByText(/חוזרים מחר/)).not.toBeInTheDocument();
      expect(await askYes()).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /רוצה שאזכיר לך מחר/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'לא עכשיו' })).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(analytics.trackEvent).toHaveBeenCalledWith('reminder_ask_shown');
    });

    it('turns the reminder on with no gift, counts it as ask 1 and goes on to the parent share', async () => {
      const user = renderScreen();
      await user.click(await askYes());
      expect(push.enableReminder).toHaveBeenCalledWith('child-1', expect.objectContaining({ isShabbatObserver: expect.any(Boolean) }));
      expect(analytics.trackEvent).toHaveBeenCalledWith('reminder_opt_in');
      expect(analytics.trackEvent).toHaveBeenCalledWith('reminder_opt_in_firstwin');
      expect(await screen.findByText(/נתראה מחר/)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'ממשיכים' }));
      const updated = onUpdateProfile.mock.calls[0][0];
      expect(updated).toMatchObject({ reminderAskCount: 1 });
      expect(updated.reminderDeclinedAtStr).toBeUndefined();
      expect(updated.stats.diamonds).toBe(makeProfile().stats.diamonds);
      expect(await showOffHeading()).toBeInTheDocument();
      expect(onContinue).not.toHaveBeenCalled();
    });

    it('remembers a "not now" and moves straight on to the parent share', async () => {
      const user = renderScreen();
      await declineAsk(user);
      expect(push.enableReminder).not.toHaveBeenCalled();
      expect(analytics.trackEvent).toHaveBeenCalledWith('reminder_ask_declined');
      expect(onUpdateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ reminderAskCount: 1, reminderDeclinedAtStr: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })
      );
      expect(await showOffHeading()).toBeInTheDocument();
    });

    it('shows a plain "go on" where the ask cannot work, and records no ask', async () => {
      push.getNotificationPermission.mockReturnValue('denied');
      const user = renderScreen();
      await user.click(await screen.findByRole('button', { name: 'ממשיכים' }));
      expect(await showOffHeading()).toBeInTheDocument();
      expect(push.isReminderOn).not.toHaveBeenCalled();
      expect(onUpdateProfile).not.toHaveBeenCalled();
      expect(analytics.trackEvent).not.toHaveBeenCalledWith('reminder_ask_shown');
    });

    it('does not ask when the reminder is already on', async () => {
      push.isReminderOn.mockResolvedValue(true);
      const user = renderScreen();
      await user.click(await screen.findByRole('button', { name: 'ממשיכים' }));
      expect(await showOffHeading()).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'כן, תזכירו לי' })).not.toBeInTheDocument();
    });

    it('shows the install steps on iPhone outside the Home Screen app', async () => {
      push.getReminderSupport.mockReturnValue('needs-install');
      const user = renderScreen();
      expect(await screen.findByRole('list', { name: 'שלבי ההוספה למסך הבית' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'הבנתי' }));
      expect(onUpdateProfile).toHaveBeenCalledWith(expect.objectContaining({ reminderAskCount: 1 }));
      expect(await showOffHeading()).toBeInTheDocument();
    });

    it('does not ask a guest, who cannot receive reminders, and goes home', async () => {
      firebase.auth.currentUser = { uid: 'guest-1', isAnonymous: true };
      const user = renderScreen();
      await user.click(screen.getByRole('button', { name: 'ממשיכים' }));
      expect(push.enableReminder).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'כן, תזכירו לי' })).not.toBeInTheDocument();
      expect(onContinue).toHaveBeenCalledWith('home');
    });
  });

  describe('the parent share (show-off)', () => {
    it('prepares the parent link while the celebration shows, and makes one invite only', async () => {
      const user = renderScreen();
      // Asked for before the child reaches the share, so the message is ready when they do
      await waitFor(() => expect(parents.createParentInvite).toHaveBeenCalledTimes(1));
      await declineAsk(user);
      expect(await screen.findByRole('button', { name: 'שליחה להורים' })).toBeInTheDocument();
      expect(screen.queryByText(/מכינים את ההודעה/)).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'שליחה להורים' }));
      expect(parents.createParentInvite).toHaveBeenCalledTimes(1);
      expect(parents.listParentsOfChild).toHaveBeenCalledTimes(1);
    });

    it('makes no invite for a guest', async () => {
      firebase.auth.currentUser = { uid: 'guest-1', isAnonymous: true };
      renderScreen();
      await Promise.resolve();
      expect(parents.listParentsOfChild).not.toHaveBeenCalled();
      expect(parents.createParentInvite).not.toHaveBeenCalled();
    });

    it('shares the first win with a parent link and pays the gift once', async () => {
      const profile = makeProfile({ name: 'נועה', gradeId: 'grade-4' });
      const user = renderScreen(profile);
      await declineAsk(user);
      await user.click(await screen.findByRole('button', { name: 'שליחה להורים' }));

      expect(navigator.share).toHaveBeenCalledWith(
        expect.objectContaining({ text: expect.stringMatching(/נועה סיימה היום את המשימה הראשונה[\s\S]*ABC123[\s\S]*\?parent=ABC123$/) })
      );
      expect(analytics.trackEvent).toHaveBeenCalledWith('show_off_shared');
      expect(onUpdateProfile).toHaveBeenLastCalledWith(expect.objectContaining({ hasEarnedShowOffReward: true }));
      expect(screen.getByText(/נשלח!/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /למשימה הבאה/ }));
      expect(onContinue).toHaveBeenCalledWith('nextMission');
      expect(analytics.trackEvent).not.toHaveBeenCalledWith('show_off_skipped');
    });

    it('does not pay the share gift twice', async () => {
      const user = renderScreen(makeProfile({ name: 'נועה', hasEarnedShowOffReward: true }));
      await declineAsk(user);
      onUpdateProfile.mockReset();
      expect(screen.queryByText(/מתנה על השליחה/)).not.toBeInTheDocument();
      await user.click(await screen.findByRole('button', { name: 'שליחה להורים' }));
      expect(onUpdateProfile).not.toHaveBeenCalled();
    });

    it('goes straight on to the next mission, counting the share as skipped', async () => {
      const user = renderScreen();
      await declineAsk(user);
      await user.click(await screen.findByRole('button', { name: /למשימה הבאה/ }));
      expect(analytics.trackEvent).toHaveBeenCalledWith('show_off_skipped');
      expect(onContinue).toHaveBeenCalledTimes(1);
      expect(onContinue).toHaveBeenCalledWith('nextMission');
    });

    it('lets the learner go home instead', async () => {
      const user = renderScreen();
      await declineAsk(user);
      await user.click(await screen.findByRole('button', { name: 'למסך הבית' }));
      expect(analytics.trackEvent).toHaveBeenCalledWith('show_off_skipped');
      expect(onContinue).toHaveBeenCalledWith('home');
    });

    it('shows a retry when the parent link cannot be made, and the retry asks again', async () => {
      parents.listParentsOfChild.mockRejectedValueOnce(new Error('offline'));
      const user = renderScreen();
      await declineAsk(user);
      expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו להכין את ההודעה');
      expect(screen.getByRole('button', { name: /למשימה הבאה/ })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'לנסות שוב' }));
      expect(await screen.findByRole('button', { name: 'שליחה להורים' })).toBeInTheDocument();
      expect(parents.listParentsOfChild).toHaveBeenCalledTimes(2);
    });
  });
});
