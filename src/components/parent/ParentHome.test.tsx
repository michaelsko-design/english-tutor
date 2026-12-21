import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from 'firebase/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ParentLink } from '../../data/parentLink';
import { TEST_THEME } from '../../test/fixtures';
import { toLocalDateStr } from '../../utils/dates';
import { ParentHome } from './ParentHome';

const parentService = vi.hoisted(() => ({
  listChildrenOfParent: vi.fn(),
  previewParentCode: vi.fn(),
  claimParentCode: vi.fn(),
  loadReportSnapshot: vi.fn(),
  unlinkParent: vi.fn(),
  resetChildPin: vi.fn(),
  getParentWeeklyEmailPref: vi.fn(),
  setParentWeeklyEmailPref: vi.fn(),
}));
vi.mock('../../services/parentService', () => parentService);
vi.mock('../../services/parentChildService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/parentChildService')>()),
  hasParentAgreement: vi.fn().mockResolvedValue(true),
  createChildForParent: vi.fn(),
}));
vi.mock('../progressReport/WeeklyReportScreen', () => ({
  WeeklyReportScreen: ({ profile }: { profile: { name: string } }) => <div role="dialog">דוח של {profile.name}</div>,
}));

const USER = { uid: 'parent-1', email: 'parent@example.com', isAnonymous: false, providerData: [{ providerId: 'google.com' }] } as unknown as User;
const LINK: ParentLink = {
  parentUid: 'parent-1', childUid: 'child-1', childName: 'נועה', childAvatar: '🐱', inviteCode: 'ABCD2345',
  linkedAt: '2026-03-04T10:00:00.000Z',
};
const SNAPSHOT = {
  name: 'נועה', gender: 'girl', gradeId: 'grade-7', preferredTier: 'explorer', isShabbatObserver: true,
  stats: { level: 2, streakDays: 1 }, missionProgress: {}, activityLog: [], updatedAt: '2026-03-04T10:00:00.000Z',
};

function renderHome(initialCode: string | null = null) {
  render(<ParentHome user={USER} theme={TEST_THEME} initialCode={initialCode} onSignOut={vi.fn()} />);
}

beforeEach(() => {
  Object.values(parentService).forEach((fn) => fn.mockReset());
  parentService.listChildrenOfParent.mockResolvedValue([]);
  parentService.getParentWeeklyEmailPref.mockResolvedValue(true);
  parentService.setParentWeeklyEmailPref.mockResolvedValue({ ok: true, value: false });
});

