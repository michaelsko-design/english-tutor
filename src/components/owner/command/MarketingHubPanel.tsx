import React, { useState } from 'react';
import { CalendarClock, Check, ChevronDown, ChevronUp, Copy, Megaphone, ShieldAlert } from 'lucide-react';
import {
  AD_CREATIVES,
  BRAND_HARD_RULES,
  MARKETING_LADDER,
  MARKETING_TEMPLATES,
  POSTING_SCHEDULE,
} from '../../../data/ownerCommandCenter';
import { CARD_CLASS } from '../ownerShared';

const SCHEDULE_BADGE = {
  peak: { label: '⭐ שיא שבועי', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  good: { label: 'טוב', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300' },
  avoid: { label: 'להימנע', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
} as const;

export const MarketingHubPanel: React.FC = () => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openTemplateId, setOpenTemplateId] = useState<string>(MARKETING_TEMPLATES[0].id);
  const [showCreatives, setShowCreatives] = useState(false);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div dir="rtl" lang="he" className="space-y-4">
      {/* 1. Ready-to-copy templates (highest daily utility on phone) */}
      <section className={CARD_CLASS}>
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <Megaphone className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">תבניות פרסום מוכנות להעתקה</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              לחיצה אחת להעתקה ושליחה ישר מהטלפון בווטסאפ או פייסבוק.
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-2.5">
          {MARKETING_TEMPLATES.map((tpl) => {
            const isOpen = openTemplateId === tpl.id;
            const isCopied = copiedId === tpl.id;
            return (
              <div
                key={tpl.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <div className="flex items-center justify-between gap-2 p-3">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenTemplateId(isOpen ? '' : tpl.id)}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 text-right"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{tpl.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {tpl.channel} · {tpl.bestTime}
                      </p>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopy(tpl.id, tpl.body)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors ${
                      isCopied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700'
                    }`}
                  >
                    {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{isCopied ? 'הועתק ✓' : 'העתק'}</span>
                  </button>
                </div>

                {isOpen && (
                  <div className="border-t border-slate-200/70 px-3 pb-3 pt-2.5 dark:border-slate-800">
                    <p className="mb-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      📎 <bdi dir="auto">{tpl.mediaHint}</bdi>
                    </p>
                    <pre className="whitespace-pre-wrap rounded-xl bg-white p-3 font-sans text-xs leading-relaxed text-slate-800 ring-1 ring-slate-200/70 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-800">
                      {tpl.body}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Posting schedule */}
      <section className={CARD_CLASS}>
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <CalendarClock className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">באילו ימים ושעות לפרסם</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              מבוסס על שעות ההרשמה בדאטה (<bdi dir="ltr">61%</bdi> בין <bdi dir="ltr">15:00–21:59</bdi>) ושגרת הכתבות בישראל.
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {POSTING_SCHEDULE.map((slot) => {
            const b = SCHEDULE_BADGE[slot.badge];
            return (
              <div
                key={slot.window}
                className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">{slot.window}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${b.cls}`}>{b.label}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">{slot.channels}</p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{slot.reason}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. 6-step marketing ladder */}
      <section className={CARD_CLASS}>
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">סולם השיווק (חינם קודם, ממומן רק אחרי שערים)</h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          מקור: <bdi dir="ltr">marketing/paid-ads-strategy.md</bdi> · לא עוברים שלב לפני שהשער נסגר.
        </p>

        <ol className="mt-3 space-y-2">
          {MARKETING_LADDER.map((s) => (
            <li
              key={s.step}
              className={`rounded-xl border p-3 ${
                s.status === 'current'
                  ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-950/30'
                  : s.status === 'done'
                    ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/10'
                    : 'border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  שלב {s.step}: {s.name}
                </span>
                <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                  {s.budget}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{s.goal}</p>
              <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-200">שער מעבר: {s.gate}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 4. Ad creatives inventory + Hard brand rules */}
      <section className={CARD_CLASS}>
        <button
          type="button"
          aria-expanded={showCreatives}
          onClick={() => setShowCreatives((v) => !v)}
          className="flex min-h-[44px] w-full items-center justify-between text-right"
        >
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">מלאי קריאייטיבים (7 מודעות) וכללי מותג</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              קבצים מוכנים תחת <bdi dir="ltr">marketing/ad/</bdi> + תגי <bdi dir="ltr">c=</bdi> למעקב ב-Funnel
            </p>
          </div>
          {showCreatives ? <ChevronUp className="h-5 w-5 text-slate-400" /> : <ChevronDown className="h-5 w-5 text-slate-400" />}
        </button>

        {showCreatives && (
          <div className="mt-3 space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {AD_CREATIVES.map((ad) => (
                <div key={ad.id} className="rounded-xl border border-slate-200/80 p-2.5 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      #{ad.id} · <bdi dir="ltr">{ad.name}</bdi>
                    </span>
                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      c={ad.tag}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{ad.audience}</p>
                  <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400" dir="ltr">
                    {ad.format} · {ad.path}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-300">
                <ShieldAlert className="h-4 w-4" />
                <span>כללים קשיחים לכל פרסום</span>
              </div>
              <ul className="mt-2 list-disc space-y-1 pr-4 text-xs text-amber-900/90 dark:text-amber-200">
                {BRAND_HARD_RULES.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
