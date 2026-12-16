import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { User, getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { Crown, RefreshCw, LogOut, TrendingUp } from 'lucide-react';
import { auth, googleProvider } from '../../services/firebase';
import { fetchOwnerStats, type OwnerCohort, type OwnerStats } from '../../services/ownerStatsService';
import { OWNER_ACTION_ITEMS } from '../../data/ownerCommandCenter';
import { CohortSwitch, readSavedCohort, saveCohort } from './CohortSwitch';
import { TestAccountsCard } from './TestAccountsCard';
import { EarlyTestersCard } from './EarlyTestersCard';
import { UsageCard } from './UsageCard';
import { UsersCard } from './UsersCard';
import { SuccessGatesCard } from './SuccessGatesCard';
import { ConversionFunnelCard } from './ConversionFunnelCard';
import { GatewayTasksCard } from './GatewayTasksCard';
import { OwnerTabs, type OwnerTabDef } from './OwnerTabs';
import { OverviewPanel } from './cards/OverviewPanel';
import { ReminderEngineCard } from './cards/ReminderEngineCard';
import { GradeDistributionCard } from './cards/GradeDistributionCard';
import { ParentEcosystemCard } from './cards/ParentEcosystemCard';

/** Running as the installed app (home-screen icon), not in a browser tab */
const isStandalone = (): boolean =>
  window.matchMedia?.('(display-mode: standalone)').matches === true ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; stats: OwnerStats };

const ActionCenterPanel = React.lazy(() =>
  import('./command/ActionCenterPanel').then((m) => ({ default: m.ActionCenterPanel })),
);
const MarketingHubPanel = React.lazy(() =>
  import('./command/MarketingHubPanel').then((m) => ({ default: m.MarketingHubPanel })),
);
const MarketResearchPanel = React.lazy(() =>
  import('./command/MarketResearchPanel').then((m) => ({ default: m.MarketResearchPanel })),
);
const LaunchReviewsPanel = React.lazy(() =>
  import('./command/LaunchReviewsPanel').then((m) => ({ default: m.LaunchReviewsPanel })),
);

const SECTION_IDS = ['analytics', 'actions', 'marketing', 'research', 'reviews'] as const;
type SectionId = (typeof SECTION_IDS)[number];

const SECTIONS: ReadonlyArray<{ id: SectionId; label: string }> = [
  { id: 'analytics', label: 'Analytics' },
  { id: 'actions', label: 'Actions' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'research', label: 'Research' },
  { id: 'reviews', label: 'Reviews' },
];

const TAB_IDS = ['overview', 'users', 'funnel', 'learners', 'engagement', 'testers'] as const;
export type OwnerTabId = (typeof TAB_IDS)[number];

const BASE_TABS: ReadonlyArray<OwnerTabDef<OwnerTabId>> = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'funnel', label: 'Funnel' },
  { id: 'learners', label: 'Learners' },
  { id: 'engagement', label: 'Engagement' },
  { id: 'testers', label: 'Testers' },
];

