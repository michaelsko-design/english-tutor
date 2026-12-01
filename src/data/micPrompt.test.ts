import { describe, expect, it } from 'vitest';
import { inflectHebrew } from '../utils/hebrewGender';
import {
  getVoiceMicState,
  MIC_BLOCKED_HE,
  MIC_BLOCKED_SKIPPED_HE,
  MIC_INTRO_HE,
  MIC_SPOKEN_LINES_HE,
  shouldShowMicIntro,
} from './micPrompt';

describe('shouldShowMicIntro', () => {
  it('shows the friendly card before the browser will ask', () => {
    expect(shouldShowMicIntro({ isSupported: true, permission: 'prompt', hasSeenIntro: false })).toBe(true);
    // The browser asks every time until the learner answers it, so the card shows again too
    expect(shouldShowMicIntro({ isSupported: true, permission: 'prompt', hasSeenIntro: true })).toBe(true);
  });

  it('does not show once the browser has its answer', () => {
    expect(shouldShowMicIntro({ isSupported: true, permission: 'granted', hasSeenIntro: false })).toBe(false);
    expect(shouldShowMicIntro({ isSupported: true, permission: 'denied', hasSeenIntro: false })).toBe(false);
  });

  it('shows once per device where the browser cannot tell', () => {
    expect(shouldShowMicIntro({ isSupported: true, permission: 'unknown', hasSeenIntro: false })).toBe(true);
    expect(shouldShowMicIntro({ isSupported: true, permission: 'unknown', hasSeenIntro: true })).toBe(false);
  });

  it('never shows where speech can not be heard at all (the browser will not ask)', () => {
    expect(shouldShowMicIntro({ isSupported: false, permission: 'prompt', hasSeenIntro: false })).toBe(false);
  });
});

describe('getVoiceMicState', () => {
  it('a refused mic wins over the intro', () => {
    expect(getVoiceMicState({ showsIntro: true, isRefused: true })).toBe('blocked');
  });

  it('shows the intro, else the plain mic', () => {
    expect(getVoiceMicState({ showsIntro: true, isRefused: false })).toBe('intro');
    expect(getVoiceMicState({ showsIntro: false, isRefused: false })).toBe('ready');
  });
});

describe('mic prompt copy', () => {
  it('is gender-neutral plural, the same for girls and boys', () => {
    MIC_SPOKEN_LINES_HE.forEach((line) => {
      expect(inflectHebrew(line, 'girl')).toBe(line);
      expect(inflectHebrew(line, 'boy')).toBe(line);
    });
  });

  it('tells the child what the browser will ask and which button to press', () => {
    expect(MIC_INTRO_HE).toContain('מיקרופון');
    expect(MIC_INTRO_HE).toContain('אישור');
  });

  it('is kind about a refusal: nothing technical, and speaking can wait', () => {
    expect(MIC_BLOCKED_HE).not.toMatch(/חסומה|שורת הכתובת|דפדפן/);
    expect(MIC_BLOCKED_HE).toContain('בפעם הבאה');
    expect(MIC_BLOCKED_SKIPPED_HE).toContain('בפעם הבאה');
  });

  it('lists every line read aloud to grades 1–2 (the clip corpus renders these)', () => {
    expect(MIC_SPOKEN_LINES_HE).toEqual([MIC_INTRO_HE, MIC_BLOCKED_HE, MIC_BLOCKED_SKIPPED_HE]);
  });
});
