import { mergeTierStars } from '../data/tierProgress';
import { mergeDeckWordMastery } from '../data/wordDecks/deckMastery';
import { mergeMissedWords } from '../data/missedWords';
import {
  deleteField,
  doc,
  getDocFromCache,
  getDocFromServer,
  runTransaction,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  ContestRecord,
  CustomWordList,
  DailyActivityCounters,
  DailyActivityKind,
  DrawnSticker,
  DreamEntry,
  DressUpDay,
  ExamPlanDay,
  ExamPrepPlan,
  FriendsHubState,
  LearnerProfile,
  LearnerRoom,
  PlacementResult,
  VaultPracticeDay,
} from '../types/learner';
import { keepNewestEntries } from '../data/dreamJournal';
import { MAX_DRAWN_STICKERS, archiveSticker, stripStickerImages } from '../data/stickers';
import { MAX_CONTEST_HISTORY } from '../data/contests';
import { mergeActivityLog } from '../data/activityLog';
import { toLocalDateStr } from '../utils/dates';
import { getLedgerBalance, mergeDiamondLedgers } from '../data/diamondLedger';
import { mergeStreakStats } from '../data/streak';
import { mergeTermsConsent } from '../utils/termsConsent';
import { DEFAULT_VOICE_PREFERENCE } from '../utils/ttsVoice';

const LEARNERS_COLLECTION = 'learners';

/**
 * Intelligently merges a local `localStorage` LearnerProfile with a Firestore cloud LearnerProfile
 * so that first-time login migration or multi-device offline play NEVER loses earned stars,
 * XP, diamonds, streak days, or unlocked rewards.
 */
/** Today's session counts by kind (the max per kind) and frozen quests (either device's) for the rotating quests. */
function mergeDailyQuestFields(
  local: Partial<DailyActivityCounters>,
  cloud: Partial<DailyActivityCounters>
): Pick<DailyActivityCounters, 'kindCounts' | 'questIds'> {
  const kinds = new Set([...Object.keys(local.kindCounts ?? {}), ...Object.keys(cloud.kindCounts ?? {})]) as Set<DailyActivityKind>;
  const kindCounts = Object.fromEntries(
    [...kinds].map((kind) => [kind, Math.max(local.kindCounts?.[kind] ?? 0, cloud.kindCounts?.[kind] ?? 0)])
  ) as DailyActivityCounters['kindCounts'];
  const questIds = local.questIds?.length ? local.questIds : cloud.questIds?.length ? cloud.questIds : undefined;
  return { ...(kinds.size > 0 ? { kindCounts } : {}), ...(questIds ? { questIds } : {}) };
}

const emptyDay = (dateStr: string): DailyActivityCounters => ({
  dateStr,
  missionsCompletedToday: 0,
  voiceWordsPracticedToday: 0,
  threeStarMissionsToday: 0,
});

/** Whether the counters hold any activity (the fresh default is today's date with nothing in it) */
function hasDayActivity(counters: DailyActivityCounters): boolean {
  return (
    counters.missionsCompletedToday > 0 ||
    counters.voiceWordsPracticedToday > 0 ||
    counters.threeStarMissionsToday > 0 ||
    Object.keys(counters.kindCounts ?? {}).length > 0 ||
    (counters.questIds?.length ?? 0) > 0 ||
    (counters.surprisesToday ?? 0) > 0
  );
}

type DailyState = Pick<LearnerProfile, 'dailyCounters' | 'claimedDailyQuestIds'>;

function mergeDailyState(
  local: Partial<LearnerProfile>,
  cloud: Partial<LearnerProfile>,
  todayStr: string
): DailyState {
  const sides = [local, cloud];
  const todaySides = sides.filter((side) => side.dailyCounters?.dateStr === todayStr);
  const hasTodayActivity = todaySides.some((side) => hasDayActivity(side.dailyCounters!));

  if (!hasTodayActivity) {
    const latestEarlier = sides
      .filter((side) => side.dailyCounters && side.dailyCounters.dateStr < todayStr && hasDayActivity(side.dailyCounters))
      .sort((a, b) => b.dailyCounters!.dateStr.localeCompare(a.dailyCounters!.dateStr))[0];
    if (latestEarlier) {
      return {
        dailyCounters: latestEarlier.dailyCounters!,
        claimedDailyQuestIds: latestEarlier.claimedDailyQuestIds || [],
      };
    }
  }

  const localDaily = local.dailyCounters?.dateStr === todayStr ? local.dailyCounters : emptyDay(todayStr);
  const cloudDaily = cloud.dailyCounters?.dateStr === todayStr ? cloud.dailyCounters : emptyDay(todayStr);
  return {
    dailyCounters: {
      dateStr: todayStr,
      missionsCompletedToday: Math.max(localDaily.missionsCompletedToday, cloudDaily.missionsCompletedToday),
      voiceWordsPracticedToday: Math.max(localDaily.voiceWordsPracticedToday, cloudDaily.voiceWordsPracticedToday),
      threeStarMissionsToday: Math.max(localDaily.threeStarMissionsToday, cloudDaily.threeStarMissionsToday),
      ...mergeDailyQuestFields(localDaily, cloudDaily),
      ...(localDaily.surprisesToday || cloudDaily.surprisesToday
        ? { surprisesToday: Math.max(localDaily.surprisesToday ?? 0, cloudDaily.surprisesToday ?? 0) }
        : {}),
    },
    claimedDailyQuestIds: Array.from(new Set(todaySides.flatMap((side) => side.claimedDailyQuestIds || []))),
  };
}