function sectionFromHash(hash: string): SectionId {
  const id = hash.replace(/^#/, '');
  if ((SECTION_IDS as readonly string[]).includes(id)) return id as SectionId;
  return 'analytics';
}

function tabFromHash(hash: string): OwnerTabId {
  const id = hash.replace(/^#/, '');
  return (TAB_IDS as readonly string[]).includes(id) ? (id as OwnerTabId) : 'overview';
}

function countOpenActions(): number {
  let done = new Set<string>();
  try {
    const raw = window.localStorage.getItem('english_tutor_owner_done_actions_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) done = new Set(parsed.filter((x) => typeof x === 'string'));
    }
  } catch {
    // ignore
  }
  return OWNER_ACTION_ITEMS.filter((item) => item.bucket !== 'gated' && !done.has(item.id)).length;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

// ---------------------------------------------------------------------------
// Tab panels
// ---------------------------------------------------------------------------

const StatsView: React.FC<{
  stats: OwnerStats;
  tab: OwnerTabId;
  onNavigateTab: (id: OwnerTabId) => void;
  onTestUsersChanged: () => void;
}> = ({
  stats,
  tab,
  onNavigateTab,
  onTestUsersChanged,
}) => {
  const { totals, averages, byGrade, parents, reminders } = stats;

  return (
    <div className="space-y-6">
      <div role="tabpanel" id={`owner-panel-${tab}`} aria-labelledby={`owner-tab-${tab}`} className="space-y-6">
        {tab === 'overview' && (
          <>
            {stats.gatewayTasks && stats.gatewayTasks.length > 0 && <GatewayTasksCard tasks={stats.gatewayTasks} />}
            <OverviewPanel stats={stats} onNavigateTab={onNavigateTab} />
          </>
        )}

        {tab === 'users' && <UsersCard />}

        {tab === 'funnel' &&
          (stats.conversion ? (
            <>
              <SuccessGatesCard gates={stats.conversion.gates} />
              <ConversionFunnelCard conversion={stats.conversion} />
            </>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">The server did not send the funnel yet. Refresh after the next deploy.</p>
          ))}

        {tab === 'learners' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <GradeDistributionCard byGrade={byGrade} />
            <ParentEcosystemCard parents={parents} totals={totals} averages={averages} />
          </div>
        )}

        {tab === 'engagement' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 xl:col-span-4">
              <ReminderEngineCard reminders={reminders} totals={totals} />
            </div>
            <div className="lg:col-span-7 xl:col-span-8">
              <UsageCard usage={stats.usage} />
            </div>
          </div>
        )}

        {tab === 'testers' && (
          <>
            <EarlyTestersCard />
            <TestAccountsCard onChanged={onTestUsersChanged} />
          </>
        )}
      </div>

      <div className="flex flex-col items-center justify-between gap-2 border-t border-slate-200/70 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:flex-row">
        <span>Updated: {new Date(stats.generatedAt).toLocaleString('en-GB')}</span>
        <span>
          Telemetry covers the rolling 12-week profile activity log.{tab === 'users' ? ' The Users tab lists accounts by name' : ' Aggregates only'}
          {stats.excludedTestUsers > 0 && ` · ${stats.excludedTestUsers} test ${stats.excludedTestUsers === 1 ? 'account' : 'accounts'} excluded`}
          {!!stats.excludedPreLaunch && ` · ${stats.excludedPreLaunch} ${stats.excludedPreLaunch === 1 ? 'account' : 'accounts'} from before launch hidden`}.
        </span>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Root Dashboard Screen
// ---------------------------------------------------------------------------

export const OwnerDashboard: React.FC = () => {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const [signInError, setSignInError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [section, setSection] = useState<SectionId>(() => sectionFromHash(window.location.hash));
  const [tab, setTab] = useState<OwnerTabId>(() => tabFromHash(window.location.hash));
  const [cohort, setCohort] = useState<OwnerCohort>(readSavedCohort);
  const [openActionCount, setOpenActionCount] = useState<number>(countOpenActions);

  useEffect(() => {
    if (!auth) {
      setUser(null);
      return undefined;
    }
    return onAuthStateChanged(auth, setUser);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setSection(sectionFromHash(window.location.hash));
      setTab(tabFromHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSectionChange = useCallback(
    (next: SectionId) => {
      setSection(next);
      window.history.replaceState(null, '', `#${next === 'analytics' ? tab : next}`);
    },
    [tab],
  );

  const handleTabChange = useCallback((id: OwnerTabId) => {
    setSection('analytics');
    setTab(id);
    window.history.replaceState(null, '', `#${id}`);
  }, []);

  // Keeps the current numbers and tab on screen while reloading (only the first load shows the full-page spinner)
  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    setLoad((prev) => (prev.status === 'ready' ? prev : { status: 'loading' }));
    const result = await fetchOwnerStats(cohort);
    setLoad((prev) =>
      result.ok
        ? { status: 'ready', stats: result.stats }
        : prev.status === 'ready'
          ? prev
          : { status: 'error', message: result.message },
    );
    setIsRefreshing(false);
  }, [cohort]);

  // After the test-account list changed: reload the numbers in place (no spinner, so the list card keeps its state)
  const reloadQuietly = useCallback(async () => {
    const result = await fetchOwnerStats(cohort);
    if (result.ok) setLoad({ status: 'ready', stats: result.stats });
  }, [cohort]);

  const handleCohortChange = useCallback((next: OwnerCohort) => {
    saveCohort(next);
    setCohort(next);
  }, []);

  const isGoogleUser = !!user && !user.isAnonymous && user.providerData.some((p) => p.providerId === 'google.com');

  useEffect(() => {
    if (isGoogleUser) void refresh();
  }, [isGoogleUser, refresh]);

  // Coming back from a redirect sign-in (the installed app): show a failure instead of a silent sign-in screen
  useEffect(() => {
    if (!auth) return;
    getRedirectResult(auth).catch(() => setSignInError('Google sign-in failed.'));
  }, []);

  const handleSignIn = async () => {
    if (!auth || !googleProvider) return;
    setSignInError(null);
    try {
      // The installed owner app (/owner/, standalone) opens a popup in a separate browser context on
      // phones, so the Google handler finds no sign-in state ("missing initial state"). Redirect keeps
      // it in the app's own window; the handler is on our origin (/__/auth proxy).
      if (isStandalone()) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setSignInError('Google sign-in failed.');
      }
    }
  };

  const updatedAt = load.status === 'ready' ? formatTime(load.stats.generatedAt) : '';
  const tabsWithBadges: ReadonlyArray<OwnerTabDef<OwnerTabId>> = React.useMemo(() => {
    if (load.status !== 'ready') return BASE_TABS;
    const gateAlerts = load.stats.conversion?.gates.filter((g) => g.status === 'red' || g.status === 'amber').length ?? 0;
    const recentErrors = load.stats.usage?.recentErrorCount ?? 0;
    return BASE_TABS.map((t) => {
      if (t.id === 'funnel' && gateAlerts > 0) return { ...t, badge: gateAlerts };
      if (t.id === 'engagement' && recentErrors > 0) return { ...t, badge: recentErrors };
      return t;
    });
  }, [load]);

  return (
    <div
      dir="ltr"
      lang="en"
      className="min-h-screen w-full bg-slate-50 text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-100"
    >
      {/* Pinned header: title, refresh / sign out, and the tab bar stay visible while scrolling */}
      <header
        data-testid="owner-header"
        className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 py-2 sm:gap-x-3 sm:py-3">
            <div className="order-1 flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-500/20 sm:h-10 sm:w-10">
                <TrendingUp className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-base font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-xl">
                    EnglishVibe · Owner Command
                  </h1>
                  <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 sm:inline-flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live Aggregates
                  </span>
                </div>
                <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                  Operational analytics, retention funnels, and monetization telemetry
                </p>
              </div>
            </div>

            {isGoogleUser && (
              <div className="order-2 flex shrink-0 items-center gap-1.5 sm:gap-2 md:order-3">
                {updatedAt && (
                  <span className="hidden text-xs text-slate-500 dark:text-slate-400 lg:inline">
                    Updated {updatedAt}
                  </span>
                )}
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm transition-all hover:bg-slate-50 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:px-3.5 sm:py-2"
                  onClick={() => void refresh()}
                  disabled={isRefreshing}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-indigo-600' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                  <span className="sr-only sm:hidden">Refresh</span>
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm transition-all hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-red-950/30 dark:hover:text-red-400 sm:px-3.5 sm:py-2"
                  onClick={() => auth && void signOut(auth)}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                  <span className="sr-only sm:hidden">Sign out</span>
                </button>
              </div>
            )}
          </div>

          {isGoogleUser && (
            <nav aria-label="Command Center sections" className="-mb-px flex gap-1 overflow-x-auto">
              {SECTIONS.map((item) => {
                const isActive = section === item.id;
                const badge = item.id === 'actions' && openActionCount > 0 ? openActionCount : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleSectionChange(item.id)}
                    className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2 text-sm font-bold transition-colors ${
                      isActive
                        ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>{item.label}</span>
                    {badge > 0 && (
                      <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-xs font-bold leading-none text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Authentication & Loading States */}
        {user === undefined && (
          <div className="flex items-center justify-center p-12 text-sm font-semibold text-slate-500">
            <RefreshCw className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
            Authenticating owner session…
          </div>
        )}

        {user !== undefined && !isGoogleUser && (
          <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <Crown className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-extrabold text-slate-900 dark:text-white">
              Owner Verification Required
            </h2>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Sign in with your verified owner Google account to view private EnglishVibe telemetry.
            </p>
            <button
              type="button"
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-indigo-500/20 transition-all hover:bg-indigo-700"
              onClick={() => void handleSignIn()}
            >
              Sign in with Google
            </button>
            {signInError && <p role="alert" className="mt-3 text-xs font-bold text-red-600">{signInError}</p>}
          </section>
        )}

        {isGoogleUser && section === 'analytics' && load.status === 'loading' && (
          <div className="flex items-center justify-center p-12 text-sm font-semibold text-slate-500">
            <RefreshCw className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
            Loading real-time telemetry…
          </div>
        )}

        {isGoogleUser && section === 'analytics' && load.status === 'error' && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-400">
            {load.message}
          </div>
        )}

        {isGoogleUser && section === 'analytics' && load.status === 'ready' && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 pt-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
              <CohortSwitch cohort={cohort} onChange={handleCohortChange} disabled={isRefreshing} />
              <OwnerTabs tabs={tabsWithBadges} active={tab} onChange={handleTabChange} />
            </div>
            <StatsView stats={load.stats} tab={tab} onNavigateTab={handleTabChange} onTestUsersChanged={() => void reloadQuietly()} />
          </div>
        )}

        {isGoogleUser && section !== 'analytics' && (
          <Suspense
            fallback={
              <div className="flex items-center justify-center p-12 text-sm font-semibold text-slate-500">
                <RefreshCw className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
                Loading section…
              </div>
            }
          >
            {section === 'actions' && (
              <ActionCenterPanel onDoneCountChange={() => setOpenActionCount(countOpenActions())} />
            )}
            {section === 'marketing' && <MarketingHubPanel />}
            {section === 'research' && <MarketResearchPanel />}
            {section === 'reviews' && <LaunchReviewsPanel />}
          </Suspense>
        )}
      </main>
    </div>
  );
};
