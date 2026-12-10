import React, { useState } from 'react';
import { Megaphone } from 'lucide-react';
import {
  APP_SHARE_CARD_BODY_HE,
  APP_SHARE_CARD_MIN_STREAK,
  APP_SHARE_CARD_SPOKEN_HE,
  APP_SHARE_CARD_TITLE_HE,
  isAppShareCardDone,
  markAppShareCardDone,
} from '../../data/appShare';
import { HebrewAudioContext } from '../../data/hebrewAudio';
import { trackEvent } from '../../services/analytics';
import type { ThemeDefinition } from '../../themes/themeRegistry';
import type { LearnerGender } from '../../types/learner';
import { AppShareActions } from '../AppShareActions';
import { HebrewSpeakButton } from '../drills/HebrewSpeakButton';
import { Button } from '../ui/Button';
import { useHomeCardTurn } from './HomeCardSlot';

interface AppShareCardProps {
  /** The account's uid, or a fixed key for a guest; the card shows once per account on this device */
  accountKey: string;
  currentStreak: number;
  gender: LearnerGender;
  theme: ThemeDefinition;
  /** Grades 1–2 hear the card in Hebrew (Feature 47) */
  readsHebrewAloud: boolean;
}

type CardState = 'asking' | 'thanked' | 'closed';

/**
 * Home: a one-time, optional "share the app with friends", from a streak of a few days (data/appShare.ts).
 * No reward and no pressure: sharing or "not now" closes it for good on this device. The last of the
 * optional home asks (data/homeCards.ts), so it never pushes out a gift, a review or a parent ask.
 */
export const AppShareCard: React.FC<AppShareCardProps> = ({ accountKey, currentStreak, gender, theme, readsHebrewAloud }) => {
  const [state, setState] = useState<CardState>(() => (isAppShareCardDone(accountKey) ? 'closed' : 'asking'));
  const isMyTurn = useHomeCardTurn('app-share', currentStreak >= APP_SHARE_CARD_MIN_STREAK && state !== 'closed');
  if (!isMyTurn) return null;

  const handleShared = () => {
    markAppShareCardDone(accountKey);
    setState('thanked');
  };

  const handleNotNow = () => {
    markAppShareCardDone(accountKey);
    trackEvent('app_share_card_declined');
    setState('closed');
  };

  // After a share the buttons stay put (the share sheet or WhatsApp is still opening from them): a thank-you
  // line shows above them, and the card closes with its own button
  const isThanked = state === 'thanked';

  return (
    <section aria-label="שיתוף האפליקציה" className={`rounded-2xl px-3.5 py-3 space-y-2 ring-2 ring-sky-300/60 ${theme.cardBgClass}`}>
      <div className="flex items-start gap-2.5">
        <Megaphone className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex-1 min-w-0 space-y-0.5">
          <h2 className="font-extrabold text-sm">{APP_SHARE_CARD_TITLE_HE}</h2>
          <p className={`text-xs font-bold ${theme.mutedTextClass}`}>{APP_SHARE_CARD_BODY_HE}</p>
        </div>
        <HebrewAudioContext.Provider value={readsHebrewAloud}>
          <HebrewSpeakButton text={APP_SHARE_CARD_SPOKEN_HE} label="הקשבה" />
        </HebrewAudioContext.Provider>
      </div>
      {isThanked && <p className="text-sm font-extrabold">תודה ששיתפתם! 💙</p>}
      <AppShareActions gender={gender} place="card" theme={theme} onShared={handleShared} />
      {isThanked ? (
        <Button theme={theme} size="sm" variant="secondary" onClick={() => setState('closed')}>
          סגירה
        </Button>
      ) : (
        <Button theme={theme} size="sm" variant="secondary" onClick={handleNotNow}>
          לא עכשיו
        </Button>
      )}
    </section>
  );
};