export function mergeLearnerProfiles(
  local: LearnerProfile,
  cloud: Partial<LearnerProfile> | null | undefined
): LearnerProfile {
  if (!cloud) {
    return {
      ...local,
      updatedAt: local.updatedAt || new Date().toISOString(),
    };
  }

  // Merge missionProgress by taking the highest star count (0-3) per missionId
  const mergedMissionProgress: Record<string, number> = {
    ...(local.missionProgress || {}),
  };
  if (cloud.missionProgress) {
    for (const [missionId, cloudStars] of Object.entries(cloud.missionProgress)) {
      const localStars = mergedMissionProgress[missionId] || 0;
      mergedMissionProgress[missionId] = Math.max(localStars, Number(cloudStars) || 0);
    }
  }

  // Recompute total stars from merged mission progress (or take max)
  const sumMissionStars = Object.values(mergedMissionProgress).reduce(
    (acc, s) => acc + s,
    0
  );
  const maxStars = Math.max(
    sumMissionStars,
    local.stats?.stars || 0,
    cloud.stats?.stars || 0
  );

  // Union unlocked shop rewards
  const mergedUnlockedRewards = Array.from(
    new Set([
      ...(local.unlockedRewardIds || []),
      ...(cloud.unlockedRewardIds || []),
    ])
  );

  // Merge daily counters for today's (local) date. With no activity today on either device, the
  // latest earlier day is kept whole, so its uncollected quests can still be paid
  // (settleEarlierDayQuests, data/progressRewards.ts)
  const todayStr = toLocalDateStr(new Date());
  const { dailyCounters: mergedDailyCounters, claimedDailyQuestIds: mergedClaimedQuests } =
    mergeDailyState(local, cloud, todayStr);

  // Determine which profile has more recent preference updates
  // Always prefer an onboarded cloud profile over an unonboarded local default
  const localTime = local.updatedAt ? Date.parse(local.updatedAt) : 0;
  const cloudTime = cloud.updatedAt ? Date.parse(cloud.updatedAt) : 0;
  const preferCloudPrefs =
    (Boolean(cloud.isOnboarded) && !local.isOnboarded) || cloudTime >= localTime;

  const mergedXp = Math.max(local.stats?.xp || 0, cloud.stats?.xp || 0);
  const mergedLevel = Math.max(
    local.stats?.level || 1,
    cloud.stats?.level || 1,
    Math.floor(mergedXp / 150) + 1
  );

  const resolvedPlacement = latestPlacementResult(
    local.placementResult,
    cloud.placementResult
  );

  const resolvedExamPrep = mergeExamPrep(local.examPrep, cloud.examPrep);

  const resolvedWordLists = mergeCustomWordLists(local.customWordLists, cloud.customWordLists);

  const resolvedRoom = mergeRoom(local.room, cloud.room);

  const resolvedFriendsHub = mergeFriendsHub(local.friendsHub, cloud.friendsHub);

  const resolvedActivityLog = mergeActivityLog(
    local.activityLog,
    cloud.activityLog,
    toLocalDateStr(new Date())
  );

  // Diamonds: per-device totals once either side has them (data/diamondLedger.ts)
  const resolvedLedger = mergeDiamondLedgers(local.diamondLedger, cloud.diamondLedger);
  const mergedDiamonds = resolvedLedger
    ? getLedgerBalance(resolvedLedger)
    : Math.max(local.stats?.diamonds || 0, cloud.stats?.diamonds || 0);

  const resolvedTierStars = mergeTierStars(local.missionTierStars, cloud.missionTierStars);
  const resolvedRewardDates = mergeLatestDates(local.missionRewardDates, cloud.missionRewardDates);
  const resolvedVaultPractice = mergeVaultPractice(local.vaultPractice, cloud.vaultPractice);
  const resolvedDeckMastery = mergeDeckWordMastery(local.deckWordMastery, cloud.deckWordMastery);
  const resolvedDeckRewardDates = mergeLatestDates(local.deckRewardDates, cloud.deckRewardDates);
  const resolvedMissedWords = mergeMissedWords(local.missedWords, cloud.missedWords);
  const resolvedQuickReviewDoneOn = [local.quickReviewDoneOn, cloud.quickReviewDoneOn]
    .filter((d): d is string => Boolean(d))
    .sort()
    .pop();

  const resolvedAvatar = preferCloudPrefs
    ? cloud.equippedAvatarEmoji || local.equippedAvatarEmoji
    : local.equippedAvatarEmoji || cloud.equippedAvatarEmoji;

  const resolvedSchoolGrade = preferCloudPrefs
    ? cloud.schoolGradeId ?? local.schoolGradeId
    : local.schoolGradeId ?? cloud.schoolGradeId;
  // The first consent stays (an earlier ISO time sorts first)
  const resolvedConsent = [local.parentalConsentAt, cloud.parentalConsentAt].filter(Boolean).sort()[0];
  const resolvedTermsConsent = mergeTermsConsent(local.termsConsent, cloud.termsConsent);

  const resolvedCompanion = preferCloudPrefs
    ? cloud.companionId ?? local.companionId
    : local.companionId ?? cloud.companionId;

  // One English voice since the boy voice was retired: an old saved 'male' becomes 'female'
  const resolvedVoice = (preferCloudPrefs
    ? cloud.voicePreference ?? local.voicePreference
    : local.voicePreference ?? cloud.voicePreference) ? DEFAULT_VOICE_PREFERENCE : undefined;

  // A preference like the others: the newer side wins, so it can be switched back on too
  const resolvedAnalyticsOptOut = preferCloudPrefs
    ? cloud.isAnalyticsOptedOut ?? local.isAnalyticsOptedOut
    : local.isAnalyticsOptedOut ?? cloud.isAnalyticsOptedOut;

  const merged: LearnerProfile = {
    isOnboarded: Boolean(local.isOnboarded || cloud.isOnboarded),
    name:
      (preferCloudPrefs ? cloud.name || local.name : local.name || cloud.name) ||
      '',
    age: (preferCloudPrefs ? cloud.age : local.age) || 12,
    gender: (preferCloudPrefs ? cloud.gender : local.gender) || 'girl',
    gradeId: (preferCloudPrefs ? cloud.gradeId : local.gradeId) || 'grade-7',
    preferredTier:
      (preferCloudPrefs ? cloud.preferredTier : local.preferredTier) ||
      'challenger',
    themeId:
      (preferCloudPrefs ? cloud.themeId : local.themeId) || 'cozy-studio',
    ...(resolvedCompanion ? { companionId: resolvedCompanion } : {}),
    isShabbatObserver:
      preferCloudPrefs
        ? (cloud.isShabbatObserver ?? local.isShabbatObserver ?? true)
        : (local.isShabbatObserver ?? cloud.isShabbatObserver ?? true),
    ...(resolvedVoice ? { voicePreference: resolvedVoice } : {}),
    ...(resolvedSchoolGrade ? { schoolGradeId: resolvedSchoolGrade } : {}),
    ...(resolvedConsent ? { parentalConsentAt: resolvedConsent } : {}),
    ...(resolvedTermsConsent ? { termsConsent: resolvedTermsConsent } : {}),
    ...(resolvedAnalyticsOptOut !== undefined ? { isAnalyticsOptedOut: resolvedAnalyticsOptOut } : {}),
    ...(resolvedAvatar ? { equippedAvatarEmoji: resolvedAvatar } : {}),
    ...(resolvedPlacement ? { placementResult: resolvedPlacement } : {}),
    ...(resolvedExamPrep ? { examPrep: resolvedExamPrep } : {}),
    ...(resolvedWordLists ? { customWordLists: resolvedWordLists } : {}),
    ...(resolvedRoom ? { room: resolvedRoom } : {}),
    ...(resolvedFriendsHub ? { friendsHub: resolvedFriendsHub } : {}),
    ...(resolvedActivityLog ? { activityLog: resolvedActivityLog } : {}),
    ...(resolvedLedger ? { diamondLedger: resolvedLedger } : {}),
    ...(Object.keys(resolvedTierStars).length > 0 ? { missionTierStars: resolvedTierStars } : {}),
    ...(resolvedRewardDates ? { missionRewardDates: resolvedRewardDates } : {}),
    ...(resolvedVaultPractice ? { vaultPractice: resolvedVaultPractice } : {}),
    ...(resolvedDeckMastery ? { deckWordMastery: resolvedDeckMastery } : {}),
    ...(resolvedDeckRewardDates ? { deckRewardDates: resolvedDeckRewardDates } : {}),
    ...(resolvedMissedWords ? { missedWords: resolvedMissedWords } : {}),
    ...(resolvedQuickReviewDoneOn ? { quickReviewDoneOn: resolvedQuickReviewDoneOn } : {}),
    stats: {
      xp: mergedXp,
      level: mergedLevel,
      stars: maxStars,
      maxPossibleStars: Math.max(
        local.stats?.maxPossibleStars || 36,
        cloud.stats?.maxPossibleStars || 36
      ),
      diamonds: mergedDiamonds,
      ...mergeStreakStats(local.stats, cloud.stats),
      shabbatShieldActive: preferCloudPrefs
        ? (cloud.isShabbatObserver ?? local.isShabbatObserver ?? true)
        : (local.isShabbatObserver ?? cloud.isShabbatObserver ?? true),
      wordsMastered: Math.max(
        local.stats?.wordsMastered || 0,
        cloud.stats?.wordsMastered || 0
      ),
      missionsCompleted: Math.max(
        local.stats?.missionsCompleted || 0,
        cloud.stats?.missionsCompleted || 0
      ),
    },
    missionProgress: mergedMissionProgress,
    unlockedRewardIds: mergedUnlockedRewards,
    claimedDailyQuestIds: mergedClaimedQuests,
    dailyCounters: mergedDailyCounters,
    hasSeenWelcomeGiftModal: Boolean(
      local.hasSeenWelcomeGiftModal || cloud.hasSeenWelcomeGiftModal
    ),
    ...(local.hasEarnedReminderReward || cloud.hasEarnedReminderReward ? { hasEarnedReminderReward: true } : {}),
    ...(local.hasEarnedStreakReward || cloud.hasEarnedStreakReward ? { hasEarnedStreakReward: true } : {}),
    ...(local.hasClaimedWelcomeBack || cloud.hasClaimedWelcomeBack ? { hasClaimedWelcomeBack: true } : {}),
    ...(local.hasSeenWeekOneSummary || cloud.hasSeenWeekOneSummary ? { hasSeenWeekOneSummary: true } : {}),
    ...(local.hasEarnedShowOffReward || cloud.hasEarnedShowOffReward ? { hasEarnedShowOffReward: true } : {}),
    ...(local.hasSeenReminderReask || cloud.hasSeenReminderReask ? { hasSeenReminderReask: true } : {}),
    ...(() => {
      const reminderDeclinedAtStr = latestIso(local.reminderDeclinedAtStr, cloud.reminderDeclinedAtStr);
      return reminderDeclinedAtStr ? { reminderDeclinedAtStr } : {};
    })(),
    ...(() => {
      const counts = [local.reminderAskCount, cloud.reminderAskCount].filter((n): n is number => typeof n === 'number');
      return counts.length > 0 ? { reminderAskCount: Math.max(...counts) } : {};
    })(),
    ...(() => {
      const reminderLastAskedAtStr = latestIso(local.reminderLastAskedAtStr, cloud.reminderLastAskedAtStr);
      return reminderLastAskedAtStr ? { reminderLastAskedAtStr } : {};
    })(),
    createdAt: cloud.createdAt || local.createdAt || new Date().toISOString(),
    // The later of the two, so a stale cloud copy can't make a newer local save look older
    updatedAt: (localTime > cloudTime ? local.updatedAt : cloud.updatedAt) || local.updatedAt || new Date().toISOString(),
  };

  return merged;
}

