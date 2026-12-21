import { describe, expect, it } from 'vitest';
import { ATTRIBUTION_STORAGE_KEY, DIRECT_ATTRIBUTION, captureAttribution, getStoredAttribution, readAttribution } from './attribution';
import { normalizeCampaign, normalizeSource, unknownTagAsCampaign } from '../config/marketingSources';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('marketing sources', () => {
  it('keeps a listed source, lower-cased', () => {
    expect(normalizeSource('landing')).toBe('landing');
    expect(normalizeSource(' WA-Family ')).toBe('wa-family');
  });

  it('counts a missing tag as direct and an unknown one as other', () => {
    expect(normalizeSource(null)).toBe('direct');
    expect(normalizeSource('')).toBe('direct');
    expect(normalizeSource('<script>')).toBe('other');
  });

  it('keeps only a campaign of letters, digits and dashes', () => {
    expect(normalizeCampaign('Dec-Soft')).toBe('dec-soft');
    expect(normalizeCampaign('a b')).toBeNull();
    expect(normalizeCampaign('x'.repeat(25))).toBeNull();
    expect(normalizeCampaign(undefined)).toBeNull();
  });

  it('keeps a listed tag that a pasted link carries with an invisible mark or punctuation', () => {
    // Copied out of Hebrew text, a link can end in a direction mark (trim() keeps it) or a full stop
    expect(normalizeSource('wa-parents\u200f')).toBe('wa-parents');
    expect(normalizeSource('\u200ekid-share\u2069')).toBe('kid-share');
    expect(normalizeSource('wa-students.')).toBe('wa-students');
    expect(normalizeSource('fb!')).toBe('fb');
    expect(normalizeCampaign('launch\u200f')).toBe('launch');
    expect(normalizeCampaign('launch.')).toBe('launch');
  });

  it('still counts a tag made only of marks or symbols as other, not direct', () => {
    expect(normalizeSource('\u200f!')).toBe('other');
  });
});

describe('unknownTagAsCampaign', () => {
  it('keeps the word of a tag that is not on the list, in the campaign shape', () => {
    expect(unknownTagAsCampaign('WhatsApp')).toBe('whatsapp');
    expect(unknownTagAsCampaign('fb_ads\u200f')).toBe('fb-ads');
    expect(unknownTagAsCampaign('<script>')).toBe('script');
  });

  it('is null when nothing of the tag fits the campaign shape', () => {
    expect(unknownTagAsCampaign('וואטסאפ')).toBeNull();
    expect(unknownTagAsCampaign('x'.repeat(30))).toBeNull();
    expect(unknownTagAsCampaign(null)).toBeNull();
  });
});

describe('readAttribution', () => {
  it('reads the source and the campaign', () => {
    expect(readAttribution('?src=wa-teachers&c=dec-soft')).toEqual({ src: 'wa-teachers', campaign: 'dec-soft' });
  });

  it('is null for a link with no tag', () => {
    expect(readAttribution('?parent=ABC')).toBeNull();
    expect(readAttribution('')).toBeNull();
  });

  it('ignores a campaign with no source', () => {
    expect(readAttribution('?c=dec-soft')).toBeNull();
  });

  it('keeps an unknown tag as the campaign, so the owner can see which link it was', () => {
    expect(readAttribution('?src=whatsapp')).toEqual({ src: 'other', campaign: 'whatsapp' });
  });

  it("keeps the link's own campaign over an unknown tag", () => {
    expect(readAttribution('?src=whatsapp&c=launch')).toEqual({ src: 'other', campaign: 'launch' });
  });

  it('reads a listed tag with an encoded direction mark as that tag', () => {
    expect(readAttribution('?src=wa-parents%E2%80%8F')).toEqual({ src: 'wa-parents', campaign: null });
  });
});

describe('captureAttribution', () => {
  it('stores the first tag and returns it', () => {
    const storage = memoryStorage();
    expect(captureAttribution('?src=landing', storage)).toEqual({ src: 'landing', campaign: null });
    expect(getStoredAttribution(storage)).toEqual({ src: 'landing', campaign: null });
  });

  it('keeps the first tag when a later link carries another', () => {
    const storage = memoryStorage();
    captureAttribution('?src=wa-family&c=dec-soft', storage);
    expect(captureAttribution('?src=landing', storage)).toEqual({ src: 'wa-family', campaign: 'dec-soft' });
  });

  it('is direct when no link was tagged', () => {
    const storage = memoryStorage();
    expect(captureAttribution('', storage)).toEqual(DIRECT_ATTRIBUTION);
    expect(storage.getItem(ATTRIBUTION_STORAGE_KEY)).toBeNull();
  });

  it('ignores a stored value that is not on the list', () => {
    expect(getStoredAttribution(memoryStorage({ [ATTRIBUTION_STORAGE_KEY]: '{"src":"evil"}' }))).toEqual(DIRECT_ATTRIBUTION);
    expect(getStoredAttribution(memoryStorage({ [ATTRIBUTION_STORAGE_KEY]: 'not json' }))).toEqual(DIRECT_ATTRIBUTION);
  });

  it('still returns the link tag when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(captureAttribution('?src=qr', blocked)).toEqual({ src: 'qr', campaign: null });
  });
});
