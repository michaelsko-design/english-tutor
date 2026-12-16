import React, { useState } from 'react';
import { AlertTriangle, BarChart3, Target } from 'lucide-react';
import { LAUNCH_REVIEWS, type ReviewMetric } from '../../../data/ownerCommandCenter';
import { CARD_CLASS } from '../ownerShared';

const STATUS_BADGE: Record<ReviewMetric['status'], { label: string; cls: string }> = {
  pass: { label: 'עובר', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  warn: { label: 'במעקב', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  fail: { label: 'מתחת לשער', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
};

export const LaunchReviewsPanel: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>(LAUNCH_REVIEWS[0].id);
  const review = LAUNCH_REVIEWS.find((r) => r.id === selectedId) ?? LAUNCH_REVIEWS[0];

  return (
    <div dir="rtl" lang="he" className="space-y-4">
      {/* Review selector (grows as future reviews are added) */}
      <section className={CARD_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{review.title}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{review.cohortNote}</p>
            </div>
          </div>

          {LAUNCH_REVIEWS.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto">
              {LAUNCH_REVIEWS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`min-h-[36px] rounded-full px-3 text-xs font-bold ${
                    r.id === review.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <bdi dir="ltr">{r.date}</bdi>
                </button>
              ))}
            </div>
          )}
        </div>

        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:bg-slate-950/40 dark:text-slate-200">
          {review.summary}
        </p>

        {/* Metrics vs gates */}
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {review.metrics.map((m) => {
            const b = STATUS_BADGE[m.status];
            return (
              <div key={m.label} className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{m.label}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${b.cls}`}>{b.label}</span>
                </div>
                <p className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">{m.actual}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{m.gate}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Beachhead cross-reference */}
      <section className={CARD_CLASS}>
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <Target className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">הצלבה מול מחקר השוק (פער שכבות הגיל)</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">{review.beachheadFinding}</p>
          </div>
        </div>
      </section>

      {/* Product leaks */}
      <section className={CARD_CLASS}>
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">דליפות מוצר שזוהו בנתונים</h3>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {review.productLeaks.map((leak) => (
            <div key={leak.title} className="rounded-xl border border-rose-200/70 bg-rose-50/40 p-3 dark:border-rose-900/50 dark:bg-rose-950/20">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">{leak.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">{leak.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