/** The later day's rewarded Vault words; the same day unions both devices' words. */
function mergeVaultPractice(
  local: VaultPracticeDay | undefined,
  cloud: VaultPracticeDay | undefined
): VaultPracticeDay | undefined {
  if (!local || !cloud) return local || cloud;
  if (local.dateStr !== cloud.dateStr) return local.dateStr > cloud.dateStr ? local : cloud;
  return { dateStr: local.dateStr, words: Array.from(new Set([...local.words, ...cloud.words])) };
}

/** Keeps the most recently completed placement test result from either device. */
function latestPlacementResult(
  local: PlacementResult | undefined,
  cloud: PlacementResult | undefined
): PlacementResult | undefined {
  if (!local || !cloud) return local || cloud;
  return Date.parse(cloud.completedAt) >= Date.parse(local.completedAt) ? cloud : local;
}

/** The earlier of two optional ISO timestamps. */
function earliestIso(a: string | undefined, b: string | undefined): string | undefined {
  if (!a || !b) return a || b;
  return Date.parse(a) <= Date.parse(b) ? a : b;
}

function mergeExamDay(local: ExamPlanDay, cloud: ExamPlanDay | undefined): ExamPlanDay {
  if (!cloud) return local;
  const completedAt = earliestIso(local.completedAt, cloud.completedAt);
  const scorePercent = Math.max(local.scorePercent ?? 0, cloud.scorePercent ?? 0);
  return {
    ...local,
    ...(completedAt ? { completedAt } : {}),
    ...(local.scorePercent !== undefined || cloud.scorePercent !== undefined ? { scorePercent } : {}),
  };
}

