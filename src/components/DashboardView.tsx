import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EmojiIcon } from './art/EmojiIcon';
import {
  AuthUserSummary,
  CloudSyncStatus,
  GradeId,
  LearnerProfile,
  PlacementResult,
  ProficiencyTier,
  SUPPORTED_GRADES,
} from '../types/learner';
import { TIER_CONFIG } from '../themes/themeRegistry';
import { DEFAULT_VOICE_PREFERENCE } from '../utils/ttsVoice';
import { DEFAULT_SPEECH_RATE, getTtsService } from '../services/tts';
import { playsHebrewAloud, type SpokenPart } from '../data/hebrewAudio';
import { toSpeakableText } from '../services/tts/ttsText';
import type { GradeCurriculumPack, MissionNode } from '../data/curriculum';
import { getLoadedGrade, gradesInMissionIds } from '../data/curriculum/loader';
import { useGradeCurricula } from '../hooks/useGradeCurricula';
import { countCompletedMissions, getSuggestedMission } from '../data/milestones';
import { DAILY_STOP_MISSIONS, getVictoryNextStep, VictoryNextStep } from '../data/victoryNextStep';
import { REWARD_SHOP_ITEMS, RewardShopItem } from '../data/rewardShop';
import { DailyQuestDefinition, getDailyQuests } from '../data/dailyQuests';
import { MYSTERY_BOX_TIER_BY_ID, rollMysteryBox } from '../data/mysteryBox';
import { getHomeGreetingHe, getMapPeek, getQuestRings, getReadyQuestCount } from '../data/homeBase';
import { MissionMap } from './MissionMap';

import { DailyQuestsCard } from './DailyQuestsCard';

import { AuthModal } from './AuthModal';

import { applyPlacementToProfile, gradeIdToNumber } from '../data/placementTest';
import type { WordDeck } from '../data/wordDecks/types';
import { rollMissionSurprise } from '../data/victorySurprise';
import { applyVocabPracticeReward, getTodayCounters, levelForXp, recordDailyActivity, settleEarlierDayQuests } from '../data/progressRewards';
import { STREAK_SHIELD_ITEM_ID, addStreakShield, getCurrentStreak, getStreakShieldsLeft } from '../data/streak';
import { toLocalDateStr } from '../utils/dates';

/** Learners who may not read yet: each question is read aloud when it opens */
const EARLY_READER_GRADES: GradeId[] = ['grade-1', 'grade-2', 'grade-3'];
import { countMasteredWords } from '../data/progressReport';
import { ExamPrepHub } from './examPrep/ExamPrepHub';
import { ExamModalShell } from './examPrep/ExamModalShell';
import { WordListsHub } from './wordLists/WordListsHub';
import { RoomHub } from './room/RoomHub';
import { FriendsHub } from './friends/FriendsHub';
import { ProgressReportHub } from './progressReport/ProgressReportHub';
import { StickerBackground } from './room/StickerBackground';
import { getBackgroundSticker } from '../data/stickers';
import { useStickerImages } from '../hooks/useStickerImages';
import { RoomRewardItem, getNextRoomReward, getRoomRewardForMission } from '../data/roomRewards';
import { preloadCompanion } from './companion/Companion';
import { DiamondFlightLayer } from './hud/DiamondFlightLayer';
import { HomeHud } from './home/HomeHud';
import { HomeHero } from './home/HomeHero';
import { HomeCardSlot } from './home/HomeCardSlot';
import { ComebackCard } from './home/ComebackCard';
import { QuestRings } from './home/QuestRings';
import { MapPeek } from './home/MapPeek';
import { NewPackCard } from './home/NewPackCard';
import { ParentNoticeCard } from './home/ParentNoticeCard';
import { ParentNudgeCard } from './home/ParentNudgeCard';
import { WelcomeBackCard } from './home/WelcomeBackCard';
import { TomorrowChestCard } from './home/TomorrowChestCard';
import { isTomorrowChestWaiting } from '../data/welcomeBack';
import type { MissionResult } from './MissionRunner';
import { QuickReviewCard } from './home/QuickReviewCard';
import { WordListsDiscoveryCard } from './home/WordListsDiscoveryCard';
import { getQuickReviewWords, recordMissedWords } from '../data/missedWords';
import type { MissedWord } from '../types/learner';
import { HomeTipCard } from './home/HomeTipCard';
import { PlacementCard } from './home/PlacementCard';
import { WeekOneCard } from './home/WeekOneCard';
import { getPointerHintText } from '../data/pointerHints';
import { usePointerHint } from '../hooks/usePointerHint';
import { PointerBubble } from './home/PointerBubble';
import { readSeenPacks, rememberSeenPack } from './home/seenPacks';
import { getNewPackOffer } from '../data/contentPacks';
import { StatsSheet } from './home/StatsSheet';
import { FeedbackCard } from './settings/FeedbackCard';
import { BookOpen, Home, Map as MapIcon, Settings, ShoppingBag } from 'lucide-react';
import { lazyNamed } from '../utils/lazyNamed';
import { useEntitlement, useProAccess } from '../hooks/useProAccess';
import { getProWeekState } from '../data/proWeek';
import { ProWeekCard } from './pro/ProWeekCards';
import { StreakRewardCard } from './home/StreakRewardCard';
import { AppShareCard } from './home/AppShareCard';
import { getPackAccess, getPlayableUnits, hasFinishedFreeMissions, hasFullAccess, resolveLearnerTheme } from '../data/proGate';
import { ProUpsellContext, type ProUpsellFocus } from './pro/proUpsellContext';
import { ParentInfoSheet } from './pro/ParentInfoSheet';
import { FreeMissionsDoneCard } from './pro/FreeMissionsDoneCard';
import { ScreenLoading } from './ScreenLoading';
import { ReminderAskScreen } from './home/ReminderAskScreen';
import type { LoginReminderAsk } from '../hooks/useLoginReminderAsk';
import { trackEvent, trackMissionFinish, trackMissionSignal } from '../services/analytics';
import { useTrackFeature } from '../hooks/useTrackFeature';
import { FIRST_TIER_CLEAR_DIAMONDS, getMissionLadder, recordTierStars } from '../data/tierProgress';

const MissionRunner = lazyNamed(() => import('./MissionRunner'), 'MissionRunner');
const VocabularyVaultModal = lazyNamed(() => import('./VocabularyVaultModal'), 'VocabularyVaultModal');
const WordDeckSession = lazyNamed(() => import('./wordDecks/WordDeckSession'), 'WordDeckSession');
const QuickReviewSession = lazyNamed(() => import('./quickReview/QuickReviewSession'), 'QuickReviewSession');
const RewardShopModal = lazyNamed(() => import('./RewardShopModal'), 'RewardShopModal');
const PlacementTest = lazyNamed(() => import('./PlacementTest'), 'PlacementTest');
const ProfileTour = lazyNamed(() => import('./tutorial/ProfileTour'), 'ProfileTour');

