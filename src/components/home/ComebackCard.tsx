import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { LearnerProfile } from '../../types/learner';
import { ThemeDefinition } from '../../themes/themeRegistry';
import {
  COMEBACK_SPOKEN_HE,
  dismissComeback,
  getComebackBestHe,
  isComebackDismissed,
  isComebackDue,
} from '../../data/comeback';
import { getBestStreak } from '../../data/streak';
import { HebrewAudioContext } from '../../data/hebrewAudio';
import { HebrewSpeakButton } from '../drills/HebrewSpeakButton';
import { Button } from '../ui/Button';
import { useHomeCardTurn } from './HomeCardSlot';
import { trackEvent } from '../../services/analytics';

interface ComebackCardProps {
  profile: LearnerProfile;
  /** Whose device storage remembers the card was closed ('guest' when signed out) */
  accountKey: string;
  theme: ThemeDefinition;
  /** The local calendar day, so a tab left open past midnight still gets the right answer */
  todayStr: string;
  /** Grades 1–2 hear the card in Hebrew (Feature 47) */
  readsHebrewAloud?: boolean;
  /** True when the 1-minute review waits: the button starts it, otherwise today's mission */
  hasQuickReview: boolean;
  onStart: () => void;
}

/**
 * Home: a learner back after a few days whose streak ended sees their best streak and an easy first step
 * (habit audit 2026-11-28, task 3). Closing it hides it for this absence; the first practice ends it.
 */
export const ComebackCard: React.FC<ComebackCardProps> = ({
  profile,
  accountKey,
  theme,
  todayStr,
  readsHebrewAloud = false,
  hasQuickReview,
  onStart,
}) => {
  const lastDateStr = profile.stats.streakLastDateStr;
  const [closedFor, setClosedFor] = useState<string | undefined>(() =>
    isComebackDismissed(accountKey, lastDateStr) ? lastDateStr : undefined
  );
  const isMyTurn = useHomeCardTurn('comeback', isComebackDue(profile, todayStr) && closedFor !== lastDateStr);
  if (!isMyTurn) return null;

  const start = () => {
    trackEvent('comeback_started');
    onStart();
  };

  const close = () => {
    dismissComeback(accountKey, lastDateStr);
    setClosedFor(lastDateStr);
  };

  return (
    <section
      aria-label="מתחילים רצף חדש"
      className={`relative rounded-2xl px-3.5 py-3 flex items-center gap-3 ring-2 ring-orange-300/70 ${theme.cardBgClass}`}
    >
      <Sparkles className="w-7 h-7 shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-0 space-y-0.5">
        <h2 className="font-extrabold text-sm">טוב לראות אתכם שוב! 👋</h2>
        <p className={`text-xs font-bold ${theme.mutedTextClass}`}>
          {getComebackBestHe(getBestStreak(profile))} נתחיל רצף חדש?
        </p>
      </div>
      <HebrewAudioContext.Provider value={readsHebrewAloud}>
        <HebrewSpeakButton text={COMEBACK_SPOKEN_HE} label="הקשבה" />
      </HebrewAudioContext.Provider>
      <Button theme={theme} size="sm" className="shrink-0" onClick={start}>
        {hasQuickReview ? 'חזרה של דקה' : 'למשימה'}
      </Button>
      <button
        type="button"
        onClick={close}
        aria-label="סגירה"
        className="min-w-11 min-h-11 -my-2 -ml-2 inline-flex items-center justify-center rounded-xl shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </section>
  );
};
