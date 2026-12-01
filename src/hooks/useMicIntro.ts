import { useCallback, useEffect, useState } from 'react';
import { shouldShowMicIntro, type MicPermission } from '../data/micPrompt';
import { getSpeechRecognitionApi } from '../utils/speechRecognitionApi';

/** This device showed the mic intro (used only where the browser can't tell the mic's state) */
export const MIC_INTRO_SEEN_KEY = 'english_tutor_mic_intro_seen';

function readHasSeenIntro(): boolean {
  try {
    return localStorage.getItem(MIC_INTRO_SEEN_KEY) === '1';
  } catch {
    // Storage blocked (private mode): show the intro, as on a first visit
    return false;
  }
}

function writeHasSeenIntro(): void {
  try {
    localStorage.setItem(MIC_INTRO_SEEN_KEY, '1');
  } catch {
    // Storage blocked: the intro may show again next time, which is harmless
  }
}

function toMicPermission(state: string): MicPermission {
  return state === 'granted' || state === 'denied' || state === 'prompt' ? state : 'unknown';
}

export interface MicIntro {
  /** The friendly card before the browser's mic question (onboarding audit step 5) */
  showsIntro: boolean;
  /** The browser already says no: the voice step opens on the kind refusal card */
  isDenied: boolean;
  /** The browser's answer has been read (or found unreadable) */
  isChecked: boolean;
  /** The learner tapped the card: the mic opens and the browser asks */
  dismiss: () => void;
}

/**
 * Reads the mic permission (and follows its changes) to decide whether the voice step first shows
 * the friendly intro card. Nothing is asked here: `permissions.query` only reads the state.
 */
export function useMicIntro(): MicIntro {
  const [permission, setPermission] = useState<MicPermission | null>(null);
  const [hasSeenIntro, setHasSeenIntro] = useState(readHasSeenIntro);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    let isActive = true;
    let status: PermissionStatus | null = null;
    const permissions = typeof navigator === 'undefined' ? undefined : navigator.permissions;
    if (!permissions?.query) {
      setPermission('unknown');
      return undefined;
    }
    permissions
      .query({ name: 'microphone' as PermissionName })
      .then((result) => {
        if (!isActive) return;
        status = result;
        setPermission(toMicPermission(result.state));
        result.onchange = () => setPermission(toMicPermission(result.state));
      })
      // Firefox and older Safari don't know the 'microphone' name
      .catch(() => isActive && setPermission('unknown'));
    return () => {
      isActive = false;
      if (status) status.onchange = null;
    };
  }, []);

  const dismiss = useCallback(() => {
    setIsDismissed(true);
    setHasSeenIntro(true);
    writeHasSeenIntro();
  }, []);

  const isChecked = permission !== null;
  const showsIntro =
    isChecked &&
    !isDismissed &&
    shouldShowMicIntro({ isSupported: Boolean(getSpeechRecognitionApi()), permission, hasSeenIntro });

  return { showsIntro, isDenied: permission === 'denied', isChecked, dismiss };
}