/**
 * Different plans: the most recently created one wins. The same plan on two devices: keeps the
 * progress from both (earliest completion and best score per day, best mock score, and the
 * earliest certificate and archive times).
 */
function isBefore(iso: string | undefined, referenceIso: string): boolean {
  return Boolean(iso) && Date.parse(iso as string) < Date.parse(referenceIso);
}

/**
 * Removes results a plan cannot have: an archive or certificate dated before the plan was made, or a
 * best mock score while the plan's mock exam has no score. An old merge-write left the previous
 * plan's results on a new plan this way, which archived the new plan as soon as it was made.
 */
function dropStalePlanFields(plan: ExamPrepPlan): ExamPrepPlan {
  const mockDay = (plan.days || []).find((d) => d.kind === 'mock');
  const isStaleArchive = isBefore(plan.archivedAt, plan.createdAt);
  const isStaleCertificate = isBefore(plan.certificateEarnedAt, plan.createdAt);
  const isStaleMockScore =
    plan.bestMockScore !== undefined && (isStaleCertificate || (mockDay !== undefined && mockDay.scorePercent === undefined));
  if (!isStaleArchive && !isStaleCertificate && !isStaleMockScore) return plan;

  const { archivedAt, certificateEarnedAt, bestMockScore, ...rest } = plan;
  return {
    ...rest,
    ...(archivedAt && !isStaleArchive ? { archivedAt } : {}),
    ...(certificateEarnedAt && !isStaleCertificate ? { certificateEarnedAt } : {}),
    ...(bestMockScore !== undefined && !isStaleMockScore ? { bestMockScore } : {}),
  };
}

