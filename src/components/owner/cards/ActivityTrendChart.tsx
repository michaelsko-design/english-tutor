import React, { useMemo, useState } from 'react';
import { Calendar } from 'lucide-react';
import type { OwnerStats } from '../../../services/ownerStatsService';
import { CARD_CLASS, getDayInfo } from '../ownerShared';

type ChartMetric = 'missions' | 'users' | 'signups';

const METRIC_META: Record<
  ChartMetric,
  {
    label: string;
    totalLabel: string;
    unit: string;
    selectedBar: string;
    bar: string;
    axisSelected: string;
  }
> = {
  missions: {
    label: 'Missions',
    totalLabel: '14-Day Missions:',
    unit: 'missions',
    selectedBar: 'bg-indigo-600 shadow-sm shadow-indigo-300 dark:bg-indigo-400',
    bar: 'bg-indigo-300/80 hover:bg-indigo-400 dark:bg-indigo-700/60 dark:hover:bg-indigo-600',
    axisSelected: 'border-indigo-500 font-extrabold text-indigo-600 dark:text-indigo-400',
  },
  users: {
    label: 'Active Users',
    totalLabel: '14-Day User-Days:',
    unit: 'users',
    selectedBar: 'bg-emerald-500 shadow-sm shadow-emerald-200 dark:bg-emerald-400',
    bar: 'bg-emerald-300/80 hover:bg-emerald-400 dark:bg-emerald-700/60 dark:hover:bg-emerald-600',
    axisSelected: 'border-emerald-500 font-extrabold text-emerald-600 dark:text-emerald-400',
  },
  signups: {
    label: 'Sign-ups',
    totalLabel: '14-Day Sign-ups:',
    unit: 'sign-ups',
    selectedBar: 'bg-sky-500 shadow-sm shadow-sky-200 dark:bg-sky-400',
    bar: 'bg-sky-300/80 hover:bg-sky-400 dark:bg-sky-700/60 dark:hover:bg-sky-600',
    axisSelected: 'border-sky-500 font-extrabold text-sky-600 dark:text-sky-400',
  },
};

function valueOf(day: OwnerStats['daily'][number], metric: ChartMetric): number {
  if (metric === 'missions') return day.missions;
  if (metric === 'users') return day.activeUsers;
  return day.signups ?? 0;
}

