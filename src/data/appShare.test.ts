import { describe, expect, it } from 'vitest';
import { isMarketingSource } from '../config/marketingSources';
import { inflectHebrew } from '../utils/hebrewGender';
import {
  APP_SHARE_CARD_BODY_HE,
  APP_SHARE_CARD_SPOKEN_HE,
  APP_SHARE_CARD_TITLE_HE,
  APP_SHARE_SOURCE,
  buildAppShareMessageHe,
  buildAppShareUrl,
} from './appShare';

// Words a child's invite must never carry (docs/legal/child-facing-pro-review.md): Pro, prices, offers, rewards
const SALES_WORDS = ['Pro', 'פרו', '₪', 'מחיר', 'חינם', 'הנחה', 'מבצע', 'יהלומים מתנה', 'פרס'];

describe('buildAppShareUrl', () => {
  it('links to the landing page with the kid-share tag', () => {
    expect(buildAppShareUrl('https://example.com/')).toBe('https://example.com/home/?src=kid-share');
  });

  it('uses a tag the sign-up records accept', () => {
    expect(isMarketingSource(APP_SHARE_SOURCE)).toBe(true);
  });
});

describe('buildAppShareMessageHe', () => {
  const url = buildAppShareUrl('https://example.com');

  it('speaks in the sender\'s gender and ends with the link', () => {
    expect(buildAppShareMessageHe('girl', url)).toContain('אני לומדת');
    expect(buildAppShareMessageHe('boy', url)).toContain('אני לומד ');
    expect(buildAppShareMessageHe('boy', url).endsWith(url)).toBe(true);
  });

  it.each(['girl', 'boy'] as const)('has no Pro, price, offer or reward (%s)', (gender) => {
    const message = buildAppShareMessageHe(gender, url);
    SALES_WORDS.forEach((word) => expect(message).not.toContain(word));
  });
});

describe('the home card text', () => {
  it('has no sales words and stays the same for girls and boys', () => {
    [APP_SHARE_CARD_TITLE_HE, APP_SHARE_CARD_BODY_HE, APP_SHARE_CARD_SPOKEN_HE].forEach((line) => {
      SALES_WORDS.forEach((word) => expect(line).not.toContain(word));
      expect(inflectHebrew(line, 'girl')).toBe(line);
      expect(inflectHebrew(line, 'boy')).toBe(line);
    });
  });
});
