import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ModalPortal } from './ModalPortal';
import { trackEvent } from '../services/analytics';
import { useDialog } from '../hooks/useDialog';
import { toSpeakableText } from '../services/tts/ttsText';
import { MissionNode } from '../data/curriculum';
import type { MissionLadder } from '../data/tierProgress';
import { RoomRewardItem } from '../data/roomRewards';
import {
  getExercisesForMission,
  MissionExerciseStep,
} from '../data/missionExercises';
import { LearnerGender, ProficiencyTier } from '../types/learner';
import { ThemeDefinition, TIER_CONFIG } from '../themes/themeRegistry';
import { SpeechEvaluationResult } from '../utils/speechSimilarity';
import { getSpeechErrorTextHe, useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useMicIntro } from '../hooks/useMicIntro';
import { getVoiceMicState, MIC_BLOCKED_SKIPPED_HE, MIC_INTRO_HE } from '../data/micPrompt';
import { muteVoiceForSession, omitVoiceSteps, shouldSkipVoiceSteps } from '../utils/voiceStepsPref';
import { X, BookOpen } from 'lucide-react';
import {
  FEEDBACK_COMPANION_SIZE,
  FeedbackSheet,
  MultipleChoiceOptions,
  HintPopover,
  InstructionLine,
  SoundTiles,
  SpellingMagnetDrill,
  QuestionBubble,
  getCardReadAloudText,
  getQuestionCardContent,
  SentenceBuilderDrill,
  VoiceSpeakDrill,
} from './drills';
import { MissionVictory, VICTORY_COMPANION_SIZE } from './victory/MissionVictory';
import type { VictoryNextStep } from '../data/victoryNextStep';
import { Companion, preloadCompanion } from './companion/Companion';
import { MissionIntro, INTRO_COMPANION_SIZE, LessonOffer } from './mission/MissionIntro';
import { MiniLesson, LESSON_COMPANION_SIZE } from './mission/MiniLesson';
import { useMiniLesson } from '../hooks/useMiniLesson';
import { useWordReveal } from '../hooks/useWordReveal';
import { getWordGlossKey } from '../utils/hints';
import { speakHebrew } from '../services/tts';
import { shouldAutoShowLesson } from '../data/miniLessons';
import { getFirstRunSteps, hasVoiceStep, isShortFirstRun } from '../data/firstMission';
import { TrailProgress } from './mission/TrailProgress';
import { StoryPassage } from './mission/StoryPassage';
import { getStepStoryArt } from '../data/storyPicture';
import { preloadArt } from '../utils/artStatus';
import { celebrate } from '../utils/celebrate';
import { getMissionReward, isFullMissionReward } from '../data/missionRewards';
import { toLocalDateStr } from '../utils/dates';
import { MagnetChange } from '../utils/magnetOrder';
import {
  COMBO_BONUS_XP_PER_STEP,
  getComboFlameLevel,
  getPeekCompanionPose,
  getStepXpGain,
} from '../utils/missionFeedback';
import { useStopSpeechOnChange, useStopSpeechOnLeave } from '../hooks/useSpeech';
import { DrillFeedback, normalizeSentence, useDrillSession } from '../hooks/useDrillSession';
import { COMMA_CHIP, hasCommaChip, joinSentenceChips, normalizeSentenceWithCommas } from '../utils/sentenceChips';
import type { SpokenPart } from '../data/hebrewAudio';
import {
  getSentenceOrderWrongHe,
  getVoiceSkippedHe,
  getWordBuildWrongHe,
  getWordBuiltHe,
} from '../data/missionFeedbackHe';
import { spellSlots } from '../utils/letterSlots';
import { getMissionMissedWords, type MissedWordInput } from '../data/missedWords';

/** The companion peeking over the question card */
const PEEK_COMPANION_SIZE = 64;
/** How much of the peeking companion shows above the card */
const PEEK_VISIBLE_SHARE = 0.72;

/** The gaps between the parts of a step (instruction, passage, question, answers) */
const STEP_BODY_SPACING_CLASS = 'space-y-3 sm:space-y-5 short:space-y-2.5';
/** Wide screens, a step with a passage: two columns, the instruction across both */
const PASSAGE_STEP_WIDE_CLASS = 'wide:grid wide:grid-cols-2 wide:gap-x-8 wide:gap-y-4 wide:space-y-0 wide:items-start';

/** The intro (tier choice), the mini-lesson (Feature 42), then the steps */
type MissionPhase = 'intro' | 'lesson' | 'steps';

