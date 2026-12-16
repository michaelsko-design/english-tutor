import React, { useState } from 'react';
import { Check, Copy, Users } from 'lucide-react';
import {
  COMPETITORS,
  MARKET_OVERVIEW_STATS,
  MARKET_PERSONAS,
  MARKET_SECTORS,
  SEASONALITY_HIGHLIGHTS,
  type MarketPersona,
} from '../../../data/ownerCommandCenter';
import { CARD_CLASS } from '../ownerShared';

export const MarketResearchPanel: React.FC = () => {
  const [personaId, setPersonaId] = useState<MarketPersona['id']>('g3_6');
  const [copiedHook, setCopiedHook] = useState(false);

  const persona = MARKET_PERSONAS.find((p) => p.id === personaId) ?? MARKET_PERSONAS[0];

  const copyHook = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedHook(true);
      window.setTimeout(() => setCopiedHook(false), 2000);
    } catch {
      setCopiedHook(false);
    }
  };

  return (
    <div dir="rtl" lang="he" className="space-y-4">
      {/* 1. Headline Market Numbers (2x2 on mobile) */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {MARKET_OVERVIEW_STATS.map((stat) => (
          <div key={stat.label} className={CARD_CLASS}>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{stat.label}</p>
            <p className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white sm:text-xl">
              <bdi dir="ltr">{stat.value}</bdi>
            </p>
            <p className="mt-1 text-xs leading-snug text-slate-600 dark:text-slate-300">{stat.note}</p>
          </div>
        ))}
      </section>

      {/* 2. Personas & Beachhead Focus */}
      <section className={CARD_CLASS}>
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">קהלי יעד ופרסונות (Beachhead)</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              מקור: <bdi dir="ltr">target-audience-israel-report.html</bdi> · ההזדמנות החזקה ביותר: כיתות ג׳–ט׳.
            </p>
          </div>
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {MARKET_PERSONAS.map((p) => {
            const active = p.id === personaId;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPersonaId(p.id)}
                className={`min-h-[40px] shrink-0 rounded-full px-3.5 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {p.label} {p.badge ? '⭐' : ''}
              </button>
            );
          })}
        </div>

        <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              כיתות {persona.label} {persona.badge && <span className="text-indigo-600 dark:text-indigo-400">· {persona.badge}</span>}
            </h3>
            <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300" dir="ltr">
              {persona.campaignTag}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-white">מקבל ההחלטה:</strong> {persona.decider}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-white">כאב ההורה:</strong> {persona.pain}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-white">התנגדות ומענה:</strong> {persona.objection}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-white">הצעת ערך:</strong> {persona.valueProp}
          </p>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-white p-2.5 ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">“{persona.hook}”</p>
            <button
              type="button"
              onClick={() => void copyHook(persona.hook)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-bold text-white hover:bg-indigo-700"
            >
              {copiedHook ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedHook ? 'הועתק' : 'העתק'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 3. Sectors & Seasonality */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className={CARD_CLASS}>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">פילוח מגזרי בישראל (2.05M תלמידים)</h2>
          <div className="mt-3 space-y-2.5">
            {MARKET_SECTORS.map((sec) => (
              <div key={sec.name} className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">{sec.name}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {sec.samRate}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  {sec.studentsTotal} · {sec.kidsPerFamily}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{sec.fitNote}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={CARD_CLASS}>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">עונתיות רכישה + מפת מתחרים</h2>
          <div className="mt-3 space-y-2">
            {SEASONALITY_HIGHLIGHTS.map((s) => (
              <div key={s.period} className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950/40">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white">{s.period}</p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{s.trigger}</p>
              </div>
            ))}
          </div>

          <h3 className="mt-4 text-sm font-extrabold text-slate-900 dark:text-white">השוואה למתחרים</h3>
          <div className="mt-2 space-y-2">
            {COMPETITORS.map((c) => (
              <div key={c.name} className="rounded-xl border border-slate-200/80 p-2.5 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">{c.name}</span>
                  <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">{c.price}</span>
                </div>
                <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">✓ {c.strength}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">✗ {c.weakness}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
