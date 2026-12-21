import React from 'react';
import { LearnerProfile } from '../../types/learner';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { getCommonArt, pickCutoutSrc } from '../../themes/themeArt';
import { getTomorrowChestLineHe, isTomorrowChestWaiting, TOMORROW_CHEST_SPOKEN_HE } from '../../data/welcomeBack';
import { HebrewAudioContext } from '../../data/hebrewAudio';
import { HebrewSpeakButton } from '../drills/HebrewSpeakButton';
import { ArtImage } from '../art/ArtImage';
import { useHomeCardTurn } from './HomeCardSlot';

interface TomorrowChestArtProps {
  theme: ThemeDefinition;
  sizePx: number;
  /** Which picture: the closed chest on day 0, the open one when the gift is paid */
  isOpen?: boolean;
}

/** The welcome chest's picture, small, with a 🎁 when the art is missing */
export const TomorrowChestArt: React.FC<TomorrowChestArtProps> = ({ theme, sizePx, isOpen = false }) => {
  const devicePixelRatio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const src = pickCutoutSrc(getCommonArt(theme, isOpen ? 'chest-open' : 'chest-closed'), sizePx, devicePixelRatio);
  return (
    <div className="shrink-0" style={{ width: sizePx, height: sizePx }} aria-hidden="true">
      <ArtImage
        src={src}
        className="w-full h-full"
        fallback={<span className="absolute inset-0 flex items-center justify-center text-2xl">🎁</span>}
      />
    </div>
  );
};

interface TomorrowChestNoteProps {
  theme: ThemeDefinition;
  currencyNameHe: string;
}

const NOTE_CHEST_PX = 44;

/**
 * The victory screen's day-0 "done for today": the closed chest and its line, with a 🔊 for grades 1–2
 * (`HebrewAudioContext` from App reaches the victory portal).
 */
export const TomorrowChestNote: React.FC<TomorrowChestNoteProps> = ({ theme, currencyNameHe }) => (
  <div className="flex items-center justify-center gap-2">
    <TomorrowChestArt theme={theme} sizePx={NOTE_CHEST_PX} />
    <p className="text-xs font-extrabold text-balance">{getTomorrowChestLineHe(currencyNameHe)}</p>
    <HebrewSpeakButton text={TOMORROW_CHEST_SPOKEN_HE} label="הקשבה" />
  </div>
);

interface TomorrowChestCardProps {
  profile: LearnerProfile;
  theme: ThemeDefinition;
  /** The local calendar day, so a tab left open past midnight still gets the right answer */
  todayStr: string;
  /** Today's mission goal is met (`DAILY_STOP_MISSIONS`) */
  isDailyGoalDone: boolean;
  /** Grades 1–2 (`playsHebrewAloud`): a 🔊 reads the line */
  readsHebrewAloud?: boolean;
}

const CHEST_PX = 56;

/**
 * Home, on a new learner's first day once the daily goal is met: the closed chest that opens tomorrow
 * (the welcome-back gift, `WelcomeBackCard`). Something to come back for, never a lock: Play stays open
 * and the card has no button (only the 🔊 for grades 1–2).
 */
export const TomorrowChestCard: React.FC<TomorrowChestCardProps> = ({
  profile,
  theme,
  todayStr,
  isDailyGoalDone,
  readsHebrewAloud = false,
}) => {
  const isMyTurn = useHomeCardTurn('tomorrow-chest', isDailyGoalDone && isTomorrowChestWaiting(profile, todayStr));
  if (!isMyTurn) return null;

  return (
    <section
      aria-label="התיבה של מחר"
      className={`rounded-2xl px-3.5 py-3 flex items-center gap-3 ring-2 ring-amber-300/70 ${theme.cardBgClass}`}
    >
      <TomorrowChestArt theme={theme} sizePx={CHEST_PX} />
      <div className="flex-1 min-w-0 space-y-0.5">
        <h2 className="font-extrabold text-sm">התיבה של מחר 🎁</h2>
        <p className={`text-xs font-bold text-balance ${theme.mutedTextClass}`}>{getTomorrowChestLineHe(theme.currencyNameHe)}</p>
      </div>
      <HebrewAudioContext.Provider value={readsHebrewAloud}>
        <HebrewSpeakButton text={TOMORROW_CHEST_SPOKEN_HE} label="הקשבה" />
      </HebrewAudioContext.Provider>
    </section>
  );
};