interface DashboardViewProps {
  profile: LearnerProfile;
  authUser: AuthUserSummary | null;
  syncStatus: CloudSyncStatus;
  onUpdateProfile: (updated: LearnerProfile) => void;
  /** Sends the waiting cloud save now, not after its short wait (a finished mission, word practice or exam day) */
  onSaveNow?: () => void;
  onEditOnboarding: () => void;
  /** Signs out after the waiting cloud save (App) */
  onSignOut: () => Promise<void>;
  /** A friend code from an invite link, waiting for the Friends Hub */
  pendingInviteCode: string | null;
  onInviteHandled: () => void;
  /**
   * First launch, grades 3 and up: given, the learner's suggested mission opens by itself (tier
   * already chosen), and this is called once when they close it (`isFinished`: it was completed).
   */
  onFirstMissionDone?: (isFinished: boolean) => void;
  /** The learner's first mission ever was won outside the onboarding mission: App shows the first win */
  onFirstEverWin?: () => void;
  /** The reminder ask of this login (hooks/useLoginReminderAsk.ts): shown here once nothing else is in front */
  loginReminderAsk?: LoginReminderAsk;
  /**
   * The first win's "next mission" button: given, the suggested mission opens by itself with its intro
   * (tier choice), as after any victory's next mission, and this is called once so App forgets it.
   */
  onNextMissionOpened?: () => void;
  /** The settings' placement button: given, the placement test opens by itself, and this is called once */
  onPlacementOpened?: () => void;
}

type HomeSheet = 'stats' | 'quests' | 'feedback';

const ROOM_TOAST_MS = 6000;

/** Completed daily quests whose reward is not yet claimed (today's counters only). */
function readyQuestCountForNudge(profile: LearnerProfile, todayStr: string): number {
  const { counters, claimedQuestIds } = getTodayCounters(profile, todayStr);
  return getReadyQuestCount(getQuestRings(getDailyQuests(profile, todayStr), counters, claimedQuestIds));
}
/** The size the mission runner first shows the companion at (the peek over the question card) */
const COMPANION_PRELOAD_SIZE = 64;

/**
 * Loads the learner's grade (and the grades they have progress in, for the mastered-words count)
 * before the home screen opens; once the learner's own grade is there the screen stays up while
 * other grades load.
 */
export const DashboardView: React.FC<DashboardViewProps> = (props) => {
  const { profile } = props;
  const gradeId = SUPPORTED_GRADES.some((g) => g.id === profile.gradeId) ? profile.gradeId : 'grade-7';
  const gradeIds = [gradeId, ...gradesInMissionIds(Object.keys(profile.missionProgress || {}))];
  const { status, retry } = useGradeCurricula(gradeIds);
  const gradeCurriculum = getLoadedGrade(gradeId);

  if (gradeCurriculum) return <LoadedDashboardView {...props} gradeCurriculum={gradeCurriculum} />;
  if (status === 'error') {
    return (
      <div role="alert" className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="font-bold">לא הצלחנו לטעון את השיעורים. בדקו את החיבור ונסו שוב.</p>
        <button type="button" className="px-4 py-2 rounded-xl font-bold bg-purple-600 text-white" onClick={retry}>
          נסו שוב
        </button>
      </div>
    );
  }
  return <ScreenLoading />;
};

interface LoadedDashboardViewProps extends DashboardViewProps {
  gradeCurriculum: GradeCurriculumPack;
}

