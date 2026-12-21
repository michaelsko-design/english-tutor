import React, { useEffect, useRef } from 'react';
import { ModalPortal } from '../ModalPortal';
import { useDialog } from '../../hooks/useDialog';
import { Trophy, Zap } from 'lucide-react';
import { MissionNode } from '../../data/curriculum';
import { ProficiencyTier } from '../../types/learner';
import { getNextTier, type MissionLadder } from '../../data/tierProgress';
import { TierLadder } from '../mission/TierLadder';
import { RoomRewardItem } from '../../data/roomRewards';
import { ThemeDefinition, TIER_CONFIG } from '../../themes/themeRegistry';
import { useAnimationClock } from '../../hooks/useAnimationClock';
import { celebrate } from '../../utils/celebrate';
import { getVictoryDurationMs, getVictoryFrame, VictoryFrame } from '../../utils/rewardFeedback';
import { playSfx } from '../../utils/sfx';
import { getElementCenter, launchDiamondFlight } from '../../services/diamondFlight';
import { HudIcon } from '../hud/HudIcon';
import { LevelBadge } from '../hud/LevelBadge';
import { Companion } from '../companion/Companion';
import { Button } from '../ui/Button';
import { VIBE_CHEER_HE } from '../../config/appInfo';
import { VibeAmount } from '../ui/VibeAmount';
import type { VictoryNextStep } from '../../data/victoryNextStep';
import { inflectHebrew } from '../../utils/hebrewGender';
import { isolateEnglishRuns } from '../../utils/bidi';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { trackEvent } from '../../services/analytics';
import { TomorrowChestNote } from '../home/TomorrowChestCard';

interface MissionVictoryProps {
  mission: MissionNode;
  tierLabelEn: string;
  tier?: ProficiencyTier;
  /** The mission's stars per tier including this run */
  ladder?: MissionLadder;
  starsEarned: 1 | 2 | 3;
  xpEarned: number;
  maxCombo: number;
  /** Every diamond this mission pays, the surprise included */
  diamondsEarned: number;
  /** The bonus-diamond surprise inside diamondsEarned, 0 for none */
  surpriseDiamonds?: number;
  wordsLearned: number;
  /** The learner's XP and level before this mission, for the XP bar */
  startXp: number;
  startLevel: number;
  /** Shown only for a 3-star result */
  roomReward: RoomRewardItem | null;
  isGirl: boolean;
  learnerName: string;
  currencyNameHe: string;
  theme: ThemeDefinition;
  /** What to offer after collecting: the next mission, a kind "done for today", or nothing */
  nextStep?: VictoryNextStep;
  onCollect: () => void;
  /** Collect the rewards and start the next mission */
  onPlayNext?: (mission: MissionNode) => void;
}

const STAR_SLOTS = [0, 1, 2];
export const VICTORY_COMPANION_SIZE = 120;
const LEVEL_BADGE_SIZE = 64;
/** Space kept between a revealed card and the pinned button bar */
const REVEAL_GAP_PX = 8;

/** Sounds and confetti for what changed between two frames of the victory sequence. */
function playFrameEffects(prev: VictoryFrame, next: VictoryFrame, starsEarned: number): void {
  for (let slot = prev.landedStarCount; slot < next.landedStarCount; slot++) {
    playSfx(slot < starsEarned ? 'star' : 'star-miss');
  }
  if (prev.landedStarCount < STAR_SLOTS.length && next.landedStarCount === STAR_SLOTS.length) {
    celebrate(starsEarned === 3 ? 'big' : 'medium', { isSilent: true });
  }
  if (!prev.hasLeveledUp && next.hasLeveledUp) playSfx('level-up');
  if (prev.diamondsShown === 0 && next.diamondsShown > 0) playSfx('coins');
  if (!prev.isItemRevealed && next.isItemRevealed) playSfx('celebrate');
}