function mergeExamPrep(
  rawLocal: ExamPrepPlan | undefined,
  rawCloud: ExamPrepPlan | undefined
): ExamPrepPlan | undefined {
  const local = rawLocal && dropStalePlanFields(rawLocal);
  const cloud = rawCloud && dropStalePlanFields(rawCloud);
  if (!local || !cloud) return local || cloud;
  if (local.id !== cloud.id) {
    return Date.parse(cloud.createdAt) >= Date.parse(local.createdAt) ? cloud : local;
  }

  const certificateEarnedAt = earliestIso(local.certificateEarnedAt, cloud.certificateEarnedAt);
  const archivedAt = earliestIso(local.archivedAt, cloud.archivedAt);
  const hasMockScore = local.bestMockScore !== undefined || cloud.bestMockScore !== undefined;
  const cloudDays = cloud.days || [];

  return {
    ...local,
    days: (local.days || []).map((d) =>
      mergeExamDay(d, cloudDays.find((c) => c.dayIndex === d.dayIndex))
    ),
    ...(hasMockScore
      ? { bestMockScore: Math.max(local.bestMockScore ?? 0, cloud.bestMockScore ?? 0) }
      : {}),
    ...(certificateEarnedAt ? { certificateEarnedAt } : {}),
    ...(archivedAt ? { archivedAt } : {}),
    ...(local.madeWithPro || cloud.madeWithPro ? { madeWithPro: true } : {}),
  };
}

