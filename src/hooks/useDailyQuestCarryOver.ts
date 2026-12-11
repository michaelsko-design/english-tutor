import { useCallback, useEffect, useState } from 'react';
import { settleEarlierDayQuests } from '../data/progressRewards';
import { launchDiamondFlight } from '../services/diamondFlight';
import type { LearnerProfile } from '../types/learner';
import { toLocalDateStr } from '../utils/dates';

interface DailyQuestCarryOverOptions {
  /** The cloud profile loaded (or there is no cloud): settling before it would pay from a default */
  isReady: boolean;
  /** The stored counters' day, so a profile that arrives from the cloud is checked again */
  countersDateStr: string | undefined;
  getLatestProfile: () => LearnerProfile;
  onUpdateProfile: (profile: LearnerProfile) => void;
}

/**
 * On a new day, pays the last day's finished but uncollected quests (data/progressRewards.ts) once
 * the profile is ready, and again whenever the app comes back to the screen (a phone left open
 * overnight). Returns the diamonds just carried over, for the note, until it is dismissed.
 */
export function useDailyQuestCarryOver({
  isReady,
  countersDateStr,
  getLatestProfile,
  onUpdateProfile,
}: DailyQuestCarryOverOptions): { carriedDiamonds: number; dismiss: () => void } {
  const [carriedDiamonds, setCarriedDiamonds] = useState(0);

  useEffect(() => {
    if (!isReady) return undefined;
    const settle = () => {
      const latest = getLatestProfile();
      if (!latest.isOnboarded) return;
      const result = settleEarlierDayQuests(latest, toLocalDateStr(new Date()));
      if (result.profile === latest) return;
      // Held before the balance changes, so the HUD counts the gems up as they land
      if (result.carriedDiamonds > 0) launchDiamondFlight(result.carriedDiamonds, null);
      onUpdateProfile(result.profile);
      if (result.carriedDiamonds > 0) setCarriedDiamonds((shown) => shown + result.carriedDiamonds);
    };
    settle();
    const settleWhenVisible = () => {
      if (document.visibilityState === 'visible') settle();
    };
    document.addEventListener('visibilitychange', settleWhenVisible);
    return () => document.removeEventListener('visibilitychange', settleWhenVisible);
    // getLatestProfile and onUpdateProfile read refs and state setters only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, countersDateStr]);

  const dismiss = useCallback(() => setCarriedDiamonds(0), []);
  return { carriedDiamonds, dismiss };
}
