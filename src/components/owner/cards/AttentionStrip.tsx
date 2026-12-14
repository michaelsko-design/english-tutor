import React from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, Flag, MessageSquare, ShieldAlert } from 'lucide-react';
import type { OwnerStats } from '../../../services/ownerStatsService';

const LATE_AFTER_MS = 24 * 60 * 60 * 1000;

export type OverviewTargetTab = 'funnel' | 'engagement' | 'learners';

interface AttentionStripProps {
  stats: OwnerStats;
  onNavigateTab: (tab: OverviewTargetTab) => void;
  nowMs?: number;
}

export const AttentionStrip: React.FC<AttentionStripProps> = ({
  stats,
  onNavigateTab,
  nowMs = Date.now(),
}) => {
  const openTasks = stats.gatewayTasks?.length ?? 0;
  const lateTasks = stats.gatewayTasks?.filter((t) => nowMs - t.createdAt > LATE_AFTER_MS).length ?? 0;
  const pastDue = stats.proBreakdown?.pastDue ?? 0;
  const recentErrors = stats.usage?.recentErrorCount ?? 0;
  const recentFeedback = stats.usage?.recentFeedbackCount ?? 0;
  const gates = stats.conversion?.gates ?? [];
  const redGates = gates.filter((g) => g.status === 'red').length;
  const amberGates = gates.filter((g) => g.status === 'amber').length;
  const offTargetGates = redGates + amberGates;

  const hasAlerts = openTasks > 0 || pastDue > 0 || recentErrors > 0 || recentFeedback > 0 || offTargetGates > 0;

  if (!hasAlerts) {
    return (
      <section
        aria-label="Daily attention status"
        className="flex items-center gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span>All clear — no open Grow tasks, recent errors, or off-target gates.</span>
      </section>
    );
  }

  return (
    <section
      aria-label="Needs attention today"
      className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
    >
      <span className="mr-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Attention
      </span>

      {openTasks > 0 && (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${
            lateTasks > 0
              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
              : 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300'
          }`}
        >
          <CreditCard className="h-3.5 w-3.5 shrink-0" />
          <span>
            {openTasks} Grow {openTasks === 1 ? 'task' : 'tasks'}
            {lateTasks > 0 ? ` (${lateTasks} overdue)` : ''}
          </span>
        </span>
      )}

      {pastDue > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{pastDue} past-due Pro</span>
        </span>
      )}

      {recentErrors > 0 && (
        <button
          type="button"
          onClick={() => onNavigateTab('engagement')}
          className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            {recentErrors} {recentErrors === 1 ? 'error' : 'errors'} (48h)
          </span>
        </button>
      )}

      {recentFeedback > 0 && (
        <button
          type="button"
          onClick={() => onNavigateTab('engagement')}
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
        >
          <MessageSquare className="h-3.5 w-3.5 shrink-0" />
          <span>
            {recentFeedback} {recentFeedback === 1 ? 'note' : 'notes'} (7d)
          </span>
        </button>
      )}

      {offTargetGates > 0 && (
        <button
          type="button"
          onClick={() => onNavigateTab('funnel')}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${
            redGates > 0
              ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70'
              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70'
          }`}
        >
          <Flag className="h-3.5 w-3.5 shrink-0" />
          <span>
            {offTargetGates} {offTargetGates === 1 ? 'gate' : 'gates'} off target
          </span>
        </button>
      )}
    </section>
  );
};