/** What to try next on this mission: the next tier's new questions, or the trophy message. */
function getNextTierMessage(ladder: MissionLadder, playedTier: ProficiencyTier | undefined): string {
  const next = getNextTier(ladder);
  if (!next) return '🏆 שלטת בכל שלוש הרמות של המשימה הזו!';
  if (next === playedTier) return `עוד ניסיון ב${TIER_CONFIG[next].labelHe} ותקבלו שלושה כוכבים ⭐`;
  return ladder[next] === 0
    ? `${TIER_CONFIG[next].badgeEmoji} הרמה הבאה, ${TIER_CONFIG[next].labelHe}: שאלות חדשות לגמרי מחכות לכם!`
    : `${TIER_CONFIG[next].badgeEmoji} עוד ניסיון ב${TIER_CONFIG[next].labelHe} ותקבלו שלושה כוכבים ⭐`;
}

/**
 * Feature 24: the staged mission victory. Over about four seconds the stars land one by one,
 * the XP bar fills toward the next level (with a level-up badge), the diamonds and words count
 * up, and the room item is revealed last. A tap skips to the end; reduced motion starts there.
 */
export const MissionVictory: React.FC<MissionVictoryProps> = ({
  mission,
  tierLabelEn,
  tier,
  ladder,
  starsEarned,
  xpEarned,
  maxCombo,
  diamondsEarned,
  surpriseDiamonds = 0,
  wordsLearned,
  startXp,
  startLevel,
  roomReward,
  isGirl,
  learnerName,
  currencyNameHe,
  theme,
  nextStep = { kind: 'none' },
  onCollect,
  onPlayNext,
}) => {
  const hasRoomItem = roomReward !== null;
  const hasTomorrowChest = nextStep.kind === 'rest' && nextStep.hasTomorrowChest;
  // Day 0's "come back tomorrow" ending, counted so its day-1 return can be read (welcome_back_claimed)
  useEffect(() => {
    if (hasTomorrowChest) trackEvent('day0_chest_shown');
  }, [hasTomorrowChest]);
  const { elapsedMs, skip } = useAnimationClock(getVictoryDurationMs(hasRoomItem));
  const frame = getVictoryFrame(
    { starsEarned, startXp, startLevel, xpEarned, diamondsEarned, wordsLearned, hasRoomItem },
    elapsedMs
  );

  const prevFrameRef = useRef(frame);
  const isSkippedRef = useRef(false);
  useEffect(() => {
    // Reduced motion starts at the final state: one cheer instead of the staged sounds.
    if (prevFrameRef.current.isDone) playSfx('celebrate');
  }, []);
  useEffect(() => {
    const prev = prevFrameRef.current;
    prevFrameRef.current = frame;
    if (!isSkippedRef.current) playFrameEffects(prev, frame, starsEarned);
  });

  const handleSkip = () => {
    if (frame.isDone) return;
    isSkippedRef.current = true;
    skip();
  };

  // Focus moves to the result (read by screen readers); there's no Escape: the rewards are collected
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialog(dialogRef);

  // A card revealed under the pinned button bar scrolls up into view, so it is never hidden
  const prefersReducedMotion = usePrefersReducedMotion();
  const surpriseRef = useRef<HTMLDivElement>(null);
  const roomItemRef = useRef<HTMLDivElement>(null);
  const actionBarRef = useRef<HTMLDivElement>(null);
  const isSurpriseShown = surpriseDiamonds > 0 && frame.isDone;
  useEffect(() => {
    const card = frame.isItemRevealed ? roomItemRef.current : isSurpriseShown ? surpriseRef.current : null;
    const bar = actionBarRef.current;
    const scroller = dialogRef.current?.parentElement;
    if (!card || !bar || !scroller) return;
    const overlap = card.getBoundingClientRect().bottom + REVEAL_GAP_PX - bar.getBoundingClientRect().top;
    if (overlap > 0) scroller.scrollBy({ top: overlap, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }, [frame.isItemRevealed, isSurpriseShown, prefersReducedMotion]);

  const gemTileRef = useRef<HTMLDivElement>(null);
  const handleCollect = (event: React.MouseEvent) => {
    event.stopPropagation();
    // Launched before the profile update, so the HUD counts the gems up as they land
    launchDiamondFlight(diamondsEarned, getElementCenter(gemTileRef.current));
    onCollect();
  };
  const learnerGender = isGirl ? 'girl' : 'boy';
  const nextMission = nextStep.kind === 'next' && onPlayNext ? nextStep.mission : null;
  const handlePlayNext = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!nextMission) return;
    launchDiamondFlight(diamondsEarned, getElementCenter(gemTileRef.current));
    onPlayNext?.(nextMission);
  };
  // A new room item pulls toward the room, so then going home stays the main button
  const isNextPrimary = nextMission !== null && !hasRoomItem;
  const collectButton = (
    <Button
      theme={theme}
      size="lg"
      variant={isNextPrimary ? 'secondary' : 'primary'}
      className="w-full shadow-lg"
      onClick={handleCollect}
    >
      <span>איסוף פרסים וחזרה לדשבורד 🚀</span>
    </Button>
  );
  const nextButton = nextMission && (
    <Button
      theme={theme}
      size="lg"
      variant={isNextPrimary ? 'primary' : 'secondary'}
      className="w-full shadow-lg"
      onClick={handlePlayNext}
    >
      <span>{nextStep.kind === 'next' && nextStep.isReplay ? 'לשפר כוכבים במשימה הבאה ⭐' : 'למשימה הבאה ▶'}</span>
    </Button>
  );

  return (
    <ModalPortal>
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={handleSkip}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`outline-none my-auto w-full max-w-lg rounded-3xl p-4 sm:p-6 md:p-8 short:p-4 ${theme.cardBgClass} ${theme.pageBgClass} text-center space-y-3 sm:space-y-5 short:space-y-2.5 shadow-2xl border-2 border-amber-400`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mission-victory-title"
      >
        {/* The companion cheers (Feature 25), holding up the trophy */}
        <div className="relative w-fit mx-auto">
          <Companion
            theme={theme}
            pose="cheer"
            size={VICTORY_COMPANION_SIZE}
            sizeClassName="w-fluid-companion-120 h-fluid-companion-120"
          />
          <HudIcon name="trophy" className="absolute -bottom-1 -right-6 w-12 h-12 drop-shadow-md" />
        </div>

        <div className="space-y-1.5">
          <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 text-xs font-extrabold">
            MISSION COMPLETE · משימה הושלמה!
          </span>
          <h2 id="mission-victory-title" className="text-2xl md:text-3xl font-extrabold">
            {isGirl ? `כל הכבוד, ${learnerName}! את אלופה! 🎉` : `כל הכבוד, ${learnerName}! אתה אלוף! 🎉`}
          </h2>
          <p className={`text-sm ${theme.mutedTextClass}`}>
            סיימת את משימה {mission.unitNumber}.{mission.missionNumber}: <b>{isolateEnglishRuns(mission.titleHe)}</b> ברמת {tierLabelEn}
          </p>
        </div>

        <p className="sr-only">
          {`${starsEarned} מתוך 3 כוכבים, ${xpEarned} נקודות Vibe, ${diamondsEarned} ${currencyNameHe}, ${wordsLearned} מילים`}
          {frame.hasLeveledUp ? `, עלייה לרמה ${frame.level}` : ''}
          {surpriseDiamonds > 0 ? `, כולל הפתעה של ${surpriseDiamonds} ${currencyNameHe}` : ''}
        </p>

        {/* Stars land one by one; a missed star lands grey */}
        <div className="flex items-center justify-center gap-3 py-1 short:py-0" aria-hidden="true">
          {STAR_SLOTS.map((slot) => {
            const hasLanded = slot < frame.landedStarCount;
            const isEarned = slot < starsEarned;
            return (
              <div
                key={slot}
                className={`p-3 short:p-2 rounded-2xl border ${
                  !hasLanded
                    ? 'border-dashed border-current/20 opacity-30'
                    : isEarned
                    ? 'bg-amber-400/20 border-amber-400 animate-star-land'
                    : 'bg-black/10 border-current/10 opacity-50 animate-star-land'
                } ${slot === 1 ? 'relative -top-2' : ''}`}
              >
                {hasLanded ? (
                  <HudIcon name="star" className="w-fluid-star h-fluid-star" isGreyed={!isEarned} />
                ) : (
                  <span className="block w-fluid-star h-fluid-star" />
                )}
              </div>
            );
          })}
        </div>

        {/* XP bar toward the next level; a level-up pins the level badge to its corner */}
        <div className="relative p-3.5 short:p-2.5 rounded-2xl bg-black/5 dark:bg-white/5 border border-current/10 space-y-2" aria-hidden="true">
          {frame.hasLeveledUp && (
            <div className="absolute -top-10 -right-4 animate-reward-pop">
              <LevelBadge theme={theme} level={frame.level} size={LEVEL_BADGE_SIZE} />
            </div>
          )}
          <div className="flex items-center justify-between text-xs font-extrabold" dir="ltr" lang="en">
            <span>Lv.{frame.level}</span>
            {frame.hasLeveledUp && (
              <span className="px-3 py-0.5 rounded-full bg-amber-400 text-slate-950 text-sm animate-reward-pop" dir="rtl">
                רמה חדשה! <bdi dir="ltr" lang="en">Lv.{frame.level}</bdi>
              </span>
            )}
            <span className="opacity-70">Lv.{frame.level + 1}</span>
          </div>
          <div className="h-3.5 rounded-full bg-black/15 dark:bg-white/15 overflow-hidden" dir="ltr" lang="en">
            <div
              className="h-full rounded-full bg-gradient-to-r from-purple-500 via-pink-500 to-amber-400"
              style={{ width: `${Math.round(frame.levelRatio * 100)}%` }}
            />
          </div>
        </div>

        {/* The mission's climb through the tiers, and what is next */}
        {ladder && (
          <div className="space-y-1.5">
            <TierLadder ladder={ladder} currentTier={tier} />
            <p className="text-xs font-bold">{getNextTierMessage(ladder, tier)}</p>
          </div>
        )}

        {/* Earned rewards count up */}
        <div className="grid grid-cols-3 gap-3" aria-hidden="true">
          <div className="p-3.5 short:p-2 rounded-2xl bg-black/5 dark:bg-white/5 border border-current/10">
            <Zap className="w-5 h-5 text-indigo-500 mx-auto mb-1" />
            <div className="text-base sm:text-lg font-extrabold tabular-nums whitespace-nowrap" dir="ltr" lang="en">
              <VibeAmount amount={frame.xpShown} hasPlus />
            </div>
            <div className="text-xs opacity-75 short:hidden">
              כולל בונוס {maxCombo}x רצף
            </div>
          </div>
          <div ref={gemTileRef} className="p-3.5 short:p-2 rounded-2xl bg-black/5 dark:bg-white/5 border border-current/10">
            <HudIcon name="gem" className="w-6 h-6 mx-auto mb-1" />
            <div className="text-base sm:text-lg font-extrabold tabular-nums whitespace-nowrap" dir="ltr" lang="en">
              +{frame.diamondsShown}
            </div>
            <div className="text-xs opacity-75 short:hidden">
              {currencyNameHe}
            </div>
          </div>
          <div className="p-3.5 short:p-2 rounded-2xl bg-black/5 dark:bg-white/5 border border-current/10">
            <Trophy className="w-5 h-5 text-emerald-500 mx-auto mb-1" />
            <div className="text-base sm:text-lg font-extrabold tabular-nums whitespace-nowrap">
              <bdi dir="ltr" lang="en">+{frame.wordsShown}</bdi> מילים
            </div>
            <div className="text-xs opacity-75 short:hidden">
              נוספו לאוצר המילים
            </div>
          </div>
        </div>

        {/* A full prize (it pays diamonds; repeats don't) gets the cheer */}
        {diamondsEarned > 0 && xpEarned > 0 && (<p className="text-sm font-extrabold text-center">{VIBE_CHEER_HE}</p>)}

        {/* Now and then a full prize brings a bonus gift (never bought, never promised) */}
        {surpriseDiamonds > 0 && (
          <div
            ref={surpriseRef}
            className={`p-3 rounded-2xl bg-amber-400/20 border border-amber-400/60 text-center text-sm font-extrabold ${
              frame.isDone ? 'animate-reward-pop' : 'invisible'
            }`}
            aria-hidden={!frame.isDone}
          >
            🎁 הפתעה! עוד <bdi dir="ltr" lang="en">+{surpriseDiamonds}</bdi> {currencyNameHe} במתנה
          </div>
        )}

        {/* The room item is revealed last; its space is kept so nothing jumps */}
        {roomReward && (
          <div
            ref={roomItemRef}
            className={`p-3.5 rounded-2xl bg-fuchsia-500/15 border border-fuchsia-400/50 flex items-center justify-center gap-3 ${
              frame.isItemRevealed ? 'animate-card-flip' : 'invisible'
            }`}
            aria-hidden={!frame.isItemRevealed}
          >
            <span className="text-3xl leading-none" aria-hidden="true">
              {roomReward.emoji}
            </span>
            <div className="text-right">
              <div className="text-sm font-extrabold">
                {roomReward.kind === 'wear' ? '🎁 בגד חדש לארון בחדר האנגלי' : '🎁 פריט חדש לחדר האנגלי'}:{' '}
                {roomReward.nameHe}
              </div>
              <div className="text-xs opacity-80">
                {isGirl ? 'אמרי או אייתי' : 'אמור או איית'} &ldquo;<span dir="ltr" lang="en">{roomReward.nameEn}</span>&rdquo; כדי{' '}
                {roomReward.kind === 'wear' ? 'ללבוש אותו' : 'להניח אותו בחדר'}
              </div>
            </div>
          </div>
        )}

        {/* Pinned to the bottom of the screen when a level-up and a room item make the card too tall */}
        {nextStep.kind === 'rest' && (
          <div className="text-center space-y-1">
            <p className="text-sm font-bold">סיימת את היעד של היום! 🌙 מחר מחכה הרפתקה חדשה</p>
            {hasTomorrowChest && <TomorrowChestNote theme={theme} currencyNameHe={currencyNameHe} />}
            {nextStep.tomorrow && (
              <div className={`rounded-2xl px-3 py-2 text-right ${theme.badgeClass}`}>
                <p className="text-xs font-extrabold">
                  מחר: משימה {nextStep.tomorrow.unitNumber}.{nextStep.tomorrow.missionNumber} ·{' '}
                  {isolateEnglishRuns(inflectHebrew(nextStep.tomorrow.titleHe, learnerGender))}
                </p>
                <p className="text-xs">{isolateEnglishRuns(inflectHebrew(nextStep.tomorrow.storyHookHe, learnerGender))}</p>
              </div>
            )}
          </div>
        )}
        {/* Opaque backdrop: the cards above scroll under this bar on short screens */}
        <div ref={actionBarRef} className={`sticky bottom-2 z-10 space-y-2 -mx-2 px-2 pt-2 pb-1 rounded-2xl ${theme.pageBgClass}`}>
          {nextMission && (
            <p className={`text-xs ${theme.mutedTextClass}`}>
              הבאה: משימה {nextMission.unitNumber}.{nextMission.missionNumber} · {isolateEnglishRuns(nextMission.titleHe)}
            </p>
          )}
          {isNextPrimary ? nextButton : collectButton}
          {isNextPrimary ? collectButton : nextButton}
        </div>

        <p className={`text-xs ${theme.mutedTextClass} ${frame.isDone ? 'invisible' : ''}`} aria-hidden="true">
          הקשה על המסך מדלגת לסוף ⏩
        </p>
      </div>
    </div>
    </ModalPortal>
  );
};