export const ActivityTrendChart: React.FC<{ daily: OwnerStats['daily'] }> = ({ daily }) => {
  const [metric, setMetric] = useState<ChartMetric>('missions');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const hasSignups = useMemo(() => daily.some((d) => typeof d.signups === 'number'), [daily]);
  const activeMetric: ChartMetric = metric === 'signups' && !hasSignups ? 'missions' : metric;
  const meta = METRIC_META[activeMetric];

  const activeIdx = hoveredIdx ?? selectedIdx ?? (daily.length > 0 ? daily.length - 1 : null);
  const activeDay = activeIdx !== null ? daily[activeIdx] : undefined;
  const activeDayInfo = activeDay ? getDayInfo(activeDay.dateStr) : null;

  const maxVal = useMemo(
    () => Math.max(1, ...daily.map((d) => valueOf(d, activeMetric))),
    [daily, activeMetric]
  );

  const total14d = useMemo(
    () => daily.reduce((sum, d) => sum + valueOf(d, activeMetric), 0),
    [daily, activeMetric]
  );
  const avg14d = daily.length ? Math.round(total14d / daily.length) : 0;
  const peakVal = useMemo(
    () => daily.reduce((peak, cur) => Math.max(peak, valueOf(cur, activeMetric)), 0),
    [daily, activeMetric]
  );

  const metricTabs: ChartMetric[] = hasSignups ? ['missions', 'users', 'signups'] : ['missions', 'users'];

  return (
    <section className={`${CARD_CLASS} h-full`}>
      {/* Chart Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Daily Learning Activity</h2>
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400">
              Last 14 Days
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Tap or hover a day · Israel timezone
          </p>
        </div>

        {/* Metric Switcher */}
        <div
          role="group"
          aria-label="Chart metric"
          className="inline-flex self-start rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800"
        >
          {metricTabs.map((key) => {
            const isCurrent = activeMetric === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isCurrent}
                onClick={() => setMetric(key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  isCurrent
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {METRIC_META[key].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Day Inspection Pill */}
      {activeDay && activeDayInfo && (
        <div className="mt-3 flex flex-col gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-800/80 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="flex items-center gap-1.5 whitespace-nowrap font-bold text-slate-700 dark:text-slate-300">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              {activeDayInfo.weekday} {activeDayInfo.shortDate}
              {activeDayInfo.isWeekend && ' (Weekend)'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 whitespace-nowrap font-bold tabular-nums">
            <span className="text-indigo-600 dark:text-indigo-400">{activeDay.missions} missions</span>
            <span className="text-slate-400">·</span>
            <span className="text-emerald-600 dark:text-emerald-400">{activeDay.activeUsers} users</span>
            {typeof activeDay.signups === 'number' && (
              <>
                <span className="text-slate-400">·</span>
                <span className="text-sky-600 dark:text-sky-400">{activeDay.signups} sign-ups</span>
              </>
            )}
            {activeDay.activeMinutes > 0 && (
              <>
                <span className="text-slate-400">·</span>
                <span className="text-amber-600 dark:text-amber-400">{activeDay.activeMinutes}m</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Mini Stats Banner */}
      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs dark:bg-slate-800/50">
        <div className="flex flex-col items-center gap-0.5 sm:block">
          <span className="text-slate-500 dark:text-slate-400">{meta.totalLabel}</span>{' '}
          <strong className="text-slate-900 dark:text-white tabular-nums">{total14d.toLocaleString()}</strong>
        </div>
        <div className="flex flex-col items-center gap-0.5 sm:block">
          <span className="text-slate-500 dark:text-slate-400">Daily Average:</span>{' '}
          <strong className="whitespace-nowrap text-slate-900 dark:text-white tabular-nums">{avg14d} / day</strong>
        </div>
        <div className="flex flex-col items-center gap-0.5 sm:block">
          <span className="text-slate-500 dark:text-slate-400">Peak Day:</span>{' '}
          <strong className="whitespace-nowrap text-slate-900 dark:text-white tabular-nums">
            {peakVal} {meta.unit}
          </strong>
        </div>
      </div>

      {/* Single-Series Responsive Bar Chart */}
      <div className="mt-5">
        <div className="relative flex h-44 items-end gap-1 sm:h-48 sm:gap-2">
          {daily.map((day, idx) => {
            const { weekday, isWeekend, shortDate } = getDayInfo(day.dateStr);
            const val = valueOf(day, activeMetric);
            const heightPercent = val === 0 ? 4 : Math.max(8, Math.round((val / maxVal) * 100));
            const isSelected = activeIdx === idx;

            return (
              <button
                key={day.dateStr}
                type="button"
                aria-label={`${weekday} ${shortDate}: ${val} ${meta.unit}`}
                aria-pressed={selectedIdx === idx}
                className="group relative flex h-full min-w-0 flex-1 cursor-pointer flex-col justify-end focus:outline-none"
                onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {isWeekend && (
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 top-0 rounded-lg bg-amber-500/[0.04] dark:bg-amber-400/[0.04]"
                    title="Weekend / Shabbat"
                  />
                )}

                <div className="relative flex h-full w-full items-end justify-center pb-2">
                  <div
                    className={`w-full max-w-[26px] rounded-t transition-all duration-200 ${
                      isSelected ? meta.selectedBar : meta.bar
                    }`}
                    style={{ height: `${heightPercent}%` }}
                  />
                </div>

                <div
                  className={`w-full border-t pt-1.5 text-center text-[10px] leading-tight transition-colors ${
                    isSelected
                      ? meta.axisSelected
                      : 'border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  <p className="font-semibold">
                    <span className="sm:hidden">{weekday.slice(0, 2)}</span>
                    <span className="hidden sm:inline">{weekday}</span>
                  </p>
                  <p className="text-[9px] opacity-75">{shortDate.split('-')[1]}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="font-medium text-slate-600 dark:text-slate-300">Showing: {meta.label}</span>
          <span className="flex items-center gap-1.5 text-[11px]">
            <span className="h-2.5 w-2.5 rounded-sm border border-amber-300/50 bg-amber-500/10" />
            Friday–Saturday Shabbat window
          </span>
        </div>
      </div>
    </section>
  );
};
