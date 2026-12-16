import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Flame, Wrench, Lock, RotateCcw } from 'lucide-react';
import {
  COMMAND_CENTER_UPDATED_AT,
  OWNER_ACTION_ITEMS,
  type ActionBucket,
  type ActionCategory,
  type OwnerActionItem,
} from '../../../data/ownerCommandCenter';
import { CARD_CLASS } from '../ownerShared';

const STORAGE_KEY = 'english_tutor_owner_done_actions_v1';

type FilterId = 'all' | ActionCategory;

const FILTERS: ReadonlyArray<{ id: FilterId; label: string }> = [
  { id: 'all', label: 'הכל' },
  { id: 'marketing', label: 'שיווק' },
  { id: 'product', label: 'מוצר ופיתוח' },
  { id: 'ops', label: 'תפעול' },
  { id: 'gated', label: 'ממתין לשערים' },
];

const BUCKETS: ReadonlyArray<{
  id: ActionBucket;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  accentClass: string;
}> = [
  {
    id: 'now',
    title: 'דחוף השבוע (ללא קוד)',
    subtitle: 'פעולות שיווק ופולו-אפ מיידיות שלך',
    icon: <Flame className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
    accentClass: 'border-rose-200/80 dark:border-rose-900/60',
  },
  {
    id: 'product',
    title: 'פיתוח ומוצר (הבא בתור בקוד)',
    subtitle: 'תיקוני חיכוך שזוהו בנתוני ההשקה',
    icon: <Wrench className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
    accentClass: 'border-indigo-200/80 dark:border-indigo-900/60',
  },
  {
    id: 'gated',
    title: 'ממתין לשערים (לא לבצע עדיין)',
    subtitle: 'נפתח רק אחרי שעוברים את ספי ההפעלה והחזרה',
    icon: <Lock className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
    accentClass: 'border-amber-200/80 dark:border-amber-900/60',
  },
];

const CATEGORY_LABELS: Record<ActionCategory, string> = {
  marketing: 'שיווק',
  product: 'מוצר',
  ops: 'תפעול',
  gated: 'שער',
};

const PRIORITY_STYLE: Record<OwnerActionItem['priority'], string> = {
  high: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  medium: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  low: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

function readDoneIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeDoneIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // ignore storage errors
  }
}

export const ActionCenterPanel: React.FC<{ onDoneCountChange?: () => void }> = ({ onDoneCountChange }) => {
  const [filter, setFilter] = useState<FilterId>('all');
  const [doneIds, setDoneIds] = useState<Set<string>>(readDoneIds);
  const [showCompleted, setShowCompleted] = useState(true);

  const toggleDone = (id: string) => {
    setDoneIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      writeDoneIds(next);
      return next;
    });
    onDoneCountChange?.();
  };

  const resetDone = () => {
    const empty = new Set<string>();
    setDoneIds(empty);
    writeDoneIds(empty);
    onDoneCountChange?.();
  };

  const actionableItems = useMemo(
    () => OWNER_ACTION_ITEMS.filter((item) => item.bucket !== 'gated'),
    [],
  );
  const completedActionable = actionableItems.filter((item) => doneIds.has(item.id)).length;

  const visibleItems = useMemo(
    () =>
      OWNER_ACTION_ITEMS.filter((item) => {
        if (filter !== 'all' && item.category !== filter) return false;
        if (!showCompleted && doneIds.has(item.id)) return false;
        return true;
      }),
    [filter, showCompleted, doneIds],
  );

  return (
    <div dir="rtl" lang="he" className="space-y-4">
      {/* Top summary & filters */}
      <section className={CARD_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">מרכז פעולות לביצוע</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              עודכן: <bdi dir="ltr">{COMMAND_CENTER_UPDATED_AT}</bdi> · הושלמו{' '}
              <bdi dir="ltr">
                {completedActionable}/{actionableItems.length}
              </bdi>{' '}
              משימות פעילות (נשמר מקומית במכשיר)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className="min-h-[36px] rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {showCompleted ? 'הסתר שבוצעו' : 'הצג שבוצעו'}
            </button>
            {doneIds.size > 0 && (
              <button
                type="button"
                onClick={resetDone}
                aria-label="איפוס סימוני ביצוע"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>איפוס</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.id)}
                className={`min-h-[40px] shrink-0 rounded-full px-3.5 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Buckets */}
      {BUCKETS.map((bucket) => {
        const items = visibleItems.filter((item) => item.bucket === bucket.id);
        if (items.length === 0) return null;
        return (
          <section key={bucket.id} className={`${CARD_CLASS} ${bucket.accentClass}`}>
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                {bucket.icon}
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {bucket.title} <span className="text-xs font-bold text-slate-400">({items.length})</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{bucket.subtitle}</p>
              </div>
            </div>

            <ul className="mt-3 space-y-2.5">
              {items.map((item) => {
                const isDone = doneIds.has(item.id);
                return (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      isDone
                        ? 'border-emerald-200 bg-emerald-50/50 opacity-75 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                        : 'border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/40'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isDone}
                        aria-label={`סמן כבוצע: ${item.title}`}
                        onClick={() => toggleDone(item.id)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-white hover:text-indigo-600 dark:hover:bg-slate-800"
                      >
                        {isDone ? (
                          <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="h-6 w-6" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1.5 py-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${PRIORITY_STYLE[item.priority]}`}>
                            {item.priority === 'high' ? 'דחוף' : item.priority === 'medium' ? 'בינוני' : 'שער'}
                          </span>
                          <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {CATEGORY_LABELS[item.category]}
                          </span>
                          {item.timing && (
                            <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                              · {item.timing}
                            </span>
                          )}
                        </div>

                        <p
                          className={`text-sm font-bold leading-snug ${
                            isDone ? 'line-through text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{item.detail}</p>
                        {item.gateNote && (
                          <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                            {item.gateNote}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
};
