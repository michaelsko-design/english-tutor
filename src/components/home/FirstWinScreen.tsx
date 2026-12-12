import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { LearnerProfile } from '../../types/learner';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { auth } from '../../services/firebase';
import { trackEvent } from '../../services/analytics';
import { applyShowOffReward, buildFirstWinSummaryHe, SHOW_OFF_DIAMONDS } from '../../data/showOff';
import { WELCOME_BACK_DIAMONDS } from '../../data/welcomeBack';
import { Companion } from '../companion/Companion';
import { ParentShareBlock, prepareParentLink, type ParentLinkResult } from '../parent/ParentShareBlock';
import { Button } from '../ui/Button';

/** Where the learner goes after the first win: home, or straight into the next mission */
export type FirstWinExit = 'home' | 'nextMission';

interface FirstWinScreenProps {
  profile: LearnerProfile;
  theme: ThemeDefinition;
  /** The streak after the first win (1 for a new learner) */
  streakDays: number;
  onUpdateProfile: (updated: LearnerProfile) => void;
  onContinue: (exit: FirstWinExit) => void;
}

const COMPANION_PX = 112;
const SHOW_OFF_COMPANION_PX = 128;

const MAX_STARS = 3;

/** The stars of the first win: the best mission so far */
function getFirstWinStars(profile: LearnerProfile): number {
  const best = Math.max(0, ...Object.values(profile.missionProgress ?? {}));
  return Math.min(MAX_STARS, Math.floor(best));
}

function getAvatar(profile: LearnerProfile, theme: ThemeDefinition): string {
  return profile.equippedAvatarEmoji || theme.companion.avatarEmoji;
}

/**
 * The first win (the learner's first mission done, the onboarding one or, if that was left, the first
 * one finished later), while the learner is happiest. Two screens:
 * 1. the celebration with the first streak day and "go on". The daily-reminder ask is no longer here:
 *    it comes at sign-up and every login (hooks/useLoginReminderAsk.ts, 2026-12-12);
 * 2. "show your parents": a message with the parent link (asked for while the celebration shows, so it
 *    is ready), one-time diamonds for sending it, and the way on: the next mission, or home.
 * An old guest account (no real uid) gets only the celebration.
 */
