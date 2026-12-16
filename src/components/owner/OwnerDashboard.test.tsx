import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OwnerStats } from '../../services/ownerStatsService';

type AuthListener = (user: unknown) => void;
const firebaseMock = vi.hoisted(() => ({
  listener: null as null | ((user: unknown) => void),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  getRedirectResult: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('../../services/firebase', () => ({
  auth: {},
  googleProvider: {},
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, listener: AuthListener) => {
    firebaseMock.listener = listener;
    return () => {};
  },
  signInWithPopup: (...args: unknown[]) => firebaseMock.signInWithPopup(...args),
  signInWithRedirect: (...args: unknown[]) => firebaseMock.signInWithRedirect(...args),
  getRedirectResult: (...args: unknown[]) => firebaseMock.getRedirectResult(...args),
  signOut: (...args: unknown[]) => firebaseMock.signOut(...args),
}));

const mockFetchOwnerStats = vi.fn();
const mockFetchOwnerUsers = vi.fn();
vi.mock('../../services/ownerStatsService', () => ({
  fetchOwnerStats: (...args: unknown[]) => mockFetchOwnerStats(...args),
  fetchOwnerUsers: (...args: unknown[]) => mockFetchOwnerUsers(...args),
}));

vi.mock('../../services/ownerTestUsersService', () => ({
  fetchTestUsers: async () => ({ ok: true, users: [] }),
  addTestUser: async () => ({ ok: true, users: [] }),
  removeTestUser: async () => ({ ok: true, users: [] }),
}));

import { OwnerDashboard } from './OwnerDashboard';

const mockStats: OwnerStats = {
  generatedAt: '2026-10-31T15:00:00Z',
  totals: {
    registered: 120,
    guests: 30,
    pro: 24,
    onboarded: 100,
  },
  active: {
    last1d: 25,
    last7d: 85,
    last30d: 110,
  },
  averages: {
    windowDays: 28,
    missionsPerActiveDay: 3.5,
    minutesPerActiveDay: 14.2,
    trackedShare: 0.82,
  },
  byGrade: [
    {
      gradeId: 'grade-1',
      users: 40,
      proUsers: 10,
      missionsPerActiveUser7d: 5.2,
    },
    {
      gradeId: 'grade-2',
      users: 50,
      proUsers: 12,
      missionsPerActiveUser7d: 6.8,
    },
    {
      gradeId: 'grade-3',
      users: 30,
      proUsers: 2,
      missionsPerActiveUser7d: 4.1,
    },
  ],
  daily: [
    {
      dateStr: '2026-10-24', // Friday
      activeUsers: 15,
      missions: 45,
      activeMinutes: 180,
    },
    {
      dateStr: '2026-10-25', // Saturday
      activeUsers: 12,
      missions: 35,
      activeMinutes: 150,
    },
    {
      dateStr: '2026-10-26', // Sunday
      activeUsers: 28,
      missions: 95,
      activeMinutes: 380,
    },
  ],
  parents: {
    withChildren: 18,
    links: 25,
    avgKidsPerParent: 1.39,
  },
  reminders: {
    subscribers: 48,
    windowDays: 14,
    sent: 110,
    practised: 44,
    conversionRate: 0.4,
    byKind: {
      streak: { sent: 70, practised: 32 },
      comeback: { sent: 40, practised: 12 },
    },
    daily: [
      { dateStr: '2026-10-24', sent: 12, practised: 5 },
      { dateStr: '2026-10-25', sent: 10, practised: 4 },
      { dateStr: '2026-10-26', sent: 15, practised: 7 },
    ],
  },
  excludedTestUsers: 2,
};

const mockGoogleUser = {
  uid: 'owner-uid',
  isAnonymous: false,
  providerData: [{ providerId: 'google.com' }],
};

beforeEach(() => {
  firebaseMock.listener = null;
  firebaseMock.signInWithPopup.mockReset();
  firebaseMock.signInWithRedirect.mockReset();
  firebaseMock.getRedirectResult.mockReset().mockResolvedValue(null);
  firebaseMock.signOut.mockReset();
  vi.unstubAllGlobals();
  mockFetchOwnerStats.mockReset();
  window.localStorage.removeItem('english_tutor_owner_cohort');
  window.localStorage.removeItem('english_tutor_owner_done_actions_v1');
  window.history.replaceState(null, '', window.location.pathname);
});

describe('OwnerDashboard', () => {
  it('renders Google sign-in prompt when not authenticated with Google', async () => {
    render(<OwnerDashboard />);
    // simulate anonymous / non-google user
    firebaseMock.listener?.(null);

    expect(await screen.findByText("Owner Verification Required")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign in with Google/i })).toBeInTheDocument();
  });

  it('triggers Google popup sign-in on button click', async () => {
    render(<OwnerDashboard />);
    firebaseMock.listener?.(null);

    const button = await screen.findByRole('button', { name: /Sign in with Google/i });
    fireEvent.click(button);

    expect(firebaseMock.signInWithPopup).toHaveBeenCalledTimes(1);
    expect(firebaseMock.signInWithRedirect).not.toHaveBeenCalled();
  });

  it('uses redirect sign-in in the installed (standalone) owner app, where a popup loses its state on phones', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(display-mode: standalone)' }));
    render(<OwnerDashboard />);
    firebaseMock.listener?.(null);

    fireEvent.click(await screen.findByRole('button', { name: /Sign in with Google/i }));

    expect(firebaseMock.signInWithRedirect).toHaveBeenCalledTimes(1);
    expect(firebaseMock.signInWithPopup).not.toHaveBeenCalled();
  });

  it('shows an error when the redirect sign-in came back failed', async () => {
    firebaseMock.getRedirectResult.mockRejectedValue({ code: 'auth/missing-initial-state' });
    render(<OwnerDashboard />);
    firebaseMock.listener?.(null);

    expect(await screen.findByText('Google sign-in failed.')).toBeInTheDocument();
  });

  async function renderReady() {
    mockFetchOwnerStats.mockResolvedValue({ ok: true, stats: mockStats });
    render(<OwnerDashboard />);
    firebaseMock.listener?.(mockGoogleUser);
    expect(await screen.findByText('EnglishVibe · Owner Command')).toBeInTheDocument();
    await screen.findByRole('tablist');
  }

  it('opens on the Overview tab with KPIs and the activity chart', async () => {
    await renderReady();
    expect(screen.getByText('Live Aggregates')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');

    expect(screen.getAllByText('Total Learners')[0]).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('30 guests')).toBeInTheDocument();
    expect(screen.getByText('Pro Subscribers')).toBeInTheDocument();
    expect(screen.getByText('20% of registered')).toBeInTheDocument();
    expect(screen.getByText('85')).toBeInTheDocument();
    expect(screen.getByText('Daily Learning Activity')).toBeInTheDocument();
    expect(screen.getByText('14-Day Missions:')).toBeInTheDocument();
    expect(screen.getByText('175')).toBeInTheDocument();

    // Other tabs' content is not rendered
    expect(screen.queryByText('Learners by Grade')).not.toBeInTheDocument();
    expect(screen.getByText(/2 test accounts excluded/)).toBeInTheDocument();
  });

  it('shows grades and families on the Learners tab', async () => {
    await renderReady();
    fireEvent.click(screen.getByRole('tab', { name: 'Learners' }));

    expect(screen.getByText('Learners by Grade')).toBeInTheDocument();
    expect(screen.getByText('Grade 1')).toBeInTheDocument();
    expect(screen.getByText('Grade 3')).toBeInTheDocument();
    expect(screen.getByText('Top Velocity: Grade 2')).toBeInTheDocument();
    expect(screen.getByText('Family & Parent Ecosystem')).toBeInTheDocument();
    expect(screen.getAllByText('18').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('1.39')).toBeInTheDocument();
  });

  it('shows the reminder engine on the Engagement tab', async () => {
    await renderReady();
    fireEvent.click(screen.getByRole('tab', { name: 'Engagement' }));

    expect(screen.getByText('Streak Reminder Engine')).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(screen.getByText('Rescue Rate')).toBeInTheDocument();
    expect(screen.getByText('Keep your streak')).toBeInTheDocument();
    expect(screen.getByText('Come back')).toBeInTheDocument();
  });

  it('shows the tester lists on the Testers tab', async () => {
    await renderReady();
    fireEvent.click(screen.getByRole('tab', { name: 'Testers' }));

    expect(await screen.findByRole('heading', { name: /^Test accounts/ })).toBeInTheDocument();
    expect(window.location.hash).toBe('#testers');
  });

  it('lists users by sign-up date on the Users tab', async () => {
    mockFetchOwnerUsers.mockResolvedValue({
      ok: true,
      users: [
        {
          uid: 'u1', username: 'noa12', isGuest: false, isGoogle: false, name: 'Noa', gender: 'girl', age: 9, gradeId: 'grade-3',
          isOnboarded: true, src: 'wa_family', campaign: 'hanukkah', createdMs: Date.now(), lastActiveMs: null,
        },
        {
          uid: 'u2', username: 'dad@gmail.com', isGuest: false, isGoogle: true, name: 'Dan', gender: 'boy', age: 8, gradeId: 'grade-2',
          isOnboarded: true, src: 'landing', campaign: null, createdMs: Date.now(), lastActiveMs: null,
        },
      ],
    });
    await renderReady();
    fireEvent.click(screen.getByRole('tab', { name: 'Users' }));

    expect(await screen.findByText('noa12')).toBeInTheDocument();
    // Only the Google sign-up carries the badge, so its email isn't mistaken for a typed username
    expect(screen.getAllByText('Google')).toHaveLength(1);
    expect(screen.getByText('dad@gmail.com').closest('td')).toHaveTextContent('Google');
    for (const value of ['Noa', 'girl', '9', 'wa_family', 'hanukkah']) expect(screen.getByText(value)).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Campaign' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Active' }));
    expect(screen.queryByText('noa12')).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#users');
  });

  it('opens the tab named in the URL hash', async () => {
    window.location.hash = '#learners';
    await renderReady();
    expect(screen.getByRole('tab', { name: 'Learners' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Learners by Grade')).toBeInTheDocument();
  });

  it('falls back to Overview for an unknown hash', async () => {
    window.location.hash = '#nonsense';
    await renderReady();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  });

  it('moves between tabs with the arrow keys', async () => {
    await renderReady();
    const overview = screen.getByRole('tab', { name: 'Overview' });
    fireEvent.keyDown(overview, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Users' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Users' }), { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  });

  it('pins the header, with Refresh inside it, and keeps the tab after refreshing', async () => {
    await renderReady();
    const header = screen.getByTestId('owner-header');
    expect(header.className).toContain('sticky');
    expect(header).toContainElement(screen.getByRole('button', { name: /Refresh/i }));

    fireEvent.click(screen.getByRole('tab', { name: 'Learners' }));
    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));
    await waitFor(() => expect(mockFetchOwnerStats).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('tab', { name: 'Learners' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Learners by Grade')).toBeInTheDocument();
  });

  it('allows manual refresh', async () => {
    mockFetchOwnerStats.mockResolvedValue({ ok: true, stats: mockStats });

    render(<OwnerDashboard />);
    firebaseMock.listener?.(mockGoogleUser);

    expect(await screen.findByText('EnglishVibe · Owner Command')).toBeInTheDocument();
    expect(mockFetchOwnerStats).toHaveBeenCalledTimes(1);

    const refreshBtn = screen.getByRole('button', { name: /Refresh/i });
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(mockFetchOwnerStats).toHaveBeenCalledTimes(2);
    });
  });

  it('displays error message when stats fetch fails', async () => {
    mockFetchOwnerStats.mockResolvedValue({ ok: false, message: 'This account is not the owner.' });

    render(<OwnerDashboard />);
    firebaseMock.listener?.(mockGoogleUser);

    expect(await screen.findByRole('alert')).toHaveTextContent('This account is not the owner.');
  });

  it('shows only launch sign-ups by default and switches to all users (remembered)', async () => {
    await renderReady();
    expect(mockFetchOwnerStats).toHaveBeenLastCalledWith('launch');
    const launchButton = screen.getByRole('button', { name: /Since launch/ });
    expect(launchButton).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'All users' }));

    await waitFor(() => expect(mockFetchOwnerStats).toHaveBeenLastCalledWith('all'));
    expect(screen.getByRole('button', { name: 'All users' })).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem('english_tutor_owner_cohort')).toBe('all');
  });

  it('says how many accounts from before launch are hidden', async () => {
    mockFetchOwnerStats.mockResolvedValue({ ok: true, stats: { ...mockStats, cohort: 'launch', excludedPreLaunch: 11 } });
    render(<OwnerDashboard />);
    firebaseMock.listener?.(mockGoogleUser);
    expect(await screen.findByText(/11 accounts from before launch hidden/)).toBeInTheDocument();
  });

  it('switches to Actions, filters by category, and persists completion', async () => {
    await renderReady();
    const actionsBtn = screen.getByRole('button', { name: /Actions/ });
    fireEvent.click(actionsBtn);

    expect(await screen.findByText('מרכז פעולות לביצוע')).toBeInTheDocument();
    expect(window.location.hash).toBe('#actions');

    const firstCheckbox = screen.getAllByRole('checkbox')[0];
    expect(firstCheckbox).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(firstCheckbox);
    expect(firstCheckbox).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'מוצר ופיתוח' }));
    expect(screen.getByText(/הבלטת יבואן רשימות המילים/)).toBeInTheDocument();
  });

  it('switches to Marketing, Research, and Reviews and copies templates', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    await renderReady();
    fireEvent.click(screen.getByRole('button', { name: 'Marketing' }));
    expect(await screen.findByText('תבניות פרסום מוכנות להעתקה')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'העתק' })[0]);
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/הועתק/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Research' }));
    expect(await screen.findByText('קהלי יעד ופרסונות (Beachhead)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reviews' }));
    expect(await screen.findByText(/סקירת שבוע 1 להשקה השקטה/)).toBeInTheDocument();
  });

  it('shows All clear in AttentionStrip when there are no alerts', async () => {
    await renderReady();
    expect(screen.getByText(/All clear — no open Grow tasks/)).toBeInTheDocument();
    expect(screen.getByText('Daily Health')).toBeInTheDocument();
  });

  it('shows actionable alerts, tab badges, health snapshot, and rich KPIs when data is present', async () => {
    const richStats: OwnerStats = {
      ...mockStats,
      signups: { today: 3, last7d: 14, prev7d: 10 },
      proBreakdown: { paid: 18, trial: 4, comp: 2, pastDue: 1, canceling: 2 },
      daily: [
        ...Array.from({ length: 7 }, (_, i) => ({
          dateStr: `2026-10-${String(13 + i).padStart(2, '0')}`,
          activeUsers: 10,
          missions: 20,
          activeMinutes: 60,
          signups: 1,
        })),
        ...Array.from({ length: 7 }, (_, i) => ({
          dateStr: `2026-10-${String(20 + i).padStart(2, '0')}`,
          activeUsers: 15,
          missions: 30,
          activeMinutes: 90,
          signups: 2,
        })),
      ],
      usage: {
        windowDays: 14,
        hasData: true,
        funnel: {
          sessions: 100, onboardingViewed: 90, onboarded: 80, greeted: 70, firstLesson: 60,
          toured: 20, tourSkipped: 10, reminderOn: 40, welcomeBack: 30, comebackStarted: 10,
          weekOne: 25, placed: 50, firstMission: 75, threeStars: 40,
        },
        preAuth: [],
        missionsByTier: { explorer: 100, challenger: 50, master: 20 },
        retention: { day1: 0.45, day7: 0.22 },
        features: [],
        growth: [],
        onboarding: [],
        errors: [],
        struggle: { missionStarts: 100, missionAbandons: 15, hintsUsed: 10, ttsErrors: 2 },
        stuckMissions: [],
        devices: [],
        testers: [],
        feedback: [],
        recentErrorCount: 4,
        recentFeedbackCount: 2,
      },
      conversion: {
        gates: [
          { id: 'activation', label: 'Activated, of sign-ups', direction: 'min', target: 0.3, rethink: 0.2, value: 0.35, numerator: 35, sample: 100, status: 'green' },
          { id: 'wall', label: 'Reached wall', direction: 'min', target: 0.4, rethink: null, value: 0.25, numerator: 10, sample: 40, status: 'red' },
        ],
        segments: [],
        parentLinkOpens: { all: 0, pro: 0 },
        parentProSteps: { signIn: 0, plansView: 0, submit: 0 },
        visitsBySource: [],
        wallByGrade: [],
      },
    };
    mockFetchOwnerStats.mockResolvedValue({ ok: true, stats: richStats });
    render(<OwnerDashboard />);
    firebaseMock.listener?.(mockGoogleUser);
    expect(await screen.findByText('1 past-due Pro')).toBeInTheDocument();

    // Rich KPI details
    expect(screen.getByText('+14 (7d)')).toBeInTheDocument();
    expect(screen.getByText('+50% vs prev 7d missions')).toBeInTheDocument();
    expect(screen.getByText('1 past-due · 2 canceling')).toBeInTheDocument();
    expect(screen.getByText('D1 45%')).toBeInTheDocument();

    // Health Snapshot
    expect(screen.getByText('Success Gates')).toBeInTheDocument();
    expect(screen.getByText('35%')).toBeInTheDocument();
    expect(screen.getByText('15%')).toBeInTheDocument();

    // Tab badges
    expect(screen.getByRole('tab', { name: /Funnel\s*1/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Engagement\s*4/ })).toBeInTheDocument();

    // Metric switcher & tap inspection on ActivityTrendChart
    fireEvent.click(screen.getByRole('button', { name: 'Sign-ups' }));
    expect(screen.getByText('14-Day Sign-ups:').parentElement).toHaveTextContent('21');

    // Click attention pill to jump to Engagement
    fireEvent.click(screen.getByRole('button', { name: '4 errors (48h)' }));
    expect(screen.getByRole('tab', { name: /Engagement/ })).toHaveAttribute('aria-selected', 'true');
  });

  it.each([
    {
      health: { status: 'healthy' as const, lastRunAt: new Date().toISOString(), lastStatus: 'ok' as const, lastRunSent: 2, lastRunFailed: 0 },
      label: 'Healthy',
    },
    {
      health: { status: 'degraded' as const, lastRunAt: new Date().toISOString(), lastStatus: 'ok' as const, lastRunSent: 1, lastRunFailed: 2 },
      label: 'Push errors',
    },
    {
      health: { status: 'unhealthy' as const, lastRunAt: null, lastStatus: null, lastRunSent: 0, lastRunFailed: 0 },
      label: 'Not running',
    },
  ])('shows notification service health flag ($label) on the Engagement tab', async ({ health, label }) => {
    mockFetchOwnerStats.mockResolvedValue({
      ok: true,
      stats: { ...mockStats, reminders: { ...mockStats.reminders, health } },
    });
    render(<OwnerDashboard />);
    firebaseMock.listener?.(mockGoogleUser);
    expect(await screen.findByText('EnglishVibe · Owner Command')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Engagement' }));
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
