import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Clock, Play, Sparkles, X } from 'lucide-react';
import { MapStop } from '../../data/worldMap';
import { LearnerGender, ProficiencyTier } from '../../types/learner';
import { ThemeDefinition, TIER_CONFIG } from '../../themes/themeRegistry';
import { inflectHebrew } from '../../utils/hebrewGender';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { toggleSpeech, useCurrentSpeech, useStopSpeechOnLeave } from '../../hooks/useSpeech';
import { isSameSpeech } from '../../services/tts';
import { SpeakIcon, STOP_SPEECH_LABEL } from '../SpeakIcon';
import { TierChoice } from '../mission/TierChoice';
import type { MissionLadder } from '../../data/tierProgress';
import { StarRow } from './mapPieces';
import { WorldMapStyle } from './worldMapStyles';
import { Button } from '../ui/Button';
import { VibeAmount } from '../ui/VibeAmount';
import { SHEET_OVERLAY_CLASS, SHEET_PANEL_WIDE_CLASS } from '../ui/sheetLayout';
import { PARENTS_AREA_LABEL_HE } from '../../data/proAsk';
import { EmojiIcon } from '../art/EmojiIcon';
import { getMissionPictureId } from '../art/mapPictures';
import { isolateEnglishRuns } from '../../utils/bidi';

interface MissionSheetProps {
  stop: MapStop;
  /** The mission before this one, for the "finish it first" message on a locked stop */
  previousTitleHe: string | null;
  tier: ProficiencyTier;
  onSelectTier?: (tier: ProficiencyTier) => void;
  /** Stars earned so far at each tier of this mission */
  ladder?: MissionLadder;
  theme: ThemeDefinition;
  style: WorldMapStyle;
  gender: LearnerGender;
  onStart: () => void;
  /** A Pro stop: opens the "ask a parent" sheet */
  onAskParent: () => void;
  onClose: () => void;
  onSpeakEnglish: (text: string, rate?: number) => void;
}

function getLockedMessage(stop: MapStop, previousTitleHe: string | null, gender: LearnerGender): string {
  const gate = stop.state.bossGate;
  if (gate && !gate.isMet) {
    return `🔒 עוד ${gate.missing} ⭐ במשימות היחידה כדי לפתוח את משימת הבוס (${gate.earned}/${gate.required}). אפשר לשחק שוב במשימה ולאסוף עוד כוכבים!`;
  }
  const finish = gender === 'girl' ? 'סיימי' : 'סיים';
  return previousTitleHe
    ? `🔒 ${finish} קודם את המשימה „${inflectHebrew(previousTitleHe, gender)}” כדי לפתוח את המשימה הזו.`
    : `🔒 ${finish} קודם את המשימה הקודמת כדי לפתוח את המשימה הזו.`;
}

/**
 * The full mission card of a world map stop (Feature 26), as a bottom sheet: the whole title,
 * story, rewards, words to hear, the tier choice and Start. Rendered into <body> so no blurred
 * card around the map can trap its fixed position.
 */
