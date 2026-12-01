import { useEffect, useState } from 'react';
import type { LearnerProfile } from '../types/learner';
import { auth } from '../services/firebase';
import { enableReminder, getNotificationPermission, getReminderSupport, isReminderOn } from '../services/push/pushSubscription';
import {
  trackReminderAskShown,
  trackReminderDeclined,
  trackReminderResult,
  type ReminderAskScreenSource,
} from '../services/push/reminderOptIn';
import { recordReminderAsk } from '../data/reminderAsk';
import { toLocalDateStr } from '../utils/dates';
import { getReminderFacts } from './useReminderSync';

/**
 * Where the daily-reminder ask stands:
 * - `checking`: asking the server whether the reminder is already on;
 * - `unavailable`: nothing to ask (a guest, an unsupported or blocked browser, the reminder already on,
 *   or the check failed or took too long); records no ask;
 * - `ask` / `install` (iPhone outside the Home Screen app) / `blocked` (refused at the browser's prompt) / `done`.
 */
export type ReminderAskView = 'checking' | 'unavailable' | 'ask' | 'install' | 'blocked' | 'done';

export interface ReminderAskFlow {
  view: ReminderAskView;
  isBusy: boolean;
  errorHe: string | null;
  /** "Yes": the browser's own prompt, then `done`, `blocked` or an error on the ask */
  enable: () => Promise<void>;
  /** Ends the ask: records it (and a decline) on the profile, then `onFinished` */
  finish: (isDeclined: boolean) => void;
}

interface ReminderAskFlowOptions {
  profile: LearnerProfile;
  source: ReminderAskScreenSource;
  onUpdateProfile: (updated: LearnerProfile) => void;
  onFinished: () => void;
}

/** A server check that hangs must not keep a child waiting on the ask */
export const REMINDER_CHECK_TIMEOUT_MS = 4000;

function getSignedInUid(): string | null {
  const user = auth?.currentUser ?? null;
  return user && !user.isAnonymous ? user.uid : null;
}

/** What can be decided without the server, so nothing flickers on the first paint */
function getInitialView(uid: string | null): ReminderAskView {
  const support = getReminderSupport();
  if (!uid || support === 'unsupported' || getNotificationPermission() === 'denied') return 'unavailable';
  return support === 'needs-install' ? 'install' : 'checking';
}

/**
 * The daily-reminder ask's logic, shared by the full-screen ask (ReminderAskScreen: asks 2 and 3, the
 * installed app) and the first-win celebration, which asks inline (ask 1, onboarding audit step 6).
 * Decided once, when the ask first shows.
 */
export function useReminderAskFlow({ profile, source, onUpdateProfile, onFinished }: ReminderAskFlowOptions): ReminderAskFlow {
  const [uid] = useState(getSignedInUid);
  const [view, setView] = useState<ReminderAskView>(() => getInitialView(uid));
  const [isBusy, setIsBusy] = useState(false);
  const [errorHe, setErrorHe] = useState<string | null>(null);

  useEffect(() => {
    if (view === 'install') {
      trackReminderAskShown();
      return undefined;
    }
    if (view !== 'checking' || !uid) return undefined;
    let isCancelled = false;
    const timer = setTimeout(() => {
      if (!isCancelled) setView('unavailable');
      isCancelled = true;
    }, REMINDER_CHECK_TIMEOUT_MS);
    isReminderOn(uid)
      .then((isOn) => {
        if (isCancelled) return;
        clearTimeout(timer);
        if (isOn) {
          setView('unavailable');
          return;
        }
        trackReminderAskShown();
        setView('ask');
      })
      .catch(() => {
        if (isCancelled) return;
        clearTimeout(timer);
        setView('unavailable');
      });
    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
    // Decided once, when the ask first shows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (isDeclined: boolean) => {
    if (isDeclined) trackReminderDeclined();
    onUpdateProfile(recordReminderAsk(profile, toLocalDateStr(new Date()), isDeclined));
    onFinished();
  };

  const enable = async () => {
    if (!uid) return;
    setIsBusy(true);
    setErrorHe(null);
    const result = await enableReminder(uid, getReminderFacts(profile));
    setIsBusy(false);
    trackReminderResult(source, result);
    if (result.ok) setView('done');
    else if (result.reason === 'denied') setView('blocked');
    else setErrorHe(result.errorHe);
  };

  return { view, isBusy, errorHe, enable, finish };
}
