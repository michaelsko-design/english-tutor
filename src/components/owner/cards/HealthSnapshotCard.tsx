import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { GateId, GateStatus } from '../../../data/successGates';
import type { OwnerStats } from '../../../services/ownerStatsService';
import { CARD_CLASS, percent } from '../ownerShared';
import { gatePercent } from '../SuccessGatesCard';
import type { OverviewTargetTab } from './AttentionStrip';

const GATE_DOT: Record<GateStatus, string> = {
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-rose-500',
  'no-data': 'bg-slate-400',
};

const SHORT_GATE_LABEL: Record<GateId, string> = {
  activation: 'Activation',
  wall: 'Wall in 14d',
  ask: 'Ask sent',
  askToPaid: 'Ask → Paid',
  activatedToPaid: 'Act. → Paid',
  monthlyCancel: 'Monthly cancel',
};

interface HealthSnapshotCardProps {
  stats: OwnerStats;
  onNavigateTab: (tab: OverviewTargetTab) => void;
}

export const HealthSnapshotCard: React.FC<HealthSnapshotCardProps> = ({ stats, onNavigateTab }) => {
  const { totals, reminders, parents, usage, conversion } = stats;
  const gates = conversion?.gates ?? [];

  const onboardedShare = totals.registered > 0 ? totals.onboarded / totals.registered : null;
  const abandonShare =
    usage && usage.struggle.missionStarts > 0
      ? usage.struggle.missionAbandons / usage.struggle.missionStarts
      : null;
  const ttsErrors = usage?.struggle.ttsErrors ?? 0;
  const totalParents = parents.total ?? parents.withChildren;

  return (
    <section className={`${CARD_CLASS} flex h-full flex-col justify-between gap-5`} aria-label="Health snapshot">
      {gates.length > 0 && (
        <div>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Success Gates</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('funnel')}
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              <span>Full funnel</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <ul className="mt-2.5 space-y-1.5">
            {gates.map((gate) => (
              <li
                key={gate.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800/50"
              >
                <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                  <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${GATE_DOT[gate.status]}`} />
                  {SHORT_GATE_LABEL[gate.id]}
                </span>
                <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                  {gate.value === null ? `${gate.numerator}/${gate.sample}` : gatePercent(gate.value)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Daily Health</h2>
          <button
            type="button"
            onClick={() => onNavigateTab('learners')}
            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            <span>Families</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
        <dl className="mt-2.5 divide-y divide-slate-100 text-xs dark:divide-slate-800">
          <div className="flex items-center justify-between py-2">
            <dt className="text-slate-500 dark:text-slate-400">Onboarding done</dt>
            <dd className="font-bold tabular-nums text-slate-900 dark:text-white">
              {percent(onboardedShare)}{' '}
              <span className="font-normal text-slate-400">
                ({totals.onboarded}/{totals.registered})
              </span>
            </dd>
          </div>

          <div className="flex items-center justify-between py-2">
            <dt className="text-slate-500 dark:text-slate-400">Reminder rescue</dt>
            <dd className="font-bold tabular-nums text-slate-900 dark:text-white">
              {percent(reminders.conversionRate)}{' '}
              <span className="font-normal text-slate-400">({reminders.subscribers} sub)</span>
            </dd>
          </div>

          <div className="flex items-center justify-between py-2">
            <dt className="text-slate-500 dark:text-slate-400">Mission abandon</dt>
            <dd className="font-bold tabular-nums text-slate-900 dark:text-white">
              {percent(abandonShare)}
              {ttsErrors > 0 && (
                <span className="ml-1.5 font-semibold text-amber-600 dark:text-amber-400">· {ttsErrors} TTS err</span>
              )}
            </dd>
          </div>

          <div className="flex items-center justify-between py-2">
            <dt className="text-slate-500 dark:text-slate-400">Parents</dt>
            <dd className="font-bold tabular-nums text-slate-900 dark:text-white">
              {totalParents.toLocaleString()}{' '}
              <span className="font-normal text-emerald-600 dark:text-emerald-400">
                (+{parents.createdLast7d ?? 0} 7d)
              </span>{' '}
              <span className="font-normal text-slate-400">· {parents.links} links</span>
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
};