interface MissionRunnerProps {
  mission: MissionNode;
  tier: ProficiencyTier;
  onChangeTier: (newTier: ProficiencyTier) => void;
  /** Stars the learner already has at each tier of this mission */
  ladder?: MissionLadder;
  gender: LearnerGender;
  learnerName: string;
  theme: ThemeDefinition;
  onSpeakEnglish: (text: string, rate?: number) => void;
  /** Reads after the word still playing (sentence-builder taps); falls back to onSpeakEnglish */
  onQueueEnglish?: (text: string, rate?: number) => void;
  /**
   * Records the finished mission, once, as the victory screen opens: the result is saved
   * even if the learner reloads or leaves without pressing a victory button.
   */
  onCompleteMission: (result: MissionResult) => void;
  /** A victory button was pressed: home, or straight into the next mission */
  onLeaveVictory: (nextMission?: MissionNode) => void;
  onClose: () => void;
  /** What the victory screen offers next, given this run's stars (data/victoryNextStep.ts) */
  getNextStep?: (starsEarned: 1 | 2 | 3) => VictoryNextStep;
  /** The surprise diamonds this run brings, given whether it earns the full prize (data/victorySurprise.ts) */
  getSurpriseDiamonds?: (isFullReward: boolean) => number;
  /** The tier was already chosen (on the map's mission sheet): start without the intro */
  isTierChosen?: boolean;
  /** A new learner's very first mission, opened by itself after the welcome chest (data/firstMission.ts) */
  isFirstRun?: boolean;
  /** Read each question aloud when it opens (grades 1–3, who may not read yet) */
  readsQuestionsAloud?: boolean;
  /** Grades 1–2 also hear the Hebrew instruction, hint and feedback (Feature 47) */
  readsHebrewAloud?: boolean;
  /** Reads Hebrew and English parts one after another (the instruction, then the question) */
  onSpeakParts?: (parts: SpokenPart[]) => void;
  /** The mission's stars and last full-reward date before this attempt, to size the reward */
  previousStars: number;
  lastRewardDateStr?: string;
  /** Room item a first 3-star result would earn (Feature 12) */
  roomRewardPreview?: RoomRewardItem | null;
  /** The learner's XP and level before this mission, for the victory XP bar (Feature 24) */
  startXp: number;
  startLevel: number;
}

/** A finished mission's result, recorded once as the victory screen opens */
export interface MissionResult {
  missionId: string;
  /** The tier played, for the mission's tier ladder */
  tier: ProficiencyTier;
  starsEarned: 1 | 2 | 3;
  xpEarned: number;
  diamondsEarned: number;
  /** A bonus-diamond surprise on top of diamondsEarned, 0 for none (data/victorySurprise.ts) */
  surpriseDiamonds: number;
  wordsLearnedCount: number;
  /** False for a replay that only earns the repeat XP (data/missionRewards.ts) */
  isFullReward: boolean;
  /** The learner skipped the voice step ("quiet place") */
  isVoiceSkipped: boolean;
  /** Mission words in the steps missed on the first try, for the 1-minute review (data/missedWords.ts) */
  missedWords?: MissedWordInput[];
}

/** What the victory screen shows, frozen when the mission finishes (the saved profile then moves on) */
interface VictorySnapshot {
  result: MissionResult;
  nextStep: VictoryNextStep;
  startXp: number;
  startLevel: number;
  roomReward: RoomRewardItem | null;
}

interface MissionFeedback extends DrillFeedback {
  /** XP this answer adds to the end-of-mission total, floated off the feedback sheet */
  xpGain: number;
}