export const MissionSheet: React.FC<MissionSheetProps> = ({
  stop,
  previousTitleHe,
  tier,
  onSelectTier,
  ladder,
  theme,
  style,
  gender,
  onStart,
  onAskParent,
  onClose,
  onSpeakEnglish,
}) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const isReducedMotion = usePrefersReducedMotion();
  const currentSpeech = useCurrentSpeech();
  useStopSpeechOnLeave();
  const { mission, status, stars } = stop.state;
  const isGirl = gender === 'girl';
  const tierMeta = TIER_CONFIG[tier];
  const tierObjective = mission.tierObjectives[tier];
  const sampleEn = tierObjective?.samplePromptEn.replace(/_+/g, '') ?? '';
  const isSampleSpeaking = isSameSpeech(currentSpeech, sampleEn, 0.92);
  const xp = Math.round(mission.baseXp * tierMeta.xpMultiplier);
  const diamonds = mission.baseDiamonds + tierMeta.diamondBonus;
  const startLabel =
    status === 'done' ? (isGirl ? 'שחקי שוב 🔁' : 'שחק שוב 🔁') : isGirl ? 'התחילי את המשימה 🚀' : 'התחל את המשימה 🚀';

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  return createPortal(
    <div className={`${SHEET_OVERLAY_CLASS} z-[70]`} role="presentation">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="mission-sheet-title"
        className={`relative w-full max-w-lg wide:max-w-4xl max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.35)] ${SHEET_PANEL_WIDE_CLASS} ${style.sheetBgClass} ${style.sheetEdgeClass} ${
          isReducedMotion ? '' : 'animate-sheet-up'
        }`}
      >
        <div className={`sticky top-0 z-10 h-12 flex justify-center pt-2 ${style.sheetBgClass}`}>
          <span className="w-12 h-1.5 rounded-full bg-current opacity-20" aria-hidden="true" />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className={`absolute top-2 left-3 min-w-11 min-h-11 flex items-center justify-center rounded-xl ${theme.secondaryBtnClass}`}
            aria-label="סגירה"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Wide screens: the mission and its tier on one side, its words on the other */}
        <div className="px-4 sm:px-6 pb-4 space-y-4 wide:space-y-0 wide:grid wide:grid-cols-2 wide:gap-6 wide:items-start">
          <div className="space-y-4">
          <header className="space-y-1.5">
            <span className={`inline-block px-3 py-1 rounded-full text-xs font-extrabold ${theme.badgeClass}`}>
              {mission.isBoss ? '👑 משימת בוס · ' : ''}
              יחידה {mission.unitNumber} · משימה {mission.missionNumber}
            </span>
            <h3 id="mission-sheet-title" className="text-xl font-extrabold leading-snug">
              <span className="me-1.5" aria-hidden="true">
                <EmojiIcon emoji={mission.icon} pictureId={getMissionPictureId(mission.id)} size="1.6em" isInline />
              </span>
              {isolateEnglishRuns(inflectHebrew(mission.titleHe, gender))}
            </h3>
            <p className="text-sm font-bold opacity-80" dir="ltr" lang="en">
              {mission.titleEn}
            </p>
          </header>

          <p className="text-sm font-semibold leading-relaxed">{isolateEnglishRuns(inflectHebrew(mission.storyHookHe, gender))}</p>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full ${style.sheetChipClass}`}>
              <Clock className="w-3.5 h-3.5" /> כ-{mission.estimatedMinutes} דקות
            </span>
            <span className={`px-2.5 py-1 rounded-full ${style.sheetChipClass}`} dir="ltr" lang="en">
              {mission.grammarTopic}
            </span>
            {status === 'done' && (
              <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/20" aria-label={`${stars} מתוך 3 כוכבים`}>
                <StarRow stars={stars} />
              </span>
            )}
          </div>

          {status === 'pro' ? (
            <p className="p-3.5 rounded-2xl bg-violet-500/15 border-2 border-violet-400/60 text-sm font-extrabold leading-relaxed">
              👑 המשימה הזו כלולה במסלול <bdi dir="ltr" lang="en">Pro</bdi>. מידע להורים באזור ההורים.
            </p>
          ) : status === 'locked' ? (
            <p className="p-3.5 rounded-2xl bg-amber-400/15 border-2 border-amber-400/60 text-sm font-extrabold leading-relaxed">
              {getLockedMessage(stop, previousTitleHe, gender)}
            </p>
          ) : (
            <>
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/40 flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold">🎁 פרסים ברמת {tierMeta.labelHe}:</span>
                <span className={`shrink-0 whitespace-nowrap text-sm font-extrabold ${style.rewardTextClass}`} dir="ltr" lang="en">
                  <VibeAmount amount={xp} hasPlus /> · +{diamonds} 💎
                </span>
              </div>

              {onSelectTier && (
                <TierChoice tier={tier} onChangeTier={onSelectTier} gender={gender} theme={theme} isCompact ladder={ladder} />
              )}

              {tierObjective && (
                <div className="p-3 rounded-2xl bg-purple-500/10 border border-purple-400/30 space-y-2">
                  <p className="text-xs font-extrabold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-purple-500" />
                    {inflectHebrew(tierObjective.focusHe, gender)}
                  </p>
                  <div className="p-2.5 rounded-xl bg-black/10 text-sm font-bold flex items-center justify-between gap-2" dir="ltr" lang="en">
                    <span>&ldquo;{tierObjective.samplePromptEn}&rdquo;</span>
                    <button
                      type="button"
                      onClick={() => toggleSpeech(isSampleSpeaking, onSpeakEnglish, sampleEn, 0.92)}
                      className={`p-1.5 rounded-lg shrink-0 ${theme.secondaryBtnClass}`}
                      aria-label={isSampleSpeaking ? STOP_SPEECH_LABEL : 'האזנה למשפט לדוגמה'}
                    >
                      <SpeakIcon isSpeaking={isSampleSpeaking} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-extrabold flex items-center gap-1.5">
              <BookOpen className="w-4 h-4" />
              <span>
                {mission.vocabulary.length} מילים במשימה ({isGirl ? 'לחצי' : 'לחץ'} להאזנה 🔊)
              </span>
            </h4>
            <ul className="grid grid-cols-1 gap-1.5">
              {mission.vocabulary.map((word) => {
                const wordText = `${word.wordEn}. ${word.exampleEn}`;
                const isSpeaking = isSameSpeech(currentSpeech, wordText, 0.9);
                return (
                  <li key={word.wordEn}>
                    <button
                      type="button"
                      onClick={() => toggleSpeech(isSpeaking, onSpeakEnglish, wordText, 0.9)}
                      aria-pressed={isSpeaking}
                      className={`w-full p-2.5 rounded-2xl ${style.sheetChipClass} flex items-center gap-2.5 text-start`}
                    >
                      <SpeakIcon isSpeaking={isSpeaking} className="w-4 h-4 shrink-0 opacity-70" />
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold">{word.translationHe}</span>
                          <span className="font-extrabold text-sm" dir="ltr" lang="en">
                            {word.emoji && <span aria-hidden="true">{word.emoji} </span>}
                            {word.wordEn}
                          </span>
                        </span>
                        <span className="block text-xs opacity-75 mt-0.5" dir="ltr" lang="en">
                          {word.exampleEn}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {status === 'pro' && (
          <div className={`sticky bottom-0 px-4 sm:px-6 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] ${style.sheetBgClass}`}>
            <Button theme={theme} variant="secondary" className="w-full" onClick={onAskParent}>
              {PARENTS_AREA_LABEL_HE}
            </Button>
          </div>
        )}
        {(status === 'open' || status === 'done') && (
          <div className={`sticky bottom-0 px-4 sm:px-6 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] ${style.sheetBgClass}`}>
            <Button theme={theme} size="lg" className="btn-chunky w-full" onClick={onStart}>
              <Play className="w-5 h-5 fill-current" />
              {startLabel}
            </Button>
          </div>
        )}
      </section>
    </div>,
    document.body
  );
};