describe('ParentHome', () => {
  it('explains how to connect when there is no learner yet', async () => {
    renderHome();

    expect(await screen.findByText(/עוד לא חובר אף לומד/)).toBeInTheDocument();
  });

  it('opens the child account form by itself while there is no learner yet', async () => {
    renderHome();

    expect(await screen.findByRole('form', { name: 'פתיחת חשבון לילד או לילדה' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'ביטול' })).not.toBeInTheDocument();
  });

  it('offers another child account once there is a learner, and can close the form', async () => {
    const user = userEvent.setup();
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue(null);
    renderHome();

    await user.click(await screen.findByRole('button', { name: '+ הוספת ילד/ה' }));
    expect(screen.getByRole('form', { name: 'פתיחת חשבון לילד או לילדה' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ביטול' }));
    expect(screen.queryByRole('form', { name: 'פתיחת חשבון לילד או לילדה' })).not.toBeInTheDocument();
  });

  it('shows whose code it is and connects only after the parent confirms', async () => {
    const user = userEvent.setup();
    parentService.previewParentCode.mockResolvedValue({
      ok: true,
      value: { childName: 'נועה', childAvatar: '🐱', childUid: 'child-1', expiresAtMs: 1 },
    });
    parentService.claimParentCode.mockResolvedValue({ ok: true, value: LINK });
    parentService.listChildrenOfParent.mockResolvedValueOnce([]).mockResolvedValue([LINK]);
    renderHome('ABCD2345');

    expect(await screen.findByText(/לחבר את/)).toHaveTextContent('נועה');
    expect(parentService.claimParentCode).not.toHaveBeenCalled();
    // The parent must first say they are the child's parent or guardian
    expect(screen.getByRole('button', { name: 'אישור החיבור' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /ההורה או האפוטרופוס/ }));
    await user.click(screen.getByRole('button', { name: 'אישור החיבור' }));

    expect(parentService.claimParentCode).toHaveBeenCalledWith('parent-1', 'ABCD2345', expect.any(Date), 'p***@example.com');
    expect(await screen.findByRole('status')).toHaveTextContent('מחובר/ת');
    expect(await screen.findByRole('button', { name: 'לדוח המלא' })).toBeInTheDocument();
  });

  it('shows the error for a code that is not found', async () => {
    parentService.previewParentCode.mockResolvedValue({ ok: false, errorHe: 'הקוד לא נמצא או שפג תוקפו.' });
    renderHome('ABCD2345');

    expect(await screen.findByRole('alert')).toHaveTextContent('הקוד לא נמצא');
    expect(screen.queryByRole('button', { name: 'אישור החיבור' })).not.toBeInTheDocument();
  });

  it('shows weekly days, new words and learning minutes on the learner card', async () => {
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue({
      ...SNAPSHOT,
      stats: { level: 4, streakDays: 6, streakLastDateStr: toLocalDateStr(new Date()) },
      activityLog: [{ dateStr: toLocalDateStr(new Date()), sessions: 2, activeSeconds: 900 }],
    });
    renderHome();

    const line = await screen.findByRole('list', { name: 'תמצית' });
    expect(line).toHaveTextContent('1ימי למידה');
    expect(line).toHaveTextContent('0מילים חדשות');
    expect(line).toHaveTextContent('15 דק׳זמן למידה');
  });

  it('shows an actionable handover prompt for a learner without a snapshot and opens PIN reset on click', async () => {
    const user = userEvent.setup();
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue(null);
    renderHome();

    expect(await screen.findByText(/עוד לא התחבר\/ה לאפליקציה/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'יצירת קוד סודי ושליחה לילד/ה' }));
    expect(await screen.findByText(/קוד סודי חדש ל.*נועה/)).toBeInTheDocument();
    // The PIN form is on screen: the prompt steps aside so the two don't repeat each other
    expect(screen.queryByText(/עוד לא התחבר\/ה לאפליקציה/)).not.toBeInTheDocument();
  });

  it('never says a learner has not signed in when the snapshot failed to load', async () => {
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockRejectedValue(new Error('offline'));
    renderHome();

    expect(await screen.findByText(/לא הצלחנו לטעון את הנתונים של נועה/)).toBeInTheDocument();
    expect(screen.queryByText(/עוד לא התחבר\/ה לאפליקציה/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'יצירת קוד סודי ושליחה לילד/ה' })).not.toBeInTheDocument();
  });

  it('opens the weekly report from the learner snapshot', async () => {
    const user = userEvent.setup();
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue(SNAPSHOT);
    renderHome();

    await user.click(await screen.findByRole('button', { name: 'לדוח המלא' }));

    expect(await screen.findByRole('dialog')).toHaveTextContent('דוח של נועה');
  });

  it('says so when the learner has no report yet', async () => {
    const user = userEvent.setup();
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue(null);
    renderHome();

    await user.click(await screen.findByRole('button', { name: 'לדוח המלא' }));

    expect(await screen.findByRole('status')).toHaveTextContent('עדיין אין דוח');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sets a new PIN for a learner after the parent types it twice', async () => {
    const user = userEvent.setup();
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.resetChildPin.mockResolvedValue({ ok: true, value: { username: 'noa12' } });
    renderHome();

    await user.click(await screen.findByRole('button', { name: 'החלפת קוד סודי' }));
    await user.type(screen.getByLabelText('הקוד החדש:'), '2468');
    await user.type(screen.getByLabelText('שוב, לאישור:'), '2468');
    await user.click(screen.getByRole('button', { name: 'החלפת הקוד' }));

    expect(parentService.resetChildPin).toHaveBeenCalledWith('child-1', '2468');
    expect(await screen.findByRole('status')).toHaveTextContent('הקוד הסודי של נועה הוחלף');
    // The new details can go to the child straight away
    expect(screen.getByRole('region', { name: 'פרטי הכניסה' })).toHaveTextContent('noa12');
  });

  it('opens the native share menu directly from "שלח פרטי כניסה לילד" without resetting the PIN', async () => {
    const user = userEvent.setup();
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue(null);
    renderHome();

    await user.click(await screen.findByRole('button', { name: 'שלח פרטי כניסה לילד' }));

    expect(share).toHaveBeenCalledTimes(1);
    expect(share.mock.calls[0][0].text).toContain('נועה');
    expect(share.mock.calls[0][0].text).toContain(window.location.origin);
    expect(parentService.resetChildPin).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('הקוד החדש:')).not.toBeInTheDocument();
  });

  it('closes the sent details when the parent opens the form for another child', async () => {
    const user = userEvent.setup();
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue(null);
    parentService.resetChildPin.mockResolvedValue({ ok: true, value: { username: 'noa12' } });
    renderHome();

    await user.click(await screen.findByRole('button', { name: 'החלפת קוד סודי' }));
    await user.type(screen.getByLabelText('הקוד החדש:'), '2468');
    await user.type(screen.getByLabelText('שוב, לאישור:'), '2468');
    await user.click(screen.getByRole('button', { name: 'החלפת הקוד' }));
    await screen.findByRole('region', { name: 'פרטי הכניסה' });
    await user.click(await screen.findByRole('button', { name: '+ הוספת ילד/ה' }));

    expect(screen.queryByRole('region', { name: 'פרטי הכניסה' })).not.toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'פתיחת חשבון לילד או לילדה' })).toBeInTheDocument();
  });

  it('shows "+ הוספת ילד/ה" in the learner switcher alongside the child', async () => {
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue(null);
    renderHome();

    const add = await screen.findByRole('button', { name: '+ הוספת ילד/ה' });
    const childName = screen.getByRole('heading', { name: /נועה/ });
    expect(childName).toBeInTheDocument();
    expect(add).toBeInTheDocument();
  });

  it('opens the parent-code form above the children list when chosen from settings', async () => {
    const user = userEvent.setup();
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue(null);
    const onCloseSettings = vi.fn();
    render(<ParentHome user={USER} theme={TEST_THEME} initialCode={null} isSettingsOpen onCloseSettings={onCloseSettings} />);

    await user.click(await screen.findByRole('button', { name: 'חיבור לומד קיים עם קוד הורים' }));

    expect(onCloseSettings).toHaveBeenCalledTimes(1);
    const codeInput = screen.getByLabelText(/חיבור לומד חדש: קוד ההורים/);
    const childrenHeading = screen.getByRole('heading', { name: 'הלומדים המחוברים' });
    expect(codeInput.compareDocumentPosition(childrenHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('counts newly mastered 3-star mission words once grade curriculum loads', async () => {
    const today = toLocalDateStr(new Date());
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue({
      ...SNAPSHOT,
      gradeId: 'grade-2',
      missionProgress: { 'g2-u1-m1': 3 },
      activityLog: [
        {
          dateStr: today,
          sessions: 1,
          voiceWords: 0,
          threeStarSessions: 1,
          xpEarned: 50,
          starsGained: 3,
          missionStars: { 'g2-u1-m1': 3 },
          firstCompletedIds: ['g2-u1-m1'],
          activeSeconds: 180,
        },
      ],
    });
    renderHome();

    const line = await screen.findByRole('list', { name: 'תמצית' });
    await waitFor(() => {
      expect(line).toHaveTextContent('3מילים חדשות');
    });
    expect(line).toHaveTextContent('1ימי למידה');
    expect(line).toHaveTextContent('3 דק׳זמן למידה');
  });

  it('surfaces the Word Lists card for a linked child and shares the ?open=word-lists link', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue(SNAPSHOT);
    const user = userEvent.setup();
    renderHome();

    expect(await screen.findByText(/יש הכתבה או מבחן השבוע/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'שליחת קישור מהיר לתרגול מילים להכתבה' }));

    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('/?open=word-lists'),
      })
    );
  });

  it('toggles weekly parent email preference inside settings for Google parents', async () => {
    const user = userEvent.setup();
    render(<ParentHome user={USER} theme={TEST_THEME} initialCode={null} isSettingsOpen onSignOut={vi.fn()} />);

    const toggle = await screen.findByRole('checkbox', { name: /סיכום שבועי במייל/ });
    expect(toggle).toBeChecked();

    await user.click(toggle);
    expect(parentService.setParentWeeklyEmailPref).toHaveBeenCalledWith(false);
    expect(toggle).not.toBeChecked();
  });

  it('highlights ParentWordListsCard and strips ?open=word-lists when opened by a parent', async () => {
    window.history.replaceState(null, '', '/?open=word-lists');
    parentService.listChildrenOfParent.mockResolvedValue([LINK]);
    parentService.loadReportSnapshot.mockResolvedValue(SNAPSHOT);
    renderHome();

    const card = await screen.findByRole('region', { name: 'תרגול מילים להכתבה' });
    await waitFor(() => expect(card.className).toContain('ring-2'));
    expect(window.location.search).toBe('');
  });
});
