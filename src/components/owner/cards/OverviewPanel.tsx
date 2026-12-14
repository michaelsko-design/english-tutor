import React from 'react';
import { Users, Crown, Activity, Clock } from 'lucide-react';
import type { OwnerStats } from '../../../services/ownerStatsService';
import { percent } from '../ownerShared';
import { KpiCard } from './KpiCard';
import { ActivityTrendChart } from './ActivityTrendChart';
import { AttentionStrip, type OverviewTargetTab } from './AttentionStrip';
import { HealthSnapshotCard } from './HealthSnapshotCard';

function missionTrendDelta(daily: OwnerStats['daily']): { pct: number; label: string } | null {
  if (daily.length < 14) return null;
  const prev7 = daily.slice(0, 7).reduce((sum, d) => sum + d.missions, 0);
  const last7 = daily.slice(7, 14).reduce((sum, d) => sum + d.missions, 0);
  if (prev7 === 0) return null;
  const pct = Math.round(((last7 - prev7) / prev7) * 100);
  return { pct, label: `${pct >= 0 ? '+' : ''}${pct}% vs prev 7d` };
}

interface OverviewPanelProps {
  stats: OwnerStats;
  onNavigateTab?: (tab: OverviewTargetTab) => void;
}

export const OverviewPanel: React.FC<OverviewPanelProps> = ({ stats, onNavigateTab = () => {} }) => {
  const { totals, active, averages, daily, parents, signups, proBreakdown, usage } = stats;
  const proShare = totals.registered ? Math.round((totals.pro / totals.registered) * 100) : 0;
  const stickiness = active.last30d > 0 ? Math.round((active.last1d / active.last30d) * 100) : 0;
  const minutes = averages.minutesPerActiveDay;
  const missionDelta = missionTrendDelta(daily);
  const hasRetention = usage?.retention.day1 != null || usage?.retention.day7 != null;

  return (
    <div className="space-y-4 sm:space-y-6">
      <AttentionStrip stats={stats} onNavigateTab={onNavigateTab} />

      {/* 2x2 KPI Grid on Mobile, 4-across on Desktop */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {/* KPI 1: Active Learners */}
        <KpiCard
          title="Active Learners"
          value={active.last7d.toLocaleString()}
          icon={Activity}
          accentColor="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
          badge={{
            text: `DAU ${active.last1d}`,
            tone: 'accent',
          }}
          breakdown={
            <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <span>
                  MAU <strong className="text-slate-700 dark:text-slate-200">{active.last30d}</strong>
                </span>
                <span title="Daily Active Users / Monthly Active Users">
                  Sticky <strong className="text-emerald-600 dark:text-emerald-400">{stickiness}%</strong>
                </span>
              </div>
              {missionDelta && (
                <p
                  className={`font-semibold tabular-nums ${
                    missionDelta.pct >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {missionDelta.label} missions
                </p>
              )}
            </div>
          }
        />

        {/* KPI 2: Total Learners & Sign-ups */}
        <KpiCard
          title="Total Learners"
          value={totals.registered.toLocaleString()}
          icon={Users}
          accentColor="bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400"
          badge={{
            text: signups ? `+${signups.last7d} (7d)` : `${totals.guests} guests`,
            tone: signups && signups.last7d > 0 ? 'positive' : 'neutral',
          }}
          breakdown={
            signups ? (
              <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center justify-between gap-x-2">
                  <span>
                    <strong className="text-slate-700 dark:text-slate-200">+{signups.today}</strong> today
                  </span>
                  <span>
                    <strong className="text-slate-700 dark:text-slate-200">+{parents.createdLast7d ?? 0}</strong> parents (7d)
                  </span>
                </div>
                <p>{totals.guests} guests</p>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Onboarded:</span>
                  <span className="font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                    {totals.onboarded} ({percent(totals.registered ? totals.onboarded / totals.registered : 0)})
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${totals.registered ? (totals.onboarded / totals.registered) * 100 : 0}%` }}
                  />
                </div>
              </div>
            )
          }
        />

        {/* KPI 3: Pro Subscribers */}
        <KpiCard
          title="Pro Subscribers"
          value={totals.pro.toLocaleString()}
          icon={Crown}
          accentColor="bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400"
          badge={{
            text: `${proShare}% of registered`,
            tone: 'positive',
          }}
          breakdown={
            proBreakdown ? (
              <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-x-2 tabular-nums">
                  <span>
                    <strong className="text-slate-700 dark:text-slate-200">{proBreakdown.paid}</strong> paid
                  </span>
                  <span>·</span>
                  <span>
                    <strong className="text-slate-700 dark:text-slate-200">{proBreakdown.trial}</strong> trial
                  </span>
                  {proBreakdown.comp > 0 && (
                    <>
                      <span>·</span>
                      <span>
                        <strong className="text-slate-700 dark:text-slate-200">{proBreakdown.comp}</strong> comp
                      </span>
                    </>
                  )}
                </div>
                {(proBreakdown.pastDue > 0 || proBreakdown.canceling > 0) && (
                  <p className="font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                    {proBreakdown.pastDue > 0 && `${proBreakdown.pastDue} past-due`}
                    {proBreakdown.pastDue > 0 && proBreakdown.canceling > 0 && ' · '}
                    {proBreakdown.canceling > 0 && `${proBreakdown.canceling} canceling`}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Free-to-Pro:</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">{proShare}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, proShare)}%` }} />
                </div>
              </div>
            )
          }
        />

        {/* KPI 4: Retention & Pace */}
        <KpiCard
          title="Retention & Pace"
          value={`${averages.missionsPerActiveDay} / day`}
          icon={Clock}
          accentColor="bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400"
          badge={{
            text:
              usage?.retention.day1 != null
                ? `D1 ${percent(usage.retention.day1)}`
                : minutes !== null
                  ? `${minutes} min/day`
                  : 'No time logged',
            tone: usage?.retention.day1 != null || minutes !== null ? 'positive' : 'neutral',
          }}
          breakdown={
            <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
              {hasRetention && (
                <div className="flex flex-wrap items-center justify-between gap-x-2 tabular-nums">
                  <span>
                    D1 <strong className="text-slate-700 dark:text-slate-200">{percent(usage?.retention.day1 ?? null)}</strong>
                  </span>
                  <span>
                    D7 <strong className="text-slate-700 dark:text-slate-200">{percent(usage?.retention.day7 ?? null)}</strong>
                  </span>
                </div>
              )}
              <p className="tabular-nums">
                {minutes !== null ? `${minutes} min/day` : `Averaged over ${averages.windowDays}d`}
              </p>
            </div>
          }
        />
      </div>

      {/* Main Chart + Health Snapshot */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ActivityTrendChart daily={daily} />
        </div>
        <div className="lg:col-span-4">
          <HealthSnapshotCard stats={stats} onNavigateTab={onNavigateTab} />
        </div>
      </div>
    </div>
  );
};