const LoadedDashboardView: React.FC<LoadedDashboardViewProps> = ({
  gradeCurriculum,
  profile,
  authUser,
  syncStatus,
  onUpdateProfile,
  onSaveNow,
  onEditOnboarding,
  onSignOut,
  pendingInviteCode,
  onInviteHandled,
  onFirstMissionDone,
  onFirstEverWin,
  loginReminderAsk,
  onNextMissionOpened,
  onPlacementOpened,
}) => {
  const [activePracticeMission, setActivePracticeMission] =
    useState<MissionNode | null>(null);
  const [isVocabVaultOpen, setIsVocabVaultOpen] = useState(false);
  // A Ministry deck session replaces the Vault while it runs, and goes back to it when it ends
  const [deckRun, setDeckRun] = useState<{ deck: WordDeck; runId: number } | null>(null);
  const [quickReviewRun, setQuickReviewRun] = useState<{ words: MissedWord[]; runId: number } | null>(null);
  // At most one optional home card per visit (data/homeCards.ts); coming back from a mission starts a new visit
  const [homeVisit, setHomeVisit] = useState(0);
  const wasInMissionRef = useRef(false);
  useEffect(() => {
    if (wasInMissionRef.current && !activePracticeMission) setHomeVisit((visit) => visit + 1);
    wasInMissionRef.current = activePracticeMission !== null;
  }, [activePracticeMission]);
  const [isRewardShopOpen, setIsRewardShopOpen] = useState(false);
  useTrackFeature('feature_shop', isRewardShopOpen);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isPlacementOpen, setIsPlacementOpen] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [roomRewardToast, setRoomRewardToast] = useState<RoomRewardItem | null>(null);
  const [isRoomOpen, setIsRoomOpen] = useState(false);
  useTrackFeature('feature_room', isRoomOpen);
  const [openSheet, setOpenSheet] = useState<HomeSheet | null>(null);
  const [seenPackIds, setSeenPackIds] = useState<string[]>(() => readSeenPacks());
  const [mapFocus, setMapFocus] = useState<{ missionId: string; requestId: number } | null>(null);

  useEffect(() => {
    if (!roomRewardToast) return;
    const timer = window.setTimeout(() => setRoomRewardToast(null), ROOM_TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [roomRewardToast]);

  // Nudge: a daily-quest reward is waiting (shown on arrival and whenever the count rises)
  const [isQuestNudgeOpen, setIsQuestNudgeOpen] = useState(false);
  const lastNudgedReadyCountRef = useRef(0);
  const nudgeReadyCount = readyQuestCountForNudge(profile, toLocalDateStr(new Date()));
  useEffect(() => {
    if (nudgeReadyCount > lastNudgedReadyCountRef.current) setIsQuestNudgeOpen(true);
    lastNudgedReadyCountRef.current = nudgeReadyCount;
    if (nudgeReadyCount === 0) setIsQuestNudgeOpen(false);
  }, [nudgeReadyCount]);
  useEffect(() => {
    if (!isQuestNudgeOpen) return;
    const timer = window.setTimeout(() => setIsQuestNudgeOpen(false), ROOM_TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [isQuestNudgeOpen]);

  const proAccess = useProAccess();
  // A free Pro week a parent started: a calm line on home while it runs, one note when it ends
  const proWeek = getProWeekState(useEntitlement(authUser && !authUser.isAnonymous ? authUser.uid : undefined), Date.now());
  const [upsellFocus, setUpsellFocus] = useState<ProUpsellFocus | null>(null);
  const theme = resolveLearnerTheme(profile.themeId, profile.companionId, proAccess);

  // One-time pointers on Play, the shop and the room (onboarding audit step 7), only while nothing covers home
  const isNothingOpen =
    !activePracticeMission && !isVocabVaultOpen && !deckRun && !quickReviewRun && !isRewardShopOpen && !isAuthModalOpen &&
    !isPlacementOpen && !isTourOpen && !roomRewardToast && !isRoomOpen;
  // This login's reminder ask waits for the home screen: never over a mission, the shop or a toast
  const isReminderAskInFront = Boolean(loginReminderAsk?.isDue) && isNothingOpen;
  const isHomeInFront = isNothingOpen && !openSheet && !isQuestNudgeOpen && !upsellFocus && !isReminderAskInFront;
  const pointer = usePointerHint({ profile, uid: authUser?.uid ?? null, isHomeInFront, visitKey: homeVisit });
  const pointerFor = (id: 'play' | 'shop' | 'room', side: 'above' | 'below', align: 'start' | 'center' | 'end') =>
    pointer.hintId === id ? (
      <PointerBubble textHe={getPointerHintText(id)} side={side} align={align} theme={theme} onClose={pointer.close} />
    ) : null;

  // The companion's idle pose is the first one a mission shows (Feature 25).
  useEffect(() => {
    preloadCompanion(theme, ['idle'], COMPANION_PRELOAD_SIZE);
  }, [theme]);
  const activeAvatarEmoji = profile.equippedAvatarEmoji || theme.companion.avatarEmoji;
  useStickerImages();
  const backgroundSticker = getBackgroundSticker(profile);
  const currentGradeMeta =
    SUPPORTED_GRADES.find((g) => g.id === profile.gradeId) || SUPPORTED_GRADES[6];

  const totalGradeStarsPossible =
    gradeCurriculum.units.reduce((acc, u) => acc + u.missions.length * 3, 0) || 36;
  // The Play button never points at a Pro mission
  const { mission: todaysMission, bossGate: todaysBossGate } = getSuggestedMission(
    getPlayableUnits(gradeCurriculum.units, proAccess),
    profile.missionProgress || {}
  );
  const isFreeMissionsDone = hasFinishedFreeMissions(gradeCurriculum.units, profile.missionProgress || {}, proAccess);
  const missionsCompletedCount = countCompletedMissions(profile.missionProgress || {});
  const masteredWordCount = countMasteredWords(profile.missionProgress || {}, profile.deckWordMastery);
  const activeTier = TIER_CONFIG[profile.preferredTier];

  const calculatedXp = Math.round(todaysMission.baseXp * activeTier.xpMultiplier);
  const calculatedDiamonds = todaysMission.baseDiamonds + activeTier.diamondBonus;

  const todayStr = toLocalDateStr(new Date());
  const quickReviewWords = getQuickReviewWords(profile.missedWords, profile.quickReviewDoneOn, todayStr);
  // Counters from an earlier day (a tab left open past midnight) count as zero
  const { counters: dailyCounters, claimedQuestIds } = getTodayCounters(profile, todayStr);
  const currentStreak = getCurrentStreak(profile, todayStr);
  const dailyQuests = getDailyQuests(profile, todayStr);
  const questRings = getQuestRings(dailyQuests, dailyCounters, claimedQuestIds);
  const mapPeek = getMapPeek(gradeCurriculum.units, profile.missionProgress || {});
  const newPackOffer = getNewPackOffer(gradeCurriculum.units, todayStr, seenPackIds);
  const isNewPackProLocked = newPackOffer !== null && getPackAccess(newPackOffer.pack.id) === 'pro' && !hasFullAccess(proAccess);
  const isDailyGoalDone = dailyCounters.missionsCompletedToday >= DAILY_STOP_MISSIONS;
  const greetingHe = getHomeGreetingHe({
    gender: profile.gender,
    name: profile.name,
    bossGate: todaysBossGate,
    missionsToday: dailyCounters.missionsCompletedToday,
    isFirstMission: missionsCompletedCount === 0,
    isDailyGoalDone,
  });

  // Read-aloud: a rendered clip, the online voice or the device voice (services/tts)
  const speakEnglish = (text: string, rate = DEFAULT_SPEECH_RATE) => {
    void getTtsService().speak(text, { rate, voice: DEFAULT_VOICE_PREFERENCE });
  };

  // Word chips tapped quickly are read one after another instead of cutting each other off
  const queueEnglish = (text: string, rate = DEFAULT_SPEECH_RATE) => {
    getTtsService().enqueue(text, { rate, voice: DEFAULT_VOICE_PREFERENCE, shouldTrimSilence: true });
  };

  // Grades 1–2: Hebrew and English one after another, e.g. the instruction then the question (Feature 47)
  const speakParts = (parts: SpokenPart[]) => {
    const voice = DEFAULT_VOICE_PREFERENCE;
    void getTtsService().speakSequence(
      parts.map((part) => ({ text: toSpeakableText(part.text), options: { lang: part.lang, rate: part.rate, voice } })),
    );
  };

  // A mission started from the map's sheet already has its tier, so its intro is skipped
  const [isMissionFromMap, setIsMissionFromMap] = useState(false);
  const [wordListsOpenTrigger, setWordListsOpenTrigger] = useState<{ kind: 'card' | 'import'; requestId: number } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('open') !== 'word-lists') return;
    setWordListsOpenTrigger({ kind: 'import', requestId: Date.now() });
    params.delete('open');
    const search = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`);
  }, []);
  // A new run id remounts the runner, so a next mission (even the same one) starts fresh
  const [missionRunId, setMissionRunId] = useState(0);
  const isFirstMissionRunRef = useRef(false);
  // The mission that opens by itself on first launch: a grade 1–3 letters mission is cut short (data/firstMission.ts)
  const [isFirstLaunchRun, setIsFirstLaunchRun] = useState(false);
  const handleLaunchMission = (mission: MissionNode, isFromMap = false, isFirstLaunch = false) => {
    setIsMissionFromMap(isFromMap);
    setIsFirstLaunchRun(isFirstLaunch);
    setActivePracticeMission(mission);
    setMissionRunId((id) => id + 1);
    isMissionFinishedRef.current = false;
    // A learner with no finished mission yet: their first mission (onboarding drop-off)
    isFirstMissionRunRef.current = missionsCompletedCount === 0;
    trackEvent('mission_start');
    if (isFirstMissionRunRef.current) trackEvent('first_mission_start');
    trackMissionSignal(mission.id, profile.preferredTier, 'start');
  };
  // Closing a mission before it finished counts as an abandon (where learners get stuck)
  const isMissionFinishedRef = useRef(false);
  const handleCloseMission = () => {
    // Escape on the victory screen leaves it like its home button
    if (pendingVictoryRef.current) {
      handleLeaveVictory();
      return;
    }
    const wasFinished = isMissionFinishedRef.current;
    if (!wasFinished) {
      trackEvent('mission_abandon');
      if (isFirstMissionRunRef.current) trackEvent('first_mission_abandon');
      if (activePracticeMission) trackMissionSignal(activePracticeMission.id, profile.preferredTier, 'abandon');
    }
    isMissionFinishedRef.current = true;
    setActivePracticeMission(null);
    reportFirstMission(wasFinished);
  };

  // The first mission of a new learner (grades 3+) reports once, so App can show the first win
  const reportFirstMission = (isFinished: boolean) => {
    if (!isFirstMissionPendingRef.current) return;
    isFirstMissionPendingRef.current = false;
    onFirstMissionDone?.(isFinished);
  };

  // First launch: the suggested mission opens before the first paint, so the home screen never flashes
  const isFirstMissionPendingRef = useRef(Boolean(onFirstMissionDone));
  const hasAutoLaunchedRef = useRef(false);
  useLayoutEffect(() => {
    if (hasAutoLaunchedRef.current) return;
    if (isFirstMissionPendingRef.current) {
      hasAutoLaunchedRef.current = true;
      handleLaunchMission(todaysMission, true, true);
    } else if (onNextMissionOpened) {
      hasAutoLaunchedRef.current = true;
      handleLaunchMission(todaysMission);
      onNextMissionOpened();
    } else if (onPlacementOpened) {
      hasAutoLaunchedRef.current = true;
      setIsPlacementOpen(true);
      onPlacementOpened();
    }
    // Once, on the first render of this screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The victory screen's next step: the next mission, or a kind "done for today" (data/victoryNextStep.ts)
  const getMissionNextStep = (missionId: string, starsEarned: number): VictoryNextStep => {
    const progress = profile.missionProgress || {};
    return getVictoryNextStep({
      units: getPlayableUnits(gradeCurriculum.units, proAccess),
      progressAfter: { ...progress, [missionId]: Math.max(progress[missionId] || 0, starsEarned) },
      missionsTodayAfter: dailyCounters.missionsCompletedToday + 1,
      isFirstMission: isFirstMissionPendingRef.current,
      isTomorrowChestWaiting: isTomorrowChestWaiting(profile, todayStr),
    });
  };

  // What the victory screen's buttons still do after the result was saved: the room-item toast, and the
  // first-win celebration when this was the learner's first mission ever
  const pendingVictoryRef = useRef<{ roomReward: RoomRewardItem | null; isFirstEverWin: boolean } | null>(null);

  // Saves a finished mission as its victory screen opens (a reload there keeps it)
  const handleCompleteMission = (result: MissionResult) => {
    isMissionFinishedRef.current = true;
    trackMissionFinish(result.tier, result.starsEarned);
    const legacyLadder = getMissionLadder(profile, result.missionId);
    const { tierStars, isFirstClear } = recordTierStars(
      // A mission played before tiers were tracked keeps its old stars on the preferred tier
      {
        ...profile.missionTierStars,
        [result.missionId]: profile.missionTierStars?.[result.missionId] ?? legacyLadder,
      },
      result.missionId,
      result.tier,
      result.starsEarned
    );
    const firstClearDiamonds = isFirstClear ? FIRST_TIER_CLEAR_DIAMONDS[result.tier] : 0;
    const prevStarsForMission = profile.missionProgress?.[result.missionId] || 0;
    const updatedMissionStars = Math.max(prevStarsForMission, result.starsEarned);
    const starDelta = Math.max(0, updatedMissionStars - prevStarsForMission);
    const missionTodayStr = toLocalDateStr(new Date());

    const withActivity = recordDailyActivity(
      profile,
      {
        missions: 1,
        // A skipped voice step earns no voice-word credit
        voiceWords: result.isVoiceSkipped ? 0 : 1,
        threeStarMissions: result.isFullReward && result.starsEarned === 3 ? 1 : 0,
        kind: 'map-mission',
      },
      missionTodayStr
    );
    const surpriseDiamonds = result.surpriseDiamonds ?? 0;
    const counters = surpriseDiamonds > 0
      ? { ...withActivity.dailyCounters, surprisesToday: (withActivity.dailyCounters.surprisesToday ?? 0) + 1 }
      : withActivity.dailyCounters;
    const newXp = withActivity.stats.xp + result.xpEarned;
    const roomReward = getRoomRewardForMission(profile, result.missionId, result.starsEarned);
    const missedWords = recordMissedWords(profile.missedWords, result.missedWords ?? [], missionTodayStr);

    onUpdateProfile({
      ...withActivity,
      dailyCounters: counters,
      unlockedRewardIds: roomReward
        ? [...(profile.unlockedRewardIds || []), roomReward.id]
        : profile.unlockedRewardIds,
      missionProgress: {
        ...(profile.missionProgress || {}),
        [result.missionId]: updatedMissionStars,
      },
      missionTierStars: tierStars,
      ...(missedWords ? { missedWords } : {}),
      ...(result.isFullReward
        ? { missionRewardDates: { ...(profile.missionRewardDates || {}), [result.missionId]: missionTodayStr } }
        : {}),
      stats: {
        ...withActivity.stats,
        xp: newXp,
        level: levelForXp(newXp, withActivity.stats.level),
        stars: profile.stats.stars + starDelta,
        maxPossibleStars: totalGradeStarsPossible,
        diamonds: withActivity.stats.diamonds + result.diamondsEarned + surpriseDiamonds + firstClearDiamonds,
        wordsMastered: profile.stats.wordsMastered + result.wordsLearnedCount,
        missionsCompleted: profile.stats.missionsCompleted + 1,
      },
    });
    // The victory screen may be the last thing seen before a reload or a closed app
    onSaveNow?.();

    pendingVictoryRef.current = { roomReward, isFirstEverWin: profile.stats.missionsCompleted === 0 };
  };

  // A victory button (or Escape there): the result is already saved, so this only moves on
  const handleLeaveVictory = (nextMission?: MissionNode) => {
    const pending = pendingVictoryRef.current;
    pendingVictoryRef.current = null;
    // A learner who left the onboarding mission still gets the celebration (and its parent share) after
    // the first mission they finish. It has its own "next mission" button, so it replaces either way out.
    // The onboarding mission itself reports through onFirstMissionDone instead.
    if (pending?.isFirstEverWin && onFirstEverWin && !isFirstMissionPendingRef.current) {
      setActivePracticeMission(null);
      onFirstEverWin();
      return;
    }
    if (nextMission) {
      // The room item waits in the room (its dock dot); the toast would only flash behind the mission
      handleLaunchMission(nextMission);
    } else {
      setActivePracticeMission(null);
      if (pending?.roomReward) setRoomRewardToast(pending.roomReward);
    }
    reportFirstMission(true);
  };

  /** Rewards a word said in the Vault, once per word per day; false when it earned nothing. */
  const startDeckSession = (deck: WordDeck) => {
    setIsVocabVaultOpen(false);
    setDeckRun({ deck, runId: Date.now() });
  };

  const closeDeckSession = () => {
    setDeckRun(null);
    setIsVocabVaultOpen(true);
  };

  const handleEarnVocabReward = (wordEn: string, xpBonus: number, diamondBonus: number): boolean => {
    const result = applyVocabPracticeReward(profile, wordEn, xpBonus, diamondBonus, toLocalDateStr(new Date()));
    if (result.isRewarded) onUpdateProfile(result.profile);
    return result.isRewarded;
  };

  const handleClaimDailyQuest = (quest: DailyQuestDefinition) => {
    const todayStr = toLocalDateStr(new Date());
    // A button from before midnight: the last day's uncollected quests (this one too) are paid instead
    const settled = settleEarlierDayQuests(profile, todayStr);
    if (settled.profile !== profile) {
      onUpdateProfile(settled.profile);
      return;
    }
    const today = getTodayCounters(profile, todayStr);
    if (today.claimedQuestIds.includes(quest.id)) return;
    if (quest.getCurrentCount(today.counters) < quest.targetCount) return;
    const newXp = profile.stats.xp + quest.rewardXp;

    onUpdateProfile({
      ...profile,
      dailyCounters: today.counters,
      claimedDailyQuestIds: [...today.claimedQuestIds, quest.id],
      stats: {
        ...profile.stats,
        xp: newXp,
        level: levelForXp(newXp, profile.stats.level),
        diamonds: profile.stats.diamonds + quest.rewardDiamonds,
      },
    });
  };

  const handleBuyReward = (item: RewardShopItem) => {
    if (profile.stats.diamonds < item.costDiamonds) return;
    // A streak shield is used up on a missed day, so it can be bought again
    if (item.id === STREAK_SHIELD_ITEM_ID) {
      onUpdateProfile({
        ...profile,
        stats: { ...addStreakShield(profile), diamonds: profile.stats.diamonds - item.costDiamonds },
      });
      return;
    }
    const nextUnlocked = Array.from(
      new Set([...(profile.unlockedRewardIds || []), item.id])
    );

    onUpdateProfile({
      ...profile,
      unlockedRewardIds: nextUnlocked,
      equippedAvatarEmoji:
        item.category === 'avatar' ? item.emoji : profile.equippedAvatarEmoji,
      stats: {
        ...profile.stats,
        diamonds: profile.stats.diamonds - item.costDiamonds,
      },
    });
  };

  /** Opens a mystery box: charges the price and unlocks the won item in one update. */
  const handleOpenMysteryBox = (box: RewardShopItem): RewardShopItem | null => {
    const tier = MYSTERY_BOX_TIER_BY_ID[box.id];
    if (!tier || profile.stats.diamonds < box.costDiamonds) return null;
    const { itemId } = rollMysteryBox(profile.unlockedRewardIds || [], tier, new Date(), Math.random);
    const won = REWARD_SHOP_ITEMS.find((item) => item.id === itemId);
    // Nothing left to win: the box stays closed and costs nothing
    if (!won) return null;
    onUpdateProfile({
      ...profile,
      unlockedRewardIds: Array.from(new Set([...(profile.unlockedRewardIds || []), won.id])),
      equippedAvatarEmoji: won.category === 'avatar' ? won.emoji : profile.equippedAvatarEmoji,
      stats: { ...profile.stats, diamonds: profile.stats.diamonds - box.costDiamonds },
    });
    return won;
  };

  const handleEquipAvatar = (emoji: string) => {
    onUpdateProfile({
      ...profile,
      equippedAvatarEmoji: emoji,
    });
  };

  const handleSelectTier = (tier: ProficiencyTier) => {
    onUpdateProfile({
      ...profile,
      preferredTier: tier,
    });
  };

  const handleFinishPlacement = (result: PlacementResult, applyRecommendation: boolean) => {
    onUpdateProfile(applyPlacementToProfile(profile, result, applyRecommendation));
    trackEvent('placement_done');
    setIsPlacementOpen(false);
  };

  const handleChangeGrade = (gradeId: GradeId) => {
    onUpdateProfile({
      ...profile,
      gradeId,
      updatedAt: new Date().toISOString(),
    });
  };

  const dismissPackOffer = (packId: string) => {
    rememberSeenPack(packId);
    setSeenPackIds(readSeenPacks());
  };

  const scrollToSection = (elementId: string) => {
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <ProUpsellContext.Provider value={setUpsellFocus}>
    <div className={`relative isolate min-h-screen w-full ${theme.pageBgClass} pb-24 md:pb-14 wide:pb-6 transition-colors duration-300`}>
      {/* FEATURE 12: STICKER STUDIO BACKGROUND */}
      {backgroundSticker && <StickerBackground sticker={backgroundSticker} />}

      {/* FEATURE 27: COMPACT HUD (avatar in the level ring, streak, gems) */}
      <HomeHud
        profile={profile}
        theme={theme}
        avatarEmoji={activeAvatarEmoji}
        authUser={authUser}
        syncStatus={syncStatus}
        onOpenStats={() => setOpenSheet('stats')}
        onOpenQuests={() => setOpenSheet('quests')}
        onOpenShop={() => setIsRewardShopOpen(true)}
        onOpenVault={() => setIsVocabVaultOpen(true)}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenFeedback={() => setOpenSheet('feedback')}
        onOpenTour={() => setIsTourOpen(true)}
        onEditProfile={onEditOnboarding}
        shopHint={pointerFor('shop', 'below', 'center')}
      />
      {/* Earned diamonds fly from the reward into the HUD gem counter */}
      <DiamondFlightLayer />

      {/* Phones: one column. Wide screens: the home panel at the start (right), the map beside it */}
      <main
        id="dashboard-top"
        className="max-w-6xl wide:max-w-[1600px] mx-auto px-3.5 md:px-8 pt-3 md:pt-5 space-y-3 md:space-y-4 wide:space-y-0 wide:grid wide:grid-cols-[minmax(340px,440px)_minmax(0,1fr)] wide:gap-6 wide:items-start"
      >
        <div className="space-y-3 md:space-y-4">
        {/* FEATURE 27: HOME SCENE WITH THE COMPANION AND ONE PLAY BUTTON */}
        <HomeHero
          theme={theme}
          gender={profile.gender}
          greetingHe={greetingHe}
          mission={todaysMission}
          bossGate={todaysBossGate}
          xpReward={calculatedXp}
          diamondReward={calculatedDiamonds}
          onPlay={() => handleLaunchMission(todaysMission)}
          playHint={pointerFor('play', 'above', 'center')}
        />

        {/* EVERY FREE MISSION OF THE GRADE IS DONE: THE NEXT UNITS ARE IN PRO (info for parents) */}
        {isFreeMissionsDone && (
          <FreeMissionsDoneCard theme={theme} onOpenParentInfo={() => setUpsellFocus('missions')} />
        )}

        {/* FEATURE 5: DAILY QUESTS AS RINGS (the full card opens in a sheet) */}
        <QuestRings rings={questRings} theme={theme} onOpen={() => setOpenSheet('quests')} />

        {/* FEATURE 27: THE DOCK (exam prep, word lists, room, friends, report) */}
        <nav aria-label="פעילויות נוספות" className="flex gap-2 sm:gap-3 wide:grid wide:grid-cols-3">
          <RoomHub
            profile={profile}
            theme={theme}
            avatarEmoji={activeAvatarEmoji}
            isOpen={isRoomOpen}
            onOpen={() => setIsRoomOpen(true)}
            onClose={() => setIsRoomOpen(false)}
            onUpdateProfile={onUpdateProfile}
            onSpeakEnglish={speakEnglish}
            onOpenShop={() => setIsRewardShopOpen(true)}
            hint={pointerFor('room', 'above', 'start')}
          />
          <ExamPrepHub
            profile={profile}
            theme={theme}
            onUpdateProfile={onUpdateProfile}
            onSaveNow={onSaveNow}
            onSpeakEnglish={speakEnglish}
          />
          <WordListsHub
            profile={profile}
            theme={theme}
            onUpdateProfile={onUpdateProfile}
            onSaveNow={onSaveNow}
            onSpeakEnglish={speakEnglish}
            openTrigger={wordListsOpenTrigger}
          />
          <FriendsHub
            profile={profile}
            authUser={authUser}
            theme={theme}
            avatarEmoji={activeAvatarEmoji}
            onUpdateProfile={onUpdateProfile}
            onSpeakEnglish={speakEnglish}
            pendingInviteCode={pendingInviteCode}
            onInviteHandled={onInviteHandled}
          />
          <ProgressReportHub profile={profile} theme={theme} onSpeakEnglish={speakEnglish} />
        </nav>

        {/* OPTIONAL CARDS: AT MOST ONE PER VISIT (data/homeCards.ts; the parent notice always shows) */}
        <HomeCardSlot visitKey={homeVisit}>
        {/* A NEWLY RELEASED CONTENT PACK, ONCE PER DEVICE */}
        {newPackOffer && (
          <NewPackCard
            offer={newPackOffer}
            gender={profile.gender}
            theme={theme}
            readsHebrewAloud={playsHebrewAloud(profile)}
            isProLocked={isNewPackProLocked}
            onOpen={() => {
              if (isNewPackProLocked) {
                setUpsellFocus('missions');
                return;
              }
              dismissPackOffer(newPackOffer.pack.id);
              setMapFocus({ missionId: newPackOffer.firstMissionId, requestId: Date.now() });
              scrollToSection('mission-map');
            }}
            onClose={() => dismissPackOffer(newPackOffer.pack.id)}
          />
        )}

        {/* A ONE-TIME GIFT FOR A NEW LEARNER COMING BACK AFTER THEIR FIRST DAY */}
        <WelcomeBackCard
          profile={profile}
          theme={theme}
          todayStr={todayStr}
          readsHebrewAloud={playsHebrewAloud(profile)}
          onUpdateProfile={onUpdateProfile}
        />

        {/* DAY 0, ONCE THE DAILY GOAL IS MET: THE CHEST THAT OPENS TOMORROW (the same gift, data/welcomeBack.ts) */}
        <TomorrowChestCard
          profile={profile}
          theme={theme}
          todayStr={todayStr}
          isDailyGoalDone={isDailyGoalDone}
          readsHebrewAloud={playsHebrewAloud(profile)}
        />

        {/* BACK AFTER A FEW DAYS: THE BEST STREAK AND A NEW START (data/comeback.ts) */}
        <ComebackCard
          profile={profile}
          accountKey={authUser?.uid ?? 'guest'}
          theme={theme}
          todayStr={todayStr}
          readsHebrewAloud={playsHebrewAloud(profile)}
          hasQuickReview={quickReviewWords.length > 0}
          onStart={() =>
            quickReviewWords.length > 0
              ? setQuickReviewRun({ words: quickReviewWords, runId: Date.now() })
              : handleLaunchMission(todaysMission)
          }
        />

        {/* WHICH LEVEL FITS? THE PLACEMENT TEST, A FEW TIMES AT MOST (data/placementOffer.ts) */}
        <PlacementCard
          key={`placement-${homeVisit}-${authUser?.uid ?? 'guest'}`}
          profile={profile}
          accountKey={authUser?.uid ?? 'guest'}
          theme={theme}
          isHomeInFront={isHomeInFront}
          readsHebrewAloud={playsHebrewAloud(profile)}
          onStart={() => setIsPlacementOpen(true)}
        />

        {/* A SHORT REVIEW OF WORDS MISSED ON THE FIRST TRY, ONCE A DAY (data/missedWords.ts) */}
        <QuickReviewCard
          words={quickReviewWords}
          theme={theme}
          readsHebrewAloud={playsHebrewAloud(profile)}
          onStart={() => setQuickReviewRun({ words: quickReviewWords, runId: Date.now() })}
        />

        {/* POST-MISSION-1 WORD LISTS DISCOVERY (dictation list importer) */}
        <WordListsDiscoveryCard
          profile={profile}
          uid={authUser?.uid ?? null}
          missionsCompletedCount={missionsCompletedCount}
          theme={theme}
          onOpenImport={() => setWordListsOpenTrigger({ kind: 'import', requestId: Date.now() })}
        />

        {/* A ONE-TIME LOOK BACK AT THE FIRST WEEK */}
        <WeekOneCard profile={profile} theme={theme} todayStr={todayStr} onUpdateProfile={onUpdateProfile} />

        {/* ONE FIRST-USE TIP AT A TIME (replaces the app tour at first launch) */}
        <HomeTipCard key={homeVisit} profile={profile} uid={authUser?.uid ?? null} theme={theme} />

        {/* THE ONE-TIME STREAK REWARD WAS PAID (data/streakReward.ts) */}
        <StreakRewardCard
          accountKey={authUser?.uid ?? 'guest'}
          hasEarnedStreakReward={profile.hasEarnedStreakReward === true}
          theme={theme}
          readsHebrewAloud={playsHebrewAloud(profile)}
        />

        {/* A PARENT JOINED, OR RESET THE PIN: THE LEARNER IS TOLD */}
        <ParentNoticeCard profile={profile} theme={theme} />

        {/* A FREE PRO WEEK A PARENT STARTED */}
        {authUser && proWeek && (
          <ProWeekCard uid={authUser.uid} state={proWeek} theme={theme} readsHebrewAloud={playsHebrewAloud(profile)} />
        )}

        {/* AN OPTIONAL, CLOSABLE INVITE FOR A PARENT */}
        <ParentNudgeCard profile={profile} theme={theme} />

        {/* ONCE, FROM A FEW DAYS' STREAK: SHARE THE APP WITH FRIENDS (no reward, data/appShare.ts) */}
        <AppShareCard
          accountKey={authUser?.uid ?? 'guest'}
          currentStreak={currentStreak}
          gender={profile.gender}
          theme={theme}
          readsHebrewAloud={playsHebrewAloud(profile)}
        />
        </HomeCardSlot>

        {/* FEATURE 27: MAP PEEK, THEN THE FULL MAP (wide screens show the map beside it, no peek) */}
        {mapPeek && (
          <div className="wide:hidden">
            <MapPeek
              peek={mapPeek}
              gradeLabelHe={currentGradeMeta.labelHe}
              theme={theme}
              onOpenMap={() => scrollToSection('mission-map')}
            />
          </div>
        )}
        </div>

        {/* FEATURE 2 & 4: INTERACTIVE STORY WORLD & MISSION MAP (stays in view on wide screens) */}
        <div id="mission-map" className="scroll-mt-16 wide:sticky wide:top-16">
          <MissionMap
            units={gradeCurriculum.units}
            missionProgress={profile.missionProgress || {}}
            selectedTier={profile.preferredTier}
            onSelectTier={handleSelectTier}
            getLadder={(missionId) => getMissionLadder(profile, missionId)}
            theme={theme}
            gender={profile.gender}
            onStartMission={(mission) => handleLaunchMission(mission, true)}
            onSpeakEnglish={speakEnglish}
            focusRequest={mapFocus}
            levelLabelHe={`${currentGradeMeta.labelHe} · ${activeTier.badgeEmoji} ${activeTier.labelHe}`}
            onOpenPlacement={() => setIsPlacementOpen(true)}
          />
        </div>
      </main>

      {/* MOBILE BOTTOM NAVIGATION BAR (Thumb-Friendly, Hidden on Desktop) */}
      <nav
        aria-label="ניווט ראשי"
        className={`md:hidden fixed bottom-0 inset-x-0 z-30 ${theme.hudBgClass} border-t border-current/10 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-md`}
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => scrollToSection('dashboard-top')}
            className="flex flex-col items-center justify-center py-1.5 rounded-xl text-xs font-extrabold opacity-90 hover:opacity-100 active:scale-95 transition-all"
          >
            <Home className="w-4 h-4 mb-0.5" />
            <span>ראשי</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('mission-map')}
            className="flex flex-col items-center justify-center py-1.5 rounded-xl text-xs font-extrabold opacity-90 hover:opacity-100 active:scale-95 transition-all"
          >
            <MapIcon className="w-4 h-4 mb-0.5" />
            <span>מפה</span>
          </button>

          <button
            type="button"
            onClick={() => setIsVocabVaultOpen(true)}
            className="flex flex-col items-center justify-center py-1.5 rounded-xl text-xs font-extrabold opacity-90 hover:opacity-100 active:scale-95 transition-all"
          >
            <BookOpen className="w-4 h-4 mb-0.5" />
            <span>מילים 🎙️</span>
          </button>

          <button
            type="button"
            onClick={() => setIsRewardShopOpen(true)}
            className="flex flex-col items-center justify-center py-1.5 rounded-xl text-xs font-extrabold opacity-90 hover:opacity-100 active:scale-95 transition-all"
          >
            <ShoppingBag className="w-4 h-4 mb-0.5" />
            <span>חנות</span>
          </button>

          <button
            type="button"
            onClick={onEditOnboarding}
            className="flex flex-col items-center justify-center py-1.5 rounded-xl text-xs font-extrabold opacity-90 hover:opacity-100 active:scale-95 transition-all"
          >
            <Settings className="w-4 h-4 mb-0.5" />
            <span>פרופיל</span>
          </button>
        </div>
      </nav>

      {/* FEATURE 27: STATS SHEET (opened from the avatar in the HUD) */}
      {openSheet === 'stats' && (
        <StatsSheet
          profile={profile}
          theme={theme}
          avatarEmoji={activeAvatarEmoji}
          missionsCompleted={missionsCompletedCount}
          masteredWords={masteredWordCount}
          onChangeGrade={handleChangeGrade}
          onOpenShop={() => setIsRewardShopOpen(true)}
          onOpenVault={() => setIsVocabVaultOpen(true)}
          onOpenPlacement={() => {
            setOpenSheet(null);
            setIsPlacementOpen(true);
          }}
          onOpenTour={() => {
            setOpenSheet(null);
            setIsTourOpen(true);
          }}
          onEditProfile={onEditOnboarding}
          onClose={() => setOpenSheet(null)}
        />
      )}

      {/* FEATURE 5: DAILY QUESTS & SHABBAT-SAFE WEEKLY STREAK (opened from the rings or the flame) */}
      {openSheet === 'feedback' && (
        <ExamModalShell
          theme={theme}
          labelHe="שליחת משוב"
          onClose={() => setOpenSheet(null)}
          header={<h2 className="font-extrabold text-base sm:text-lg">💬 משוב</h2>}
        >
          <div className="p-3 sm:p-4">
            <FeedbackCard gradeId={profile.gradeId ?? 'unknown'} theme={theme} screen="home" />
          </div>
        </ExamModalShell>
      )}

      {openSheet === 'quests' && (
        <ExamModalShell
          theme={theme}
          labelHe="אתגרים יומיים ורצף שבועי"
          onClose={() => setOpenSheet(null)}
          maxWidthClass="max-w-3xl wide:max-w-5xl"
          header={<h2 className="font-extrabold text-base sm:text-lg">🎯 אתגרים יומיים</h2>}
        >
          <div className="p-3 sm:p-4">
            <DailyQuestsCard
              streakDays={currentStreak}
              hasEarnedStreakReward={profile.hasEarnedStreakReward === true}
              activeDates={(profile.activityLog || []).filter((e) => e.sessions > 0).map((e) => e.dateStr)}
              dailyCounters={dailyCounters}
              claimedQuestIds={claimedQuestIds}
              quests={dailyQuests}
              theme={theme}
              isShabbatObserver={profile.isShabbatObserver !== false}
              onClaimQuest={handleClaimDailyQuest}
              onOpenShop={() => setIsRewardShopOpen(true)}
            />
          </div>
        </ExamModalShell>
      )}

      {/* FEATURE 3: FULL INTERACTIVE 5-STEP MISSION RUNNER MODAL */}
      {activePracticeMission && (
        <Suspense fallback={<ScreenLoading />}>
          <MissionRunner
            key={missionRunId}
            mission={activePracticeMission}
            tier={profile.preferredTier}
            onChangeTier={handleSelectTier}
            gender={profile.gender}
            learnerName={profile.name}
            theme={theme}
            onSpeakEnglish={speakEnglish}
            onQueueEnglish={queueEnglish}
            ladder={getMissionLadder(profile, activePracticeMission.id)}
            onCompleteMission={handleCompleteMission}
            onLeaveVictory={handleLeaveVictory}
            getNextStep={(starsEarned) => getMissionNextStep(activePracticeMission.id, starsEarned)}
            getSurpriseDiamonds={(isFullReward) =>
              rollMissionSurprise({ isFullReward, todayCounters: dailyCounters, learnerSeed: authUser?.uid ?? profile.createdAt, todayStr })
            }
            onClose={handleCloseMission}
            roomRewardPreview={
              (profile.missionProgress?.[activePracticeMission.id] || 0) < 3 ? getNextRoomReward(profile) : null
            }
            startXp={profile.stats.xp}
            startLevel={profile.stats.level}
            previousStars={profile.missionProgress?.[activePracticeMission.id] || 0}
          isTierChosen={isMissionFromMap}
          isFirstRun={isFirstLaunchRun}
          readsQuestionsAloud={EARLY_READER_GRADES.includes(profile.gradeId)}
          readsHebrewAloud={playsHebrewAloud(profile)}
          onSpeakParts={speakParts}
            lastRewardDateStr={profile.missionRewardDates?.[activePracticeMission.id]}
          />
        </Suspense>
      )}

      {/* FEATURE 45: THE APP TOUR, AGAIN (the ❓ button in the HUD or the stats sheet) */}
      {isTourOpen && (
        <Suspense fallback={<ScreenLoading />}>
          <ProfileTour
            profile={profile}
            theme={theme}
            authUser={authUser}
            finishLabelHe={profile.gender === 'girl' ? 'סיימתי, בואי נשחק! 🚀' : 'סיימתי, בוא נשחק! 🚀'}
            onDone={() => setIsTourOpen(false)}
            onOutcome={(outcome) => trackEvent(outcome === 'done' ? 'tour_done' : 'tour_skipped')}
          />
        </Suspense>
      )}

      {/* FEATURE 11: DIAGNOSTIC LEVEL PLACEMENT TEST */}
      {isPlacementOpen && (
        <Suspense fallback={<ScreenLoading />}>
          <PlacementTest
            profile={profile}
            theme={theme}
            mode="on-demand"
            onFinish={handleFinishPlacement}
            onClose={() => setIsPlacementOpen(false)}
          />
        </Suspense>
      )}

      {/* FEATURE 4: INTERACTIVE VOCABULARY & SPEAKING STUDIO */}
      {isVocabVaultOpen && (
        <Suspense fallback={<ScreenLoading />}>
          <VocabularyVaultModal
            units={gradeCurriculum.units}
            gender={profile.gender}
            learnerName={profile.name}
            theme={theme}
            gradeLabel={currentGradeMeta.labelHe}
            ministryBand={currentGradeMeta.ministryBand}
            onSpeakEnglish={speakEnglish}
            onEarnPracticeReward={handleEarnVocabReward}
            onClose={() => setIsVocabVaultOpen(false)}
            deckGrade={gradeIdToNumber(profile.gradeId)}
            deckWordMastery={profile.deckWordMastery}
            onStartDeck={startDeckSession}
          />
        </Suspense>
      )}

      {deckRun && (
        <Suspense fallback={<ScreenLoading />}>
          <WordDeckSession
            key={deckRun.runId}
            deck={deckRun.deck}
            profile={profile}
            theme={theme}
            onSpeakEnglish={speakEnglish}
            onUpdateProfile={onUpdateProfile}
            onSaveNow={onSaveNow}
            onRetry={() => startDeckSession(deckRun.deck)}
            onClose={closeDeckSession}
          />
        </Suspense>
      )}

      {quickReviewRun && (
        <Suspense fallback={<ScreenLoading />}>
          <QuickReviewSession
            key={quickReviewRun.runId}
            words={quickReviewRun.words}
            profile={profile}
            theme={theme}
            onSpeakEnglish={speakEnglish}
            onUpdateProfile={onUpdateProfile}
            onSaveNow={onSaveNow}
            onRetry={() => setQuickReviewRun({ words: quickReviewRun.words, runId: Date.now() })}
            onClose={() => setQuickReviewRun(null)}
          />
        </Suspense>
      )}

      {/* FEATURE 5: INTERACTIVE DIAMOND REWARD SHOP & STICKER ALBUM */}
      {isRewardShopOpen && (
        <Suspense fallback={<ScreenLoading />}>
          <RewardShopModal
            diamonds={profile.stats.diamonds}
            unlockedRewardIds={profile.unlockedRewardIds || ['avatar-boba-cat']}
            equippedAvatarEmoji={activeAvatarEmoji}
            streakShieldsLeft={getStreakShieldsLeft(profile)}
            gender={profile.gender}
            learnerName={profile.name}
            theme={theme}
            onBuyReward={handleBuyReward}
            onOpenMysteryBox={handleOpenMysteryBox}
            onEquipAvatar={handleEquipAvatar}
            onClose={() => setIsRewardShopOpen(false)}
          />
        </Suspense>
      )}

      {/* DAILY QUEST REWARD WAITING: NUDGE TOAST */}
      {/* THE REMINDER ASK OF THIS LOGIN: after a mission and the room toast, before the quest nudge */}
      {isReminderAskInFront && (
        <ReminderAskScreen
          profile={profile}
          theme={theme}
          source="login"
          onUpdateProfile={onUpdateProfile}
          onClose={() => loginReminderAsk?.finish()}
        />
      )}

      {isQuestNudgeOpen && !roomRewardToast && !isReminderAskInFront && !activePracticeMission && openSheet !== 'quests' && (
        <div className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6 z-40 flex justify-center px-4 pointer-events-none">
          <button
            type="button"
            onClick={() => {
              setIsQuestNudgeOpen(false);
              setOpenSheet('quests');
            }}
            className={`pointer-events-auto px-4 py-3 rounded-2xl shadow-2xl border-2 border-amber-400 flex items-center gap-3 font-extrabold text-sm ${theme.cardBgClass} ${theme.pageBgClass}`}
            role="status"
          >
            <span aria-hidden="true">🎁</span>
            <span>
              {nudgeReadyCount === 1 ? 'השלמתם אתגר יומי! הפרס מחכה לכם' : 'השלמתם כמה אתגרים! הפרסים מחכים לכם'} — לאיסוף ←
            </span>
          </button>
        </div>
      )}

      {/* FEATURE 12: NEW ROOM ITEM TOAST */}
      {roomRewardToast && (
        <div className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6 z-40 flex justify-center px-4 pointer-events-none">
          <button
            type="button"
            onClick={() => {
              setRoomRewardToast(null);
              setIsRoomOpen(true);
            }}
            className={`pointer-events-auto px-4 py-3 rounded-2xl shadow-2xl border-2 border-fuchsia-400 flex items-center gap-3 font-extrabold text-sm ${theme.cardBgClass} ${theme.pageBgClass}`}
            role="status"
          >
            <EmojiIcon emoji={roomRewardToast.emoji} size="2rem" />
            <span>
              {roomRewardToast.kind === 'wear' ? '🎁 בגד חדש לארון' : '🎁 פריט חדש לחדר'}: {roomRewardToast.nameHe} — לחדר שלי ←
            </span>
          </button>
        </div>
      )}

      {/* FEATURE 6: KID-FRIENDLY CLOUD AUTHENTICATION & CROSS-DEVICE SYNC MODAL */}
      {isAuthModalOpen && (
        <AuthModal
          authUser={authUser}
          syncStatus={syncStatus}
          gender={profile.gender}
          learnerName={profile.name}
          theme={theme}
          onClose={() => setIsAuthModalOpen(false)}
          onSignOut={onSignOut}
        />
      )}

      {upsellFocus && authUser && (
        <ParentInfoSheet
          learner={{
            uid: authUser.uid,
            name: profile.name,
            gender: profile.gender,
            avatarEmoji: activeAvatarEmoji,
            isGuest: authUser.isAnonymous,
          }}
          focus={upsellFocus}
          theme={theme}
          readsHebrewAloud={playsHebrewAloud(profile)}
          onClose={() => setUpsellFocus(null)}
        />
      )}
    </div>
    </ProUpsellContext.Provider>
  );
};
