import React, { useEffect, useRef, useState } from 'react';
import { Target } from 'lucide-react';
import { LearnerProfile } from '../../types/learner';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { HebrewAudioContext } from '../../data/hebrewAudio';
import {
  isPlacementOfferDue,
  PLACEMENT_OFFER_COPY,
  PLACEMENT_OFFER_SPOKEN_HE,
  readPlacementOffer,
  recordPlacementOffer,
} from '../../data/placementOffer';
import { HebrewSpeakButton } from '../drills/HebrewSpeakButton';
import { Button } from '../ui/Button';
import { useHomeCardTurn } from './HomeCardSlot';

interface PlacementCardProps {
  profile: LearnerProfile;
  /** The learner the offers are counted for on this device */
  accountKey: string;
  theme: ThemeDefinition;
  /** Nothing covers the home screen: a card behind a mission was not seen, so it is not counted */
  isHomeInFront: boolean;
  /** Grades 1–2 hear the card in Hebrew (Feature 47) */
  readsHebrewAloud?: boolean;
  onStart: () => void;
}

/**
 * Home: the offer of the placement test, at most a few times and some missions apart
 * (data/placementOffer.ts). Whether it is due is decided once per visit: the dashboard remounts the card
 * with a new `key` each visit.
 */
export const PlacementCard: React.FC<PlacementCardProps> = ({
  profile,
  accountKey,
  theme,
  isHomeInFront,
  readsHebrewAloud = false,
  onStart,
}) => {
  const [isDue, setIsDue] = useState(() => isPlacementOfferDue(profile, readPlacementOffer(accountKey)));
  const isMyTurn = useHomeCardTurn('placement', isDue && !profile.placementResult);
  const isSeen = isMyTurn && isHomeInFront;
  const isCountedRef = useRef(false);
  const { missionsCompleted } = profile.stats;

  useEffect(() => {
    if (!isSeen || isCountedRef.current) return;
    isCountedRef.current = true;
    recordPlacementOffer(accountKey, missionsCompleted);
  }, [isSeen, accountKey, missionsCompleted]);

  if (!isMyTurn) return null;

  const handleStart = () => {
    setIsDue(false);
    onStart();
  };

  return (
    <section
      aria-label="בדיקת רמה"
      className={`rounded-2xl px-3.5 py-3 space-y-2.5 ring-2 ring-amber-300/80 ${theme.cardBgClass}`}
    >
      <div className="flex items-center gap-3">
        <Target className="w-8 h-8 shrink-0" aria-hidden="true" />
        <div className="flex-1 min-w-0 space-y-0.5">
          <h2 className="font-extrabold text-base">{PLACEMENT_OFFER_COPY.titleHe}</h2>
          <p className={`text-xs font-bold ${theme.mutedTextClass}`}>{PLACEMENT_OFFER_COPY.bodyHe}</p>
        </div>
        <HebrewAudioContext.Provider value={readsHebrewAloud}>
          <HebrewSpeakButton text={PLACEMENT_OFFER_SPOKEN_HE} label="הקשבה" />
        </HebrewAudioContext.Provider>
      </div>
      <div className="flex gap-2">
        <Button theme={theme} className="flex-1" onClick={handleStart}>
          {PLACEMENT_OFFER_COPY.startHe}
        </Button>
        <Button theme={theme} variant="secondary" onClick={() => setIsDue(false)}>
          {PLACEMENT_OFFER_COPY.laterHe}
        </Button>
      </div>
    </section>
  );
};