/** The later of two optional ISO timestamps. */
function latestIso(a: string | undefined, b: string | undefined): string | undefined {
  if (!a || !b) return a || b;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

function mergeWordList(local: CustomWordList, cloud: CustomWordList): CustomWordList {
  const archivedAt = earliestIso(local.archivedAt, cloud.archivedAt);
  const lastPracticedAt = latestIso(local.lastPracticedAt, cloud.lastPracticedAt);
  const lastRewardedDateStr = [local.lastRewardedDateStr, cloud.lastRewardedDateStr]
    .filter((d): d is string => Boolean(d))
    .sort()
    .pop();
  const hasBestScore = local.bestScore !== undefined || cloud.bestScore !== undefined;
  return {
    ...local,
    items: archivedAt ? [] : local.items.length ? local.items : cloud.items || [],
    ...(hasBestScore ? { bestScore: Math.max(local.bestScore ?? 0, cloud.bestScore ?? 0) } : {}),
    ...(lastPracticedAt ? { lastPracticedAt } : {}),
    ...(lastRewardedDateStr ? { lastRewardedDateStr } : {}),
    ...(archivedAt ? { archivedAt } : {}),
  };
}

/**
 * Union of both devices' word lists by id. The same list keeps the best score and latest
 * practice, and stays deleted once either device archived it.
 */
function mergeCustomWordLists(
  local: CustomWordList[] | undefined,
  cloud: CustomWordList[] | undefined
): CustomWordList[] | undefined {
  if (!local || !cloud) return local || cloud;
  const cloudById = new Map(cloud.map((l) => [l.id, l]));
  const localIds = new Set(local.map((l) => l.id));
  return [
    ...local.map((l) => {
      const match = cloudById.get(l.id);
      return match ? mergeWordList(l, match) : l;
    }),
    ...cloud.filter((c) => !localIds.has(c.id)),
  ];
}

/**
 * Drawn stickers from both devices by id. A sticker deleted on either device stays deleted, with
 * its picture emptied.
 */
function mergeDrawnStickers(
  local: DrawnSticker[] | undefined,
  cloud: DrawnSticker[] | undefined
): DrawnSticker[] | undefined {
  if (!local || !cloud) return local || cloud;
  const cloudById = new Map(cloud.map((s) => [s.id, s]));
  const localIds = new Set(local.map((s) => s.id));
  return archiveOverflowStickers([
    ...local.map((sticker) => {
      const match = cloudById.get(sticker.id);
      const archivedAt = earliestIso(sticker.archivedAt, match?.archivedAt);
      return archivedAt ? archiveSticker(sticker, archivedAt) : sticker;
    }),
    ...cloud.filter((s) => !localIds.has(s.id)),
  ]);
}

/**
 * Two offline devices can each draw MAX_DRAWN_STICKERS, so the merge keeps only the newest ones
 * active and archives the rest. archivedAt is the newest createdAt among the active stickers, so
 * every device computes the same result and the profile stays within Firestore's size limit.
 */
function archiveOverflowStickers(stickers: DrawnSticker[]): DrawnSticker[] {
  const active = stickers.filter((s) => !s.archivedAt);
  if (active.length <= MAX_DRAWN_STICKERS) return stickers;
  const newestFirst = [...active].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)
  );
  const keptIds = new Set(newestFirst.slice(0, MAX_DRAWN_STICKERS).map((s) => s.id));
  const archivedAt = newestFirst[0].createdAt;
  return stickers.map((s) =>
    s.archivedAt || keptIds.has(s.id) ? s : archiveSticker(s, archivedAt)
  );
}

/** Per game, the best score from either device. */
function mergeBestScores(
  local: Record<string, number> | undefined,
  cloud: Record<string, number> | undefined
): Record<string, number> | undefined {
  if (!local || !cloud) return local || cloud;
  const keys = Array.from(new Set([...Object.keys(local), ...Object.keys(cloud)]));
  return Object.fromEntries(keys.map((key) => [key, Math.max(local[key] ?? 0, cloud[key] ?? 0)]));
}

/** Dreams from both devices by id, newest first, capped like the journal itself. */
function mergeDreamJournal(
  local: DreamEntry[] | undefined,
  cloud: DreamEntry[] | undefined
): DreamEntry[] | undefined {
  if (!local || !cloud) return local || cloud;
  const byId = new Map([...cloud, ...local].map((entry) => [entry.id, entry]));
  return keepNewestEntries(Array.from(byId.values()));
}

/** Per key, the later YYYY-MM-DD date, so a daily reward given on either device stays given. */
function mergeLatestDates(
  local: Record<string, string> | undefined,
  cloud: Record<string, string> | undefined
): Record<string, string> | undefined {
  if (!local || !cloud) return local || cloud;
  const keys = Array.from(new Set([...Object.keys(local), ...Object.keys(cloud)]));
  return Object.fromEntries(keys.map((key) => [key, [local[key] || '', cloud[key] || ''].sort().pop() as string]));
}

/**
 * The later day wins; the same day unions the items worn on both devices, keeps the most voice
 * namings, and a given reward stays given.
 */
