// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  VOICE_MUTED_SESSION_KEY,
  VOICE_STEPS_DISABLED_KEY,
  getVoiceStepsState,
  isInAppBrowser,
  muteVoiceForSession,
  omitVoiceSteps,
  setVoiceStepsEnabled,
  shouldSkipVoiceSteps,
} from './voiceStepsPref';

const SAFARI_IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const CHROME_ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const EDGE_DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0';
const SAMSUNG_UA =
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36';

describe('voiceStepsPref', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('isInAppBrowser', () => {
    it.each([
      ['WhatsApp', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 [WhatsApp/24.12.78]'],
      ['Instagram', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 Instagram 336.0.0'],
      ['Facebook FBAN', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) [FBAN/FBIOS;FBAV/468.0.0]'],
      ['Facebook FBAV', 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 [FB_IAB/FB4A;FBAV/468.0.0]'],
      ['TikTok', 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 BytedanceWebview/d8a21c6 TikTok/35.1'],
      ['Line', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Line/14.9.0'],
    ])('detects %s as an in-app browser', (_label, ua) => {
      expect(isInAppBrowser(ua)).toBe(true);
    });

    it.each([
      ['iOS Safari', SAFARI_IOS_UA],
      ['Android Chrome', CHROME_ANDROID_UA],
      ['Desktop Edge', EDGE_DESKTOP_UA],
      ['Samsung Internet', SAMSUNG_UA],
    ])('does not flag %s as an in-app browser', (_label, ua) => {
      expect(isInAppBrowser(ua)).toBe(false);
    });
  });

  describe('getVoiceStepsState & shouldSkipVoiceSteps', () => {
    it('defaults to enabled on standard browsers', () => {
      expect(getVoiceStepsState(CHROME_ANDROID_UA)).toBe('enabled');
      expect(shouldSkipVoiceSteps(CHROME_ANDROID_UA)).toBe(false);
    });

    it('returns in-app-browser and skips voice steps when inside WhatsApp', () => {
      const waUa = `${SAFARI_IOS_UA} WhatsApp/2.24`;
      expect(getVoiceStepsState(waUa)).toBe('in-app-browser');
      expect(shouldSkipVoiceSteps(waUa)).toBe(true);
    });

    it('allows manual override ON even inside an in-app browser', () => {
      const waUa = `${SAFARI_IOS_UA} WhatsApp/2.24`;
      setVoiceStepsEnabled(true);
      expect(localStorage.getItem(VOICE_STEPS_DISABLED_KEY)).toBe('0');
      expect(getVoiceStepsState(waUa)).toBe('enabled');
      expect(shouldSkipVoiceSteps(waUa)).toBe(false);
    });

    it('mutes for the session after muteVoiceForSession and clears mute on setVoiceStepsEnabled(true)', () => {
      muteVoiceForSession();
      expect(sessionStorage.getItem(VOICE_MUTED_SESSION_KEY)).toBe('1');
      expect(getVoiceStepsState(CHROME_ANDROID_UA)).toBe('muted-session');
      expect(shouldSkipVoiceSteps(CHROME_ANDROID_UA)).toBe(true);

      setVoiceStepsEnabled(true);
      expect(sessionStorage.getItem(VOICE_MUTED_SESSION_KEY)).toBeNull();
      expect(getVoiceStepsState(CHROME_ANDROID_UA)).toBe('enabled');
      expect(shouldSkipVoiceSteps(CHROME_ANDROID_UA)).toBe(false);
    });

    it('persists disabled state when setVoiceStepsEnabled(false) is called', () => {
      setVoiceStepsEnabled(false);
      expect(localStorage.getItem(VOICE_STEPS_DISABLED_KEY)).toBe('1');
      expect(getVoiceStepsState(CHROME_ANDROID_UA)).toBe('disabled');
      expect(shouldSkipVoiceSteps(CHROME_ANDROID_UA)).toBe(true);
    });
  });

  describe('omitVoiceSteps', () => {
    it('removes voice-speak steps and renumbers badgeLabelHe', () => {
      const steps = [
        { id: '1', type: 'meaning-match', badgeLabelHe: 'שלב 1/5 • בחירה' },
        { id: '2', type: 'spelling-magnet', badgeLabelHe: 'שלב 2/5 • איות' },
        { id: '3', type: 'voice-speak', badgeLabelHe: 'שלב 3/5 • דיבור' },
        { id: '4', type: 'sentence-builder', badgeLabelHe: 'שלב 4/5 • משפט' },
        { id: '5', type: 'meaning-match', badgeLabelHe: 'שלב 5/5 • סיכום' },
      ];

      const result = omitVoiceSteps(steps);
      expect(result.map((s) => s.id)).toEqual(['1', '2', '4', '5']);
      expect(result.map((s) => s.badgeLabelHe)).toEqual([
        'שלב 1/4 • בחירה',
        'שלב 2/4 • איות',
        'שלב 3/4 • משפט',
        'שלב 4/4 • סיכום',
      ]);
    });

    it('returns original steps if all steps are voice-speak', () => {
      const steps = [{ id: '1', type: 'voice-speak', badgeLabelHe: 'שלב 1/1' }];
      expect(omitVoiceSteps(steps)).toEqual(steps);
    });
  });
});