export const FirstWinScreen: React.FC<FirstWinScreenProps> = ({ profile, theme, streakDays, onUpdateProfile, onContinue }) => {
  const user = auth?.currentUser ?? null;
  const uid = user && !user.isAnonymous ? user.uid : null;
  const [isShowingOff, setIsShowingOff] = useState(false);
  const [preparedLink, setPreparedLink] = useState<Promise<ParentLinkResult> | undefined>(undefined);
  const earnedStars = getFirstWinStars(profile);

  // Counted once per screen, also under React's double-run of effects in development
  const hasCountedRef = useRef(false);
  // The parent link (a pairing code) is asked for once, while the child celebrates
  const hasPreparedLinkRef = useRef(false);
  useEffect(() => {
    if (!hasCountedRef.current) {
      hasCountedRef.current = true;
      trackEvent('first_win_shown');
    }
    if (uid && !hasPreparedLinkRef.current) {
      hasPreparedLinkRef.current = true;
      setPreparedLink(prepareParentLink(uid, profile.name, getAvatar(profile, theme), window.location.origin));
    }
    // Once, when the first win shows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isShowingOff && uid) {
    return (
      <ShowOffStep
        uid={uid}
        profile={profile}
        theme={theme}
        streakDays={streakDays}
        preparedLink={preparedLink}
        onUpdateProfile={onUpdateProfile}
        onContinue={onContinue}
      />
    );
  }

  return (
    <div className={`min-h-screen w-full ${theme.pageBgClass} flex items-center justify-center p-3 sm:p-6`}>
      <div className={`w-full max-w-md rounded-3xl p-5 sm:p-6 text-center space-y-3 ${theme.cardBgClass}`}>
        <div className="flex justify-center">
          <Companion theme={theme} pose="cheer" size={COMPANION_PX} />
        </div>
        {earnedStars > 0 && (
          <div className="text-3xl" role="img" aria-label={earnedStars === 1 ? 'כוכב אחד' : `${earnedStars} כוכבים`}>
            {'⭐'.repeat(earnedStars)}
          </div>
        )}
        <h1 className="text-xl sm:text-2xl font-extrabold">
          {profile.name.trim() ? `כל הכבוד, ${profile.name.trim()}!` : 'כל הכבוד!'}
        </h1>
        <p className="text-sm sm:text-base font-bold">יום {streakDays} ברצף 🔥</p>
        {!profile.hasClaimedWelcomeBack && (
          <p className="text-sm font-extrabold">
            מחר מחכה לכם מתנה: {WELCOME_BACK_DIAMONDS} {theme.currencyNameHe} 🎁
          </p>
        )}
        <Button theme={theme} size="lg" className="w-full" onClick={() => (uid ? setIsShowingOff(true) : onContinue('home'))}>
          ממשיכים
        </Button>
      </div>
    </div>
  );
};

interface ShowOffStepProps extends FirstWinScreenProps {
  uid: string;
  preparedLink?: Promise<ParentLinkResult>;
}

/** Step 2: send the first win to a parent, with the parent link; the gift is paid on the first tap. */
const ShowOffStep: React.FC<ShowOffStepProps> = ({ uid, profile, theme, streakDays, preparedLink, onUpdateProfile, onContinue }) => {
  const [hasShared, setHasShared] = useState(false);
  const isRewardPending = !profile.hasEarnedShowOffReward;
  const summaryHe = buildFirstWinSummaryHe({
    name: profile.name,
    gender: profile.gender,
    streakDays,
    stars: getFirstWinStars(profile),
  });

  const handleShared = () => {
    trackEvent('show_off_shared');
    setHasShared(true);
    if (isRewardPending) onUpdateProfile(applyShowOffReward(profile));
  };

  const handleContinue = (exit: FirstWinExit) => {
    if (!hasShared) trackEvent('show_off_skipped');
    onContinue(exit);
  };

  return (
    <div className={`min-h-screen w-full ${theme.pageBgClass} flex items-center justify-center p-3 sm:p-6`}>
      <section aria-label="לשתף את ההורים" className={`w-full max-w-md rounded-3xl p-6 text-center space-y-4 ${theme.cardBgClass}`}>
        <div className="flex justify-center">
          <Companion theme={theme} pose="cheer" size={SHOW_OFF_COMPANION_PX} />
        </div>
        <h1 className="text-xl sm:text-2xl font-extrabold flex items-center justify-center gap-2">
          <Send className="w-5 h-5" aria-hidden="true" />
          שלחו להורים מה עשיתם היום!
        </h1>
        <p className={`text-sm font-bold ${theme.mutedTextClass}`}>
          הודעה קצרה בוואטסאפ, עם קישור לאזור ההורים.
          {isRewardPending && ` מתנה על השליחה: ${SHOW_OFF_DIAMONDS} יהלומים 💎`}
        </p>
        <ParentShareBlock
          uid={uid}
          childName={profile.name}
          childAvatar={getAvatar(profile, theme)}
          summaryHe={summaryHe}
          theme={theme}
          onShared={handleShared}
          preparedLink={preparedLink}
        />
        {hasShared && (
          <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-300" aria-live="polite">
            נשלח! תודה ששיתפתם 💜
          </p>
        )}
        <div className="space-y-1">
          <Button
            theme={theme}
            size="lg"
            variant={hasShared ? 'primary' : 'secondary'}
            className="w-full"
            onClick={() => handleContinue('nextMission')}
          >
            למשימה הבאה ▶
          </Button>
          <button
            type="button"
            onClick={() => handleContinue('home')}
            className="mx-auto block min-h-11 px-4 text-sm font-bold underline underline-offset-4 decoration-current/40 hover:decoration-current"
          >
            למסך הבית
          </button>
        </div>
      </section>
    </div>
  );
};