function mergeDressUpDay(
  local: DressUpDay | undefined,
  cloud: DressUpDay | undefined
): DressUpDay | undefined {
  if (!local || !cloud) return local || cloud;
  if (local.dateStr !== cloud.dateStr) return local.dateStr > cloud.dateStr ? local : cloud;
  const hasIds = Boolean(local.wornItemIds || cloud.wornItemIds);
  const wornItemIds = Array.from(new Set([...(local.wornItemIds || []), ...(cloud.wornItemIds || [])]));
  // A day saved before wornItemIds existed only has its count
  const legacyCounts = [local, cloud].filter((day) => !day.wornItemIds).map((day) => day.namedCount);
  return {
    dateStr: local.dateStr,
    namedCount: Math.max(wornItemIds.length, ...legacyCounts),
    voiceCount: Math.max(local.voiceCount, cloud.voiceCount),
    isRewarded: local.isRewarded || cloud.isRewarded,
    ...(hasIds ? { wornItemIds } : {}),
  };
}

/**
 * The newer room layout and outfit win (each is a single arrangement, so slots are not mixed),
 * while the items the learner has already named and today's dress-up progress are kept from both.
 */
function mergeRoom(
  local: LearnerRoom | undefined,
  cloud: LearnerRoom | undefined
): LearnerRoom | undefined {
  if (!local || !cloud) return local || cloud;
  const localTime = Date.parse(local.updatedAt) || 0;
  const cloudTime = Date.parse(cloud.updatedAt) || 0;
  const newer = cloudTime > localTime ? cloud : local;
  const dressUpDay = mergeDressUpDay(local.dressUpDay, cloud.dressUpDay);
  const activityRewardDates = mergeLatestDates(local.activityRewardDates, cloud.activityRewardDates);
  const dreamJournal = mergeDreamJournal(local.dreamJournal, cloud.dreamJournal);
  const gameBestScores = mergeBestScores(local.gameBestScores, cloud.gameBestScores);
  const drawnStickers = mergeDrawnStickers(local.drawnStickers, cloud.drawnStickers);
  return {
    ...newer,
    namedItemIds: Array.from(new Set([...(local.namedItemIds || []), ...(cloud.namedItemIds || [])])),
    ...(dressUpDay ? { dressUpDay } : {}),
    ...(activityRewardDates ? { activityRewardDates } : {}),
    ...(dreamJournal ? { dreamJournal } : {}),
    ...(gameBestScores ? { gameBestScores } : {}),
    ...(drawnStickers ? { drawnStickers } : {}),
  };
}

/**
 * The newer toggle wins. The earlier-claimed friend code is kept, so both devices end up with the
 * same code; a code claimed by the other device still points to this learner, so it stays valid.
 */
function mergeFriendsHub(
  local: FriendsHubState | undefined,
  cloud: FriendsHubState | undefined
): FriendsHubState | undefined {
  if (!local || !cloud) return local || cloud;
  const newer = (Date.parse(cloud.updatedAt) || 0) > (Date.parse(local.updatedAt) || 0) ? cloud : local;
  const codeOwner = [local, cloud]
    .filter((hub) => hub.friendCode)
    .sort((a, b) => (a.friendCodeCreatedAt || '').localeCompare(b.friendCodeCreatedAt || ''))[0];
  const contestFinishDay = mergeContestFinishDay(local.contestFinishDay, cloud.contestFinishDay);
  const contestHistory = mergeContestHistory(local.contestHistory, cloud.contestHistory);
  return {
    ...newer,
    ...(codeOwner
      ? { friendCode: codeOwner.friendCode, friendCodeCreatedAt: codeOwner.friendCodeCreatedAt }
      : {}),
    ...(contestFinishDay ? { contestFinishDay } : {}),
    ...(contestHistory ? { contestHistory } : {}),
  };
}

/** The later day wins; the same day keeps the higher count, so a given reward stays given. */
function mergeContestFinishDay(
  local: FriendsHubState['contestFinishDay'],
  cloud: FriendsHubState['contestFinishDay']
): FriendsHubState['contestFinishDay'] {
  if (!local || !cloud) return local || cloud;
  if (local.dateStr !== cloud.dateStr) return local.dateStr > cloud.dateStr ? local : cloud;
  return { dateStr: local.dateStr, count: Math.max(local.count, cloud.count) };
}

