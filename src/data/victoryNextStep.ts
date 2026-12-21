import { CurriculumUnit, MissionNode } from './curriculum';
import { getSuggestedMission } from './milestones';

/**
 * After this many missions in one local day the victory screen closes the day kindly instead of
 * offering another mission: a healthy stopping point for children (no endless "one more").
 */
export const DAILY_STOP_MISSIONS = 3;

export type VictoryNextStep =
  | { kind: 'next'; mission: MissionNode; isReplay: boolean }
  /**
   * "Done for today", naming the mission waiting tomorrow (null when every mission has stars); on a new
   * learner's first day it also shows tomorrow's closed chest (`isTomorrowChestWaiting`, data/welcomeBack.ts)
   */
  | { kind: 'rest'; tomorrow: MissionNode | null; hasTomorrowChest: boolean }
  | { kind: 'none' };

export interface VictoryNextStepInput {
  /** The units the learner may play (Pro units already filtered out) */
  units: CurriculumUnit[];
  /** Mission stars including the mission just finished */
  progressAfter: Record<string, number>;
  /** Missions finished today including the one just finished */
  missionsTodayAfter: number;
  /** The learner's very first mission: the first-win screen follows, so no next step */
  isFirstMission: boolean;
  /** A new learner's first day with the welcome-back gift still to come (`isTomorrowChestWaiting`) */
  isTomorrowChestWaiting: boolean;
}

/** What the mission victory screen offers next: the next mission, a "done for today", or nothing. */
export function getVictoryNextStep(input: VictoryNextStepInput): VictoryNextStep {
  const { units, progressAfter, missionsTodayAfter, isFirstMission, isTomorrowChestWaiting } = input;
  if (isFirstMission) return { kind: 'none' };

  const allMissions = units.flatMap((unit) => unit.missions);
  const hasUnstarted = allMissions.some((mission) => (progressAfter[mission.id] || 0) === 0);
  const suggested = hasUnstarted ? getSuggestedMission(units, progressAfter).mission : null;

  // The stop names tomorrow's mission: something to look forward to, never a push to play today
  if (missionsTodayAfter >= DAILY_STOP_MISSIONS) {
    return { kind: 'rest', tomorrow: suggested, hasTomorrowChest: isTomorrowChestWaiting };
  }
  if (!suggested) return { kind: 'none' };
  return { kind: 'next', mission: suggested, isReplay: (progressAfter[suggested.id] || 0) > 0 };
}
