/**
 * Per-device and per-session preference for voice-speaking (`voice-speak`) steps.
 *
 * When a learner refuses the microphone (`mic_denied`), the browser doesn't support speech
 * recognition (`unsupported`), or the app is opened inside an in-app browser (WhatsApp,
 * Instagram, Facebook, TikTok, etc.) where the mic is usually blocked, we stop re-prompting
 * on every mission. Learners can always re-enable or disable voice steps manually in Settings.
 */

/** Persistent device preference (`'1'` = off, `'0'` = explicitly on, unset = auto). */
export const VOICE_STEPS_DISABLED_KEY = 'english_tutor_voice_steps_disabled';
/** Session mute set after `mic_denied` / `unsupported` so later missions don't re-prompt. */
export const VOICE_MUTED_SESSION_KEY = 'english_tutor_voice_muted_session';

export type VoiceStepsState = 'enabled' | 'disabled' | 'muted-session' | 'in-app-browser';

const IN_APP_BROWSER_UA = /WhatsApp|FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|BytedanceWebview|Musical_ly|TikTok/i;
const BADGE_STEP_NUMBER = /\d+\/\d+/;

function readStorage(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStorage(storage: Storage | undefined, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Storage blocked (e.g. private browsing): ignore
  }
}

function removeStorage(storage: Storage | undefined, key: string): void {
  try {
    storage?.removeItem(key);
  } catch {
    // Storage blocked: ignore
  }
}

function getLocalStorage(): Storage | undefined {
  return typeof window !== 'undefined' ? window.localStorage : undefined;
}

function getSessionStorage(): Storage | undefined {
  return typeof window !== 'undefined' ? window.sessionStorage : undefined;
}

/** True when running inside a social/messaging in-app webview where the mic is typically blocked. */
export function isInAppBrowser(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): boolean {
  return IN_APP_BROWSER_UA.test(userAgent);
}

/** Current effective state of voice-speaking steps on this device/session. */
export function getVoiceStepsState(userAgent?: string): VoiceStepsState {
  const pref = readStorage(getLocalStorage(), VOICE_STEPS_DISABLED_KEY);
  if (pref === '1') return 'disabled';
  if (readStorage(getSessionStorage(), VOICE_MUTED_SESSION_KEY) === '1') return 'muted-session';
  if (pref === '0') return 'enabled';
  if (isInAppBrowser(userAgent)) return 'in-app-browser';
  return 'enabled';
}

/** Whether missions and word lists should omit `voice-speak` steps right now. */
export function shouldSkipVoiceSteps(userAgent?: string): boolean {
  return getVoiceStepsState(userAgent) !== 'enabled';
}

/** Auto-pause voice steps for the rest of this session after a mic refusal or unsupported error. */
export function muteVoiceForSession(): void {
  writeStorage(getSessionStorage(), VOICE_MUTED_SESSION_KEY, '1');
}

/** Explicitly enable or disable voice steps from Settings (clears any session mute when enabling). */
export function setVoiceStepsEnabled(enabled: boolean): void {
  if (enabled) {
    writeStorage(getLocalStorage(), VOICE_STEPS_DISABLED_KEY, '0');
    removeStorage(getSessionStorage(), VOICE_MUTED_SESSION_KEY);
  } else {
    writeStorage(getLocalStorage(), VOICE_STEPS_DISABLED_KEY, '1');
  }
}

/**
 * Removes `voice-speak` steps from a step list and renumbers `badgeLabelHe` (`1/4`..`4/4`).
 * Falls back to the original steps if removing `voice-speak` would leave zero steps.
 */
export function omitVoiceSteps<T extends { type: string; badgeLabelHe?: string }>(steps: readonly T[]): T[] {
  const filtered = steps.filter((step) => step.type !== 'voice-speak');
  if (filtered.length === 0) return [...steps];
  const total = filtered.length;
  return filtered.map((step, idx) =>
    step.badgeLabelHe !== undefined
      ? { ...step, badgeLabelHe: step.badgeLabelHe.replace(BADGE_STEP_NUMBER, `${idx + 1}/${total}`) }
      : step
  );
}
