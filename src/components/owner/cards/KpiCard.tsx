import React from 'react';
import { CARD_CLASS } from '../ownerShared';

interface KpiCardProps {
  title: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  badge?: { text: string; tone?: 'positive' | 'negative' | 'neutral' | 'accent' };
  breakdown?: React.ReactNode;
  subtitle?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  icon: Icon,
  accentColor,
  badge,
  breakdown,
  subtitle,
}) => {
  const toneClasses = {
    positive: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800',
    negative: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800',
    accent: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-400 dark:border-indigo-800',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  }[badge?.tone ?? 'neutral'];

  return (
    <div className={`${CARD_CLASS} p-3.5 sm:p-5`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 sm:text-xs">
          {title}
        </span>
        <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl sm:h-8 sm:w-8 ${accentColor}`}>
          <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1.5">
        <span className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums sm:text-3xl">
          {value}
        </span>
        {badge && (
          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold sm:text-xs ${toneClasses}`}>
            {badge.text}
          </span>
        )}
      </div>
      {breakdown && <div className="mt-2.5 sm:mt-3">{breakdown}</div>}
      {subtitle && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
    </div>
  );
};
