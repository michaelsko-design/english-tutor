import React, { useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { LearnerProfile } from '../../types/learner';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { dismissHomeTip, getActiveHomeTip, isHomeTipDismissed } from '../../data/homeTips';
import { Button } from '../ui/Button';
import { useHomeCardTurn } from './HomeCardSlot';

interface HomeTipCardProps {
  profile: LearnerProfile;
  /** The signed-in learner a closed tip is remembered for on this device; no tips without one */
  uid: string | null;
  theme: ThemeDefinition;
}

/**
 * Home: one short first-use tip at a time (stars, the streak), each
 * shown when it becomes useful. It replaces the app tour at first launch; the tour is still on the ❓
 * button. A tip is closed for good on this device and never blocks anything. One tip per visit: the next one waits
 * for the next visit (the dashboard remounts the card with a new `key` each visit, data/homeCards.ts).
 */
export const HomeTipCard: React.FC<HomeTipCardProps> = ({ profile, uid, theme }) => {
  // A tip closed in this visit hides the card until the next visit (storage remembers which tips are closed)
  const [isClosedThisVisit, setIsClosedThisVisit] = useState(false);
  const tip = uid ? getActiveHomeTip(profile, (id) => isHomeTipDismissed(uid, id)) : null;
  const isMyTurn = useHomeCardTurn('home-tip', tip !== null && !isClosedThisVisit);
  if (!uid || !tip || !isMyTurn) return null;

  const close = () => {
    dismissHomeTip(uid, tip.id);
    setIsClosedThisVisit(true);
  };

  return (
    <section
      aria-label="טיפ"
      className={`relative rounded-2xl px-3.5 py-3 flex items-center gap-3 ring-2 ring-sky-300/60 ${theme.cardBgClass}`}
    >
      <Lightbulb className="w-7 h-7 shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-0 space-y-0.5">
        <h2 className="font-extrabold text-sm">{tip.titleHe}</h2>
        <p className={`text-xs font-bold ${theme.mutedTextClass}`}>{tip.bodyHe}</p>
      </div>
      <Button theme={theme} size="sm" variant="secondary" className="shrink-0" onClick={close}>
        הבנתי
      </Button>
    </section>
  );
};
