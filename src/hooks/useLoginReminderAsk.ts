import { useEffect, useRef, useState } from 'react';
import { clearReminderAskSession, markAskedThisSession, wasAskedThisSession } from '../services/push/reminderAskSession';

/** Back in the app after this long in the background counts as a new login (the plan of 2026-12-12) */
export const REMINDER_REASK_AWAY_MS = 30 * 60 * 1000;

interface LoginReminderAskOptions {
  /** The signed-in learner's uid; null for a guest or nobody (they can't receive reminders) */
  uid: string | null;
  /** The learner is onboarded and their cloud profile has loaded, so the ask can be recorded */
  isReady: boolean;
  /** For tests: the clock */
  now?: () => number;
}

export interface LoginReminderAsk {
  /** The ask is due on this app open (the screen showing it decides when it fits) */
  isDue: boolean;
  /** The ask closed (any answer, or nothing to ask): not again until the next session */
  finish: () => void;
}

/**
 * The daily-reminder ask at sign-up and at every later login (owner decision 2026-12-12), until the
 * reminder is on. A login is a new app session, a sign-in after a sign-out (App clears the marks), or
 * coming back after `REMINDER_REASK_AWAY_MS` in the background. Whether there is something to ask
 * (reminder already on, unsupported or blocked browser) is decided by the ask itself
 * (hooks/useReminderAskFlow.ts), which closes at once if not.
 */
export function useLoginReminderAsk({ uid, isReady, now = Date.now }: LoginReminderAskOptions): LoginReminderAsk {
  // Re-renders after the session marks change, so the ask goes away or comes back
  const [, setVersion] = useState(0);
  const hiddenAtRef = useRef<number | null>(null);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = now();
        return;
      }
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = null;
      if (hiddenAt === null || now() - hiddenAt < REMINDER_REASK_AWAY_MS) return;
      clearReminderAskSession();
      setVersion((version) => version + 1);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [now]);

  const isDue = Boolean(uid) && isReady && !wasAskedThisSession(uid as string);
  const finish = () => {
    if (uid) markAskedThisSession(uid);
    setVersion((version) => version + 1);
  };
  return { isDue, finish };
}