/** Contest records from both devices by contest, newest first; a contest is recorded only once. */
function mergeContestHistory(
  local: ContestRecord[] | undefined,
  cloud: ContestRecord[] | undefined
): ContestRecord[] | undefined {
  if (!local || !cloud) return local || cloud;
  const byId = new Map<string, ContestRecord>();
  // The earlier record of a contest wins, so its diamonds are counted once
  for (const record of [...local, ...cloud].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))) {
    if (!byId.has(record.contestId)) byId.set(record.contestId, record);
  }
  return Array.from(byId.values())
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || a.contestId.localeCompare(b.contestId))
    .slice(0, MAX_CONTEST_HISTORY);
}

/**
 * Strips any `undefined` keys recursively before sending to Firestore.
 */
function sanitizeForFirestore<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * The profile after sign-in when the cloud already has one. The fresh default only fills gaps:
 * its welcome diamonds must not count, or every sign-in would top a spent-down balance up to
 * the welcome gift (the merge keeps the larger plain balance while there is no ledger).
 */
export function buildLoginProfile(
  cleanDefaultProfile: LearnerProfile,
  cloudData: Partial<LearnerProfile>
): LearnerProfile {
  const base: LearnerProfile = {
    ...cleanDefaultProfile,
    stats: { ...cleanDefaultProfile.stats, diamonds: 0 },
  };
  return mergeLearnerProfiles(base, cloudData);
}

/**
 * The learner's document for sign-in. It comes from the server: a cache cleared (or filled by an
 * older session) must never answer "no profile". Offline, a cached copy that exists still opens
 * the app; with nothing cached the error reaches the retry screen. A permission refusal (an account
 * that is not, or no longer, allowed) always reaches the caller.
 */
async function readLoginSnapshot(docRef: DocumentReference) {
  try {
    return await getDocFromServer(docRef);
  } catch (error) {
    // A refusal is not an outage: a locked-out account must not open on a copy cached earlier
    if ((error as { code?: unknown })?.code === 'permission-denied') throw error;
    const cached = await getDocFromCache(docRef).catch(() => null);
    if (cached?.exists()) return cached;
    throw error;
  }
}

/**
 * Loads or initializes the learner profile when signing in:
 * - If a cloud document exists for this user, loads it as the source of truth.
 * - If this is a brand-new user (no cloud document yet), initializes a clean-slate profile. The
 *   document is created in a transaction that re-checks it, so a default never lands on a profile
 *   that exists (an earlier sign-in bug reset a learner's progress that way).
 */
export async function migrateAndSyncProfileOnLogin(
  uid: string,
  cleanDefaultProfile: LearnerProfile
): Promise<LearnerProfile> {
  if (!db) return cleanDefaultProfile;

  const docRef = doc(db, LEARNERS_COLLECTION, uid);
  const snapshot = await readLoginSnapshot(docRef);
  if (snapshot.exists()) {
    return buildLoginProfile(cleanDefaultProfile, snapshot.data() as Partial<LearnerProfile>);
  }

  const sanitized = sanitizeForFirestore(cleanDefaultProfile);
  return runTransaction(db, async (transaction) => {
    const latest = await transaction.get(docRef);
    if (latest.exists()) return buildLoginProfile(cleanDefaultProfile, latest.data() as Partial<LearnerProfile>);
    transaction.set(docRef, sanitized);
    return sanitized;
  });
}

/**
 * Saves the latest LearnerProfile to Firestore (`learners/{uid}`).
 */
export async function saveProfileToFirestore(
  uid: string,
  profile: LearnerProfile
): Promise<void> {
  if (!db) return;
  const docRef = doc(db, LEARNERS_COLLECTION, uid);
  // Sticker pictures live in learners/{uid}/stickers, never in the profile document
  const sanitized = sanitizeForFirestore({
    ...stripStickerImages(profile),
    updatedAt: new Date().toISOString(),
  });
  const batch = writeBatch(db);
  batch.set(docRef, sanitized, { merge: true });
  // A merge keeps keys the profile no longer has, so an item taken out of the room (or moved to a
  // new placement key) or a piece of clothing taken off would come back from the cloud, and a new
  // exam plan would keep the old plan's archive and certificate. A new day's counters would keep
  // yesterday's quest list and kind counts under today's date. These maps are written as a whole.
  if (sanitized.examPrep) {
    batch.update(docRef, { examPrep: sanitized.examPrep });
  }
  if (sanitized.dailyCounters) {
    batch.update(docRef, { dailyCounters: sanitized.dailyCounters });
  }
  if (sanitized.room) {
    batch.update(docRef, {
      'room.placements': sanitized.room.placements ?? {},
      'room.positions': sanitized.room.positions ?? deleteField(),
      'room.outfit': sanitized.room.outfit ?? deleteField(),
    });
  }
  await batch.commit();
}
