import React from 'react';
import { LearnerProfile } from '../../types/learner';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { trackEvent } from '../../services/analytics';
import { applyWelcomeBack, isWelcomeBackDue, WELCOME_BACK_DIAMONDS, WELCOME_BACK_SPOKEN_HE } from '../../data/welcomeBack';
import { HebrewAudioContext } from '../../data/hebrewAudio';
import { HebrewSpeakButton } from '../drills/HebrewSpeakButton';
import { Button } from '../ui/Button';
import { useHomeCardTurn } from './HomeCardSlot';
import { TomorrowChestArt } from './TomorrowChestCard';

interface WelcomeBackCardProps {
  profile: LearnerProfile;
  theme: ThemeDefinition;
  /** The local calendar day, so a tab left open past midnight still gets the right answer */
  todayStr: string;
  /** Grades 1–2 (`playsHebrewAloud`): a 🔊 reads the card */
  readsHebrewAloud?: boolean;
  onUpdateProfile: (updated: LearnerProfile) => void;
}

/**
 * Home: a one-time gift for a new learner who comes back after their first day (the second active
 * day, or later after a gap). It shows until claimed, never gates anything, and is not shown again. Its
 * picture is the open chest: the one `TomorrowChestCard` showed closed on day 0.
 */
export const WelcomeBackCard: React.FC<WelcomeBackCardProps> = ({
  profile,
  theme,
  todayStr,
  readsHebrewAloud = false,
  onUpdateProfile,
}) => {
  const isMyTurn = useHomeCardTurn('welcome-back', isWelcomeBackDue(profile, todayStr));
  if (!isMyTurn) return null;

  const handleClaim = () => {
    trackEvent('welcome_back_claimed');
    onUpdateProfile(applyWelcomeBack(profile));
  };

  return (
    <section
      aria-label="מתנת ברוכים השבים"
      className={`rounded-2xl px-3.5 py-3 flex items-center gap-3 ring-2 ring-amber-300/70 ${theme.cardBgClass}`}
    >
      <TomorrowChestArt theme={theme} sizePx={56} isOpen />
      <div className="flex-1 min-w-0 space-y-0.5">
        <h2 className="font-extrabold text-sm">ברוכים השבים! 🎁</h2>
        <p className={`text-xs font-bold ${theme.mutedTextClass}`}>
          מחכה לכם מתנה על שחזרתם ללמוד: {WELCOME_BACK_DIAMONDS} יהלומים 💎
        </p>
      </div>
      <HebrewAudioContext.Provider value={readsHebrewAloud}>
        <HebrewSpeakButton text={WELCOME_BACK_SPOKEN_HE} label="הקשבה" />
      </HebrewAudioContext.Provider>
      <Button theme={theme} size="sm" className="shrink-0" onClick={handleClaim}>
        לוקחים את המתנה
      </Button>
    </section>
  );
};