export const MissionRunner: React.FC<MissionRunnerProps> = ({
  mission,
  tier,
  onChangeTier,
  ladder,
  gender,
  learnerName,
  theme,
  onSpeakEnglish,
  onQueueEnglish = onSpeakEnglish,
  onCompleteMission,
  onLeaveVictory,
  onClose,
  getNextStep,
  getSurpriseDiamonds,
  roomRewardPreview,
  startXp,
  startLevel,
  previousStars,
  lastRewardDateStr,
  isTierChosen = false,
  isFirstRun = false,
  readsQuestionsAloud = false,
  readsHebrewAloud = false,
  onSpeakParts,
}) => {
  const isGirl = gender === 'girl';
  // Random salt per mission attempt: shuffles answer options differently on every attempt,
  // but keeps them stable across re-renders while a question is being answered.
  const [shuffleSalt] = useState(() => Math.floor(Math.random() * 1_000_000_000));
  // A grade 1–3 learner's very first run is the letters mission cut short (data/firstMission.ts)
  const isShortRun = isShortFirstRun(mission, isFirstRun);
  const [shouldOmitVoice] = useState(() => shouldSkipVoiceSteps());
  const steps = useMemo(() => {
    const allSteps = getExercisesForMission(mission, tier, gender, shuffleSalt);
    const runSteps = isShortRun ? getFirstRunSteps(allSteps) : allSteps;
    return shouldOmitVoice ? omitVoiceSteps(runSteps) : runSteps;
  }, [mission, tier, gender, shuffleSalt, isShortRun, shouldOmitVoice]);
  // The tier is chosen on the intro screen (Feature 25); a first play then opens the mini-lesson (Feature 42).
  const isLessonFirst = shouldAutoShowLesson(previousStars);
  const startPhase: MissionPhase = isLessonFirst ? 'lesson' : 'steps';
  const [phase, setPhase] = useState<MissionPhase>(isTierChosen ? startPhase : 'intro');
  const lessonState = useMiniLesson(mission);
  const lesson = lessonState.lesson;
  // A mission without a lesson (its grade has none yet, or it didn't load) goes straight to the steps
  const shownPhase: MissionPhase = phase === 'lesson' && lessonState.status === 'ready' && !lesson ? 'steps' : phase;
  const isInSteps = shownPhase === 'steps';
  const lessonOffer: LessonOffer = !lesson ? 'none' : isLessonFirst ? 'auto' : 'optional';
  // The lesson opened again from the steps' header; the step keeps its state underneath
  const [isLessonReviewOpen, setIsLessonReviewOpen] = useState(false);
  const [showHint, setShowHint] = useState(false);
  /** Phones read a step's passage on its own screen first, then answer (StoryPassage) */
  const [isReadingPassage, setIsReadingPassage] = useState(true);

  // Gamification state inside the mission
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [firstTryCorrectCount, setFirstTryCorrectCount] = useState(0);
  // Steps skipped without an answer (the voice step in a quiet place) are left out of the score
  const [skippedStepCount, setSkippedStepCount] = useState(0);
  // Steps answered wrong at least once, for the missed words of the 1-minute review
  const [missedStepIds, setMissedStepIds] = useState<ReadonlySet<string>>(() => new Set());
  const session = useDrillSession<true, MissionFeedback>();
  const {
    stepIdx: currentStepIdx,
    hasMissed: attemptedCurrentStep,
    isResolved: stepCompleted,
    feedback: feedbackHe,
    selectedIdx: selectedOptionIdx,
    wordIndices: selectedWordIndices,
    isFinished: isMissionFinished,
  } = session;

  // State for Sentence Builder step
  /** Grade 1's blending build step: the letter tile in each slot of the word */
  const [letterSlots, setLetterSlots] = useState<(number | null)[]>([]);

  // State for Voice Speaking step
  const speech = useSpeechRecognition();
  // The voice step's friendly mic card, and a refused mic (onboarding audit step 5)
  const micIntro = useMicIntro();
  const [isMicRefused, setIsMicRefused] = useState(false);
  const cancelListening = speech.cancel;
  const [speechEval, setSpeechEval] = useState<SpeechEvaluationResult | null>(
    null
  );

  const currentStep: MissionExerciseStep = steps[currentStepIdx] || steps[0];
  const wordReveal = useWordReveal(currentStep.id, currentStep.hintWords, currentStep.scrambledWords?.length ?? 0);
  const hasWordHelp = (currentStep.hintWords?.length ?? 0) > 0;
  // Grades 1–2 can't read the revealed Hebrew well either: it is read aloud as it appears
  const handleRevealWord = (word: string) => {
    if (!wordReveal.canReveal(word)) return;
    wordReveal.reveal(word);
    const key = getWordGlossKey(word);
    const gloss = currentStep.hintWords?.find((entry) => getWordGlossKey(entry.wordEn) === key)?.translationHe;
    if (readsHebrewAloud && gloss) void speakHebrew(gloss);
  };
  const tierMeta = TIER_CONFIG[tier];
  const baseXpTotal = Math.round(mission.baseXp * tierMeta.xpMultiplier);

  const storyArtSrc = steps.map((step) => getStepStoryArt(mission, step)).find((src) => src !== null);
  // Load the companion poses and the story picture before they are needed, so nothing flashes.
  useEffect(() => {
    preloadCompanion(theme, ['wave'], INTRO_COMPANION_SIZE);
    preloadCompanion(theme, ['idle', 'think'], PEEK_COMPANION_SIZE);
    preloadCompanion(theme, ['cheer', 'oops'], FEEDBACK_COMPANION_SIZE);
    preloadCompanion(theme, ['cheer'], VICTORY_COMPANION_SIZE);
    preloadCompanion(theme, ['think', 'idle', 'wave', 'cheer', 'oops'], LESSON_COMPANION_SIZE);
    if (storyArtSrc) preloadArt(storyArtSrc);
  }, [theme, storyArtSrc]);

  // The previous question's reading stops first (declared before the effect that reads the new one)
  useStopSpeechOnChange(currentStepIdx);

  // Early readers hear each question as it opens (the start tap already unlocked the audio)
  useEffect(() => {
    if (!isInSteps || (!readsQuestionsAloud && !readsHebrewAloud)) return;
    const step = steps[currentStepIdx];
    const englishText = step?.speakTargetEn || step?.questionEn;
    const questionEn = readsQuestionsAloud && englishText ? toSpeakableText(englishText) : undefined;
    if (readsHebrewAloud && step?.promptHe && onSpeakParts) {
      const showsMicIntro = step.type === 'voice-speak' && micIntro.showsIntro;
      onSpeakParts([
        ...(showsMicIntro ? [{ text: MIC_INTRO_HE, lang: 'he' as const }] : []),
        { text: step.promptHe, lang: 'he' },
        ...(questionEn ? [{ text: questionEn, lang: 'en' as const, rate: 0.92 }] : []),
      ]);
    }
    else if (questionEn) onSpeakEnglish(questionEn, 0.92);
    // Only when a new step opens, not on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStepIdx, isInSteps, readsQuestionsAloud, readsHebrewAloud]);

  // Grades 1–2 hear the answer's English (an option, the built sentence), then the Hebrew feedback
  const answerEnglishRef = useRef<string | undefined>(undefined);
  const isHebrewVoiced = readsHebrewAloud && Boolean(onSpeakParts);
  const speakAnswerEnglish = (text: string) => {
    if (isHebrewVoiced) answerEnglishRef.current = text;
    else onSpeakEnglish(text, 0.95);
  };
  useEffect(() => {
    if (!feedbackHe || !isHebrewVoiced || !onSpeakParts) return;
    const answerEn = answerEnglishRef.current;
    answerEnglishRef.current = undefined;
    onSpeakParts([
      ...(answerEn ? [{ text: answerEn, lang: 'en' as const, rate: 0.95 }] : []),
      { text: feedbackHe.text, lang: 'he' },
    ]);
    // Only when new feedback appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedbackHe]);

  // Reset step state when step or tier changes
  useEffect(() => {
    setShowHint(false);
    setIsReadingPassage(true);
    session.resetStep();
    setLetterSlots([]);
    cancelListening();
    setSpeechEval(null);
    // session.resetStep is stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStepIdx, tier, cancelListening]);

  const registerCorrectAnswer = (explanationHe: string) => {
    const newCombo = attemptedCurrentStep ? 1 : combo + 1;
    const xpGain = getStepXpGain({
      baseXpTotal,
      stepCount: steps.length,
      stepIdx: currentStepIdx,
      newCombo,
      previousMaxCombo: maxCombo,
    });
    // The flame grows at 3x and 5x: a little confetti (the right-answer sound already plays).
    if (newCombo >= 3 && getComboFlameLevel(newCombo) > getComboFlameLevel(combo)) {
      celebrate('small', { isSilent: true });
    }
    setCombo(newCombo);
    if (newCombo > maxCombo) setMaxCombo(newCombo);
    if (!attemptedCurrentStep) {
      setFirstTryCorrectCount((prev) => prev + 1);
    }
    session.resolve(true, { isCorrect: true, text: explanationHe, xpGain });
  };

  /** A skipped step: no first-try credit and no combo change, and it doesn't count toward the stars. */
  const registerSkippedStep = (explanationHe: string) => {
    const xpGain = getStepXpGain({
      baseXpTotal,
      stepCount: steps.length,
      stepIdx: currentStepIdx,
      newCombo: combo,
      previousMaxCombo: maxCombo,
    });
    setSkippedStepCount((prev) => prev + 1);
    session.resolve(true, { isCorrect: true, text: explanationHe, xpGain });
  };

  const registerWrongAttempt = (explanationHe: string) => {
    setCombo(0);
    const missedId = currentStep.id;
    setMissedStepIds((prev) => (prev.has(missedId) ? prev : new Set([...prev, missedId])));
    session.miss({ isCorrect: false, text: explanationHe, xpGain: 0 });
  };

  // Handler for Multiple Choice (chat-reply, grammar-detective, story-unseen)
  const handleSelectOption = (idx: number) => {
    if (stepCompleted || !currentStep.options) return;
    session.selectOption(idx);
    const chosen = currentStep.options[idx];
    // Grades 1–2: the spoken feedback already says the option's English, so don't read it first.
    // Later grades hear the option at once (a letter reads its name via speakEn)
    if (!isHebrewVoiced && /[A-Za-z]/.test(chosen.textEn)) {
      speakAnswerEnglish(chosen.speakEn || chosen.textEn);
    }

    if (chosen.isCorrect) {
      registerCorrectAnswer(chosen.explanationHe);
    } else {
      registerWrongAttempt(chosen.explanationHe);
    }
  };

  // Handler for Sentence Magnet Builder
  const handleWordOrderChange = (nextIndices: number[], change: MagnetChange) => {
    if (stepCompleted || !currentStep.scrambledWords) return;
    session.setWordIndices(nextIndices);
    const tapped = currentStep.scrambledWords[change.idx];
    if (change.kind === 'add' && tapped !== COMMA_CHIP) onQueueEnglish(tapped, 0.95);
  };

  const handleCheckWord = () => {
    if (!currentStep.letterTiles || !currentStep.targetSentenceEn) return;
    const word = currentStep.targetSentenceEn;
    if (spellSlots(letterSlots, currentStep.letterTiles).toLowerCase() === word.toLowerCase()) {
      speakAnswerEnglish(word);
      registerCorrectAnswer(getWordBuiltHe(word));
    } else {
      registerWrongAttempt(getWordBuildWrongHe(gender));
    }
  };

  const handleCheckSentence = () => {
    if (!currentStep.scrambledWords || !currentStep.targetSentenceEn) return;
    const chips = currentStep.scrambledWords;
    const builtSentence = joinSentenceChips(selectedWordIndices.map((i) => chips[i]));
    // With a comma chip (Master) the comma's place is part of the answer
    const normalize = hasCommaChip(chips) ? normalizeSentenceWithCommas : normalizeSentence;

    if (normalize(builtSentence) === normalize(currentStep.targetSentenceEn)) {
      speakAnswerEnglish(currentStep.targetSentenceEn);
      registerCorrectAnswer(
        isGirl
          ? `מעולה ${learnerName}! הרכבת את המשפט בסדר דקדוקי מושלם!`
          : `מעולה ${learnerName}! הרכבת את המשפט בסדר דקדוקי מושלם!`
      );
    } else {
      registerWrongAttempt(getSentenceOrderWrongHe(gender));
    }
  };

  // Handler for Voice Speaking Recognition (STT)
  const handleStartSpeechRecognition = () => {
    if (!currentStep.speakTargetEn) return;
    session.setFeedback(null);
    micIntro.dismiss();
    setIsMicRefused(false);
    speech.start(currentStep.speakTargetEn, {
      onResult: (transcript, evaluation) => {
        setSpeechEval(evaluation);
        if (evaluation.passed) {
          registerCorrectAnswer(
            isGirl
              ? `אלופה! דיוק הגייה של ${evaluation.scorePercent}% (שמענו: "${transcript}") — המילים המסומנות בירוק נהגו מצוין!`
              : `אלוף! דיוק הגייה של ${evaluation.scorePercent}% (שמענו: "${transcript}") — המילים המסומנות בירוק נהגו מצוין!`
          );
        } else {
          registerWrongAttempt(
            isGirl
              ? `שמענו "${transcript || '...'}" (דיוק ${evaluation.scorePercent}%). המילים בכתום לא זוהו כראוי — האזיני להשמעה האיטית 🐢 ונסי שוב!`
              : `שמענו "${transcript || '...'}" (דיוק ${evaluation.scorePercent}%). המילים בכתום לא זוהו כראוי — האזן להשמעה האיטית 🐢 ונסה שוב!`
          );
        }
      },
      onError: (kind) => {
        if (kind === 'not-allowed' || kind === 'unsupported') {
          // Remember for this session so later missions skip re-prompting; show the kind card now
          muteVoiceForSession();
          setIsMicRefused(true);
          return;
        }
        session.setFeedback({ isCorrect: false, text: getSpeechErrorTextHe(kind, gender), xpGain: 0 });
      },
    });
  };

  /** Phones: between the passage and the question; the new screen starts at its top */
  const showPassageScreen = (isReading: boolean) => {
    setIsReadingPassage(isReading);
    cardRef.current?.focus({ preventScroll: true });
    cardRef.current?.scrollIntoView({ block: 'start' });
  };

  const handleNextStep = () => {
    session.next(steps.length);
  };

  // The overlay and the feedback sheet beside it are one dialog (useDialog); Escape leaves the mission
  const dialogRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  useDialog(dialogRef, { onClose, initialFocusRef: cardRef });
  // Leaving the mission mid-sentence stops the reading (Feature 41)
  useStopSpeechOnLeave();

  // Calculate final rewards
  const scoredStepCount = Math.max(1, steps.length - skippedStepCount);
  const accuracyRatio = firstTryCorrectCount / scoredStepCount;
  const starsEarned: 1 | 2 | 3 =
    accuracyRatio >= 0.8 ? 3 : accuracyRatio >= 0.5 ? 2 : 1;
  const comboBonusXp = maxCombo * COMBO_BONUS_XP_PER_STEP;
  // A replay of a mastered mission, or a second replay today, earns only the repeat XP
  const isFullReward = isFullMissionReward({
    previousStars,
    starsEarned,
    lastRewardDateStr,
    todayStr: toLocalDateStr(new Date()),
  });
  const { xp: totalXpEarned, diamonds: totalDiamondsEarned } = getMissionReward(
    baseXpTotal + comboBonusXp,
    mission.baseDiamonds + tierMeta.diamondBonus + (starsEarned === 3 ? 5 : 0),
    isFullReward
  );

  // The result is recorded the moment the mission finishes, not on a victory button:
  // a learner who reloads or leaves from the victory screen keeps the mission. The screen's
  // numbers are frozen here, before the saved profile changes the props they come from.
  const [victory, setVictory] = useState<VictorySnapshot | null>(null);
  const hasRecordedRef = useRef(false);
  useLayoutEffect(() => {
    if (!isMissionFinished || hasRecordedRef.current) return;
    hasRecordedRef.current = true;
    const surpriseDiamonds = getSurpriseDiamonds?.(isFullReward) ?? 0;
    const result: MissionResult = {
      missionId: mission.id,
      tier,
      starsEarned,
      xpEarned: totalXpEarned,
      diamondsEarned: totalDiamondsEarned,
      surpriseDiamonds,
      wordsLearnedCount: mission.vocabulary.length,
      isFullReward,
      // A run with nothing said aloud (skipped, or a short first run) earns no voice-word credit
      isVoiceSkipped: skippedStepCount > 0 || !hasVoiceStep(steps),
      missedWords: getMissionMissedWords(
        mission.vocabulary,
        steps.filter((step) => missedStepIds.has(step.id))
      ),
    };
    setVictory({
      result,
      nextStep: getNextStep?.(starsEarned) ?? { kind: 'none' },
      startXp,
      startLevel,
      roomReward: starsEarned === 3 ? roomRewardPreview ?? null : null,
    });
    onCompleteMission(result);
    // Once, when the mission finishes; the values are read as they are at that moment
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMissionFinished]);

  if (isMissionFinished) {
    if (!victory) return null;
    const { result } = victory;
    return (
      <MissionVictory
        mission={mission}
        tierLabelEn={tierMeta.labelEn}
        tier={result.tier}
        ladder={ladder ? { ...ladder, [result.tier]: Math.max(ladder[result.tier], result.starsEarned) } : undefined}
        starsEarned={result.starsEarned}
        xpEarned={result.xpEarned}
        maxCombo={maxCombo}
        diamondsEarned={result.diamondsEarned + result.surpriseDiamonds}
        surpriseDiamonds={result.surpriseDiamonds}
        wordsLearned={result.wordsLearnedCount}
        startXp={victory.startXp}
        startLevel={victory.startLevel}
        roomReward={victory.roomReward}
        isGirl={isGirl}
        learnerName={learnerName}
        currencyNameHe={theme.currencyNameHe}
        theme={theme}
        nextStep={victory.nextStep}
        onCollect={() => onLeaveVictory()}
        onPlayNext={(nextMission) => onLeaveVictory(nextMission)}
      />
    );
  }

  const peekPose = getPeekCompanionPose(showHint, feedbackHe !== null);
  const hasPassage = Boolean(currentStep?.contextPassageEn);
  // Phones show a passage step's question only after the passage was read
  const questionPartClass = hasPassage && isReadingPassage ? 'hidden sm:block' : '';
  const questionCard = currentStep ? getQuestionCardContent(currentStep) : null;
  // Wide screens widen the card for a passage step, to show the passage beside the question
  const isPassageStepShown = hasPassage && isInSteps && !isLessonReviewOpen;
  // On phones the mission fills the screen (no gutters or rounded inset); the intro stays a card
  const isIntro = shownPhase === 'intro';
  const overlayPaddingClass = isIntro ? 'p-2' : 'p-0';
  const cardShapeClass = isIntro
    ? 'rounded-3xl border'
    : 'min-h-[100dvh] sm:min-h-0 rounded-none sm:rounded-3xl border-0 sm:border';

  return (
    <ModalPortal>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`משימה: ${mission.titleHe}`} className="contents">
      {/* Centered with auto margins, not items-center: a card taller than the screen (the feedback
          spacer below) then starts at the top and scrolls, instead of losing its top (and ✕) above it */}
      <div className={`fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start justify-center ${overlayPaddingClass} sm:p-4 md:p-6 overflow-y-auto`}>
        <div
          ref={cardRef}
          tabIndex={-1}
          className={`outline-none w-full sm:my-auto max-w-3xl ${isPassageStepShown ? 'wide:max-w-6xl' : ''} overflow-clip shadow-2xl border-current/15 ${cardShapeClass} ${theme.pageBgClass}`}
        >
          {shownPhase === 'intro' ? (
            <MissionIntro
              mission={mission}
              stepCount={steps.length}
              tier={tier}
              onChangeTier={onChangeTier}
              ladder={ladder}
              gender={gender}
              theme={theme}
              lessonOffer={lessonOffer}
              onOpenLesson={() => setPhase('lesson')}
              onStart={() => setPhase(startPhase)}
              onClose={onClose}
            />
          ) : shownPhase === 'lesson' ? (
            lesson ? (
              <MiniLesson
                lesson={lesson}
                seed={`${mission.id}-${shuffleSalt}`}
                theme={theme}
                onSpeakEnglish={onSpeakEnglish}
                readsAloud={readsQuestionsAloud}
                readsHebrewAloud={readsHebrewAloud}
                isFirstRun={isShortRun}
                doneLabel="יאללה לתרגול! 🚀"
                onDone={() => setPhase('steps')}
                onSkip={() => {
                  trackEvent('mini_lesson_skipped');
                  setPhase('steps');
                }}
                onClose={onClose}
                closeLabel="יציאה מהמשימה"
              />
            ) : (
              <div className="flex items-center justify-center py-24" role="status" aria-label="טוען את השיעור…">
                <div className="w-10 h-10 rounded-full border-4 border-current/25 border-t-current animate-spin" />
              </div>
            )
          ) : isLessonReviewOpen && lesson ? (
            <MiniLesson
              lesson={lesson}
              seed={`${mission.id}-${shuffleSalt}`}
              theme={theme}
              onSpeakEnglish={onSpeakEnglish}
              doneLabel="חזרה לשאלה ↩"
              isReview
              onDone={() => setIsLessonReviewOpen(false)}
              onClose={() => setIsLessonReviewOpen(false)}
              closeLabel="סגירת השיעור"
            />
          ) : (
            <>
              {/* Top Mission HUD Bar: exit, the trail progress and the combo flame */}
              <div className={`relative z-20 px-3.5 sm:px-5 py-2 ${theme.hudBgClass} flex items-center gap-2.5`}>
                <button
                  type="button"
                  onClick={onClose}
                  className={`min-w-11 min-h-11 flex items-center justify-center rounded-xl shrink-0 ${theme.secondaryBtnClass}`}
                  aria-label="יציאה מהמשימה"
                >
                  <X className="w-4 h-4" />
                </button>
                <TrailProgress
                  stepCount={steps.length}
                  currentStepIdx={currentStepIdx}
                  isCurrentStepCompleted={stepCompleted}
                  combo={combo}
                />
                {lesson && !stepCompleted && (
                  <button
                    type="button"
                    onClick={() => {
                      // Like "try again": the wrong-answer sheet closes, and the learner comes back to retry
                      cancelListening();
                      session.setFeedback(null);
                      setIsLessonReviewOpen(true);
                    }}
                    className={`min-w-11 min-h-11 flex items-center justify-center rounded-xl shrink-0 ${theme.secondaryBtnClass}`}
                    aria-label="השיעור הקצר"
                    title="השיעור הקצר"
                  >
                    <BookOpen className="w-4 h-4" />
                  </button>
                )}
                <HintPopover
                  hintHe={attemptedCurrentStep && currentStep.hintAfterWrongHe ? currentStep.hintAfterWrongHe : currentStep.hintHe}
                  isOpen={showHint}
                  onToggle={(isOpen) => {
                    if (isOpen && !showHint) trackEvent('hint_used');
                    setShowHint(isOpen);
                  }}
                  theme={theme}
                  readsAloud={readsHebrewAloud}
                  translationsLeft={hasWordHelp ? wordReveal.left : undefined}
                />
              </div>

              {/* Main Exercise Body */}
              {/* Wide screens, a step with a passage: the passage on one side, the question on the other */}
              <div className={`px-3 py-3 sm:p-6 md:p-8 ${STEP_BODY_SPACING_CLASS} ${hasPassage ? PASSAGE_STEP_WIDE_CLASS : ''}`}>
                {/* Step badge & the one-line instruction; the instruction leaves room at its end for
                    the companion peeking over the card's corner */}
                <div className="space-y-1 wide:col-span-2">
                  <span className={`inline-block px-3 py-0.5 rounded-full text-xs font-extrabold ${theme.badgeClass}`}>
                    {currentStep.badgeLabelHe}
                  </span>
                  <InstructionLine text={currentStep.promptHe} className="pe-16" />
                </div>

                {/* A story / unseen passage (phones: on its own screen before the question) */}
                {currentStep.contextPassageEn && (
                  <StoryPassage
                    artSrc={getStepStoryArt(mission, currentStep)}
                    passageEn={currentStep.contextPassageEn}
                    passageHe={currentStep.contextPassageHe}
                    canRevealHebrew={tier === 'explorer'}
                    isReading={isReadingPassage}
                    onDoneReading={() => showPassageScreen(false)}
                    theme={theme}
                    onSpeakEnglish={onSpeakEnglish}
                  />
                )}

                {/* Wide screens: room between the passage and the card for the peeking companion */}
                {hasPassage && <div className="hidden sm:block wide:hidden h-8" aria-hidden="true" />}

                <div className={STEP_BODY_SPACING_CLASS}>
                {/* Wide screens, passage beside the question: room above the card for the peeking companion */}
                {hasPassage && <div className="hidden wide:block h-8" aria-hidden="true" />}

                {/* The question card (or the voice studio card), with the companion peeking over its corner */}
                <div className={`relative ${questionPartClass}`}>
                  <div
                    key={currentStepIdx}
                    className="absolute bottom-full end-4 overflow-hidden pointer-events-none"
                    style={{ width: PEEK_COMPANION_SIZE, height: Math.round(PEEK_COMPANION_SIZE * PEEK_VISIBLE_SHARE) }}
                  >
                    <div
                      className={`transition-transform duration-300 ${
                        peekPose ? 'animate-companion-peek' : 'translate-y-full'
                      }`}
                    >
                      <Companion theme={theme} pose={peekPose ?? 'idle'} size={PEEK_COMPANION_SIZE} hasShadow={false} />
                    </div>
                  </div>
                  {currentStep.soundTiles ? (
                    <SoundTiles
                      tiles={currentStep.soundTiles}
                      word={currentStep.soundTiles.join('')}
                      canSlide={Boolean(currentStep.canSlide)}
                      onSpeakEnglish={onSpeakEnglish}
                      theme={theme}
                    />
                  ) : questionCard ? (
                    <QuestionBubble
                      content={questionCard}
                      readAloudText={getCardReadAloudText(currentStep)}
                      theme={theme}
                      onSpeakEnglish={onSpeakEnglish}
                    />
                  ) : (
                    currentStep.type === 'voice-speak' &&
                    currentStep.speakTargetEn && (
                      <VoiceSpeakDrill
                        targetEn={currentStep.speakTargetEn}
                        targetHe={currentStep.speakTargetHe}
                        canHearTargetHe
                        speechEval={speechEval}
                        isListening={speech.isListening}
                        isStarting={speech.isStarting}
                        isCompleted={stepCompleted}
                        gender={gender}
                        theme={theme}
                        onSpeakEnglish={onSpeakEnglish}
                        onStartListening={handleStartSpeechRecognition}
                        onSkip={() => {
                          trackEvent('voice_step_skipped');
                          registerSkippedStep(getVoiceSkippedHe(gender));
                        }}
                        hideText={currentStep.hideText}
                        micState={getVoiceMicState({ showsIntro: micIntro.showsIntro, isRefused: isMicRefused || micIntro.isDenied })}
                        onMicBlockedShown={() => {
                          muteVoiceForSession();
                          trackEvent('mic_denied');
                        }}
                        onSkipBlocked={() => {
                          trackEvent('voice_step_skipped');
                          registerSkippedStep(MIC_BLOCKED_SKIPPED_HE);
                        }}
                      />
                    )
                  )}
                </div>

                {/* DRILL TYPE 1, 4, 5: MULTIPLE CHOICE OPTIONS */}
                {currentStep.options && (
                  <div className={questionPartClass}>
                    <MultipleChoiceOptions
                      options={currentStep.options}
                      selectedIdx={selectedOptionIdx}
                      onSelect={handleSelectOption}
                      theme={theme}
                      onSpeakEnglish={onSpeakEnglish}
                    />
                  </div>
                )}

                {/* Phones: back to a passage step's passage, to read it again */}
                {hasPassage && !isReadingPassage && (
                  <div className="sm:hidden flex justify-center">
                    <button
                      type="button"
                      onClick={() => showPassageScreen(true)}
                      className={`min-h-11 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 ${theme.secondaryBtnClass}`}
                    >
                      <BookOpen className="w-4 h-4" aria-hidden="true" />
                      <span>חזרה לקטע</span>
                    </button>
                  </div>
                )}

                {/* Grade 1 blending (the letters' names are said) and Master's word spelling (from the Hebrew): letter magnets */}
                {(currentStep.type === 'blend-build' || currentStep.type === 'word-spell') &&
                  currentStep.letterTiles && currentStep.targetSentenceEn && (
                  <SpellingMagnetDrill
                    targetEn={currentStep.targetSentenceEn}
                    letterTiles={currentStep.letterTiles}
                    slots={letterSlots}
                    isCompleted={stepCompleted}
                    onChangeSlots={(next) => {
                      if (!stepCompleted) setLetterSlots(next);
                    }}
                    onReset={() => setLetterSlots([])}
                    onCheck={handleCheckWord}
                    listenEn={currentStep.targetSentenceEn}
                    listenRate={0.7}
                    onSpeakEnglish={onSpeakEnglish}
                    speaksLetters={currentStep.type === 'blend-build'}
                    hasListenButton={currentStep.type === 'word-spell'}
                    theme={theme}
                  />
                )}

                {/* DRILL TYPE 2: SENTENCE MAGNET BUILDER */}
                {currentStep.type === 'sentence-builder' && currentStep.scrambledWords && (
                  <SentenceBuilderDrill
                    scrambledWords={currentStep.scrambledWords}
                    selectedIndices={selectedWordIndices}
                    isCompleted={stepCompleted}
                    onChangeOrder={handleWordOrderChange}
                    onReset={() => session.setWordIndices([])}
                    onCheck={handleCheckSentence}
                    theme={theme}
                    onSpeakEnglish={readsHebrewAloud ? (text, rate) => onSpeakEnglish(text, rate) : undefined}
                    wordHelp={
                      hasWordHelp
                        ? {
                            isActive: showHint,
                            canReveal: wordReveal.canReveal,
                            revealedGlossFor: wordReveal.revealedGlossFor,
                            onReveal: handleRevealWord,
                          }
                        : undefined
                    }
                  />
                )}
                </div>

                {/* Room to scroll everything up above the feedback sheet */}
                {feedbackHe && <div className="h-[55dvh] wide:col-span-2" aria-hidden="true" />}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Instant Hebrew feedback sheet + next step button. Outside the overlay: its backdrop
          blur would make the sheet's fixed position scroll with the drill. */}
      {isInSteps && !isLessonReviewOpen && feedbackHe && (
        <FeedbackSheet
          isCorrect={feedbackHe.isCorrect}
          text={feedbackHe.text}
          showNext={stepCompleted}
          nextLabel={currentStepIdx + 1 < steps.length ? 'לשלב הבא' : 'סיום משימה וקבלת פרסים 🏆'}
          onNext={handleNextStep}
          onTryAgain={() => {
            session.setFeedback(null);
            // A step with a fuller hint shows it when the learner comes back to retry
            if (currentStep.hintAfterWrongHe) setShowHint(true);
          }}
          tryAgainLabel={isGirl ? 'נסי שוב' : 'נסה שוב'}
          xpGain={feedbackHe.xpGain}
          theme={theme}
        />
      )}
    </div>
    </ModalPortal>
  );
};
