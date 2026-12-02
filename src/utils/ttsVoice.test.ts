import { describe, expect, it } from 'vitest';
import { getFallbackPitch, pickHebrewVoice, pickVoice, type VoiceInfo } from './ttsVoice';

describe('getFallbackPitch', () => {
  it('leaves the pitch alone when a female voice was found', () => {
    expect(getFallbackPitch(true)).toBe(1);
  });

  it('raises the pitch of the device default when no female voice matched', () => {
    expect(getFallbackPitch(false)).toBeGreaterThan(1);
  });
});

const v = (name: string, lang = 'en-US'): VoiceInfo => ({ name, lang });

describe('pickVoice', () => {
  const voices = [
    v('Microsoft David - English (United States)'),
    v('Microsoft Zira - English (United States)'),
    v('Google UK English Female', 'en-GB'),
    v('Carmit', 'he-IL'),
  ];

  it('picks a female voice, never a male one', () => {
    expect(pickVoice(voices)?.name).toContain('Zira');
  });

  it('prefers en-US over en-GB among female voices', () => {
    const list = [v('Google UK English Female', 'en-GB'), v('Samantha')];
    expect(pickVoice(list)?.name).toBe('Samantha');
  });

  it('prefers natural neural voices', () => {
    const list = [v('Microsoft Zira - English (United States)'), v('Microsoft Aria Online (Natural) - English (United States)')];
    expect(pickVoice(list)?.name).toContain('Aria');
  });

  it('ignores non-English voices', () => {
    expect(pickVoice([v('Samantha', 'es-ES')])).toBeNull();
  });

  it('returns null for an empty list or no match', () => {
    expect(pickVoice([])).toBeNull();
    expect(pickVoice([v('Robot 9000')])).toBeNull();
    expect(pickVoice([v('Microsoft David - English (United States)')])).toBeNull();
  });

  it('recognizes Android Google TTS voices by their code', () => {
    const list = [v('en-us-x-sfg-local'), v('en-us-x-iom-local'), v('en-us-x-tpc-network')];
    expect(pickVoice(list)?.name).not.toBe('en-us-x-iom-local');
    expect(pickVoice(list)).not.toBeNull();
  });

  it('does not treat a female voice as male', () => {
    expect(pickVoice([v('Google UK English Female', 'en-GB')])?.name).toBe('Google UK English Female');
  });
});

describe('pickHebrewVoice', () => {
  it('finds a Hebrew device voice (he or the old iw code), or none', () => {
    expect(pickHebrewVoice([{ name: 'Zira', lang: 'en-US' }, { name: 'Carmit', lang: 'he-IL' }])?.name).toBe('Carmit');
    expect(pickHebrewVoice([{ name: 'Google עברית', lang: 'iw_IL' }])?.name).toBe('Google עברית');
    expect(pickHebrewVoice([{ name: 'Zira', lang: 'en-US' }])).toBeNull();
  });
});
