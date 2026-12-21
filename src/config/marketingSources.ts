/**
 * Where a family came from: the `?src=` tag on every marketing link, template and QR code, plus an
 * optional campaign (`?c=`). The list is fixed so the counters, the rules and the dashboard stay
 * bounded; a tag outside it is counted as `other`, a link with no tag as `direct`.
 * The same list is in firestore.rules (`signups`).
 */
export const MARKETING_SOURCES = [
  'direct',
  'landing',
  'wa-family',
  'wa-teachers',
  'wa-parents',
  'wa-students',
  // A learner shared the app with friends (data/appShare.ts)
  'kid-share',
  // A parent opened the child's account in the parent area (services/parentChildService.ts); not a link tag
  'parent',
  'qr',
  'ig',
  'fb',
  'tiktok',
  'ad',
  'other',
] as const;

export type MarketingSource = (typeof MARKETING_SOURCES)[number];

export const SOURCE_PARAM = 'src';
export const CAMPAIGN_PARAM = 'c';

export const DIRECT_SOURCE: MarketingSource = 'direct';
export const OTHER_SOURCE: MarketingSource = 'other';

/** Lower-case letters, digits and dashes; the same shape firestore.rules accepts */
export const CAMPAIGN_PATTERN = /^[a-z0-9-]{1,24}$/;

const SOURCE_SET: ReadonlySet<string> = new Set(MARKETING_SOURCES);

export const isMarketingSource = (value: unknown): value is MarketingSource => typeof value === 'string' && SOURCE_SET.has(value);

/** Invisible format characters (direction marks, zero-width spaces) a link picks up when it is copied out of Hebrew text; `trim()` keeps them */
const INVISIBLE_CHARS = /\p{Cf}/gu;
/** Punctuation stuck to the end of a pasted link, e.g. the full stop of "…?src=wa-parents." */
const TRAILING_JUNK = /[^a-z0-9]+$/;
/** The longest tag word kept as a campaign (the campaign shape's limit) */
const MAX_CAMPAIGN_LENGTH = 24;

/** The tag as a word: lower-case, without invisible marks, spaces or trailing punctuation */
function cleanTag(raw: string | null | undefined): string {
  return (raw ?? '').replace(INVISIBLE_CHARS, '').trim().toLowerCase().replace(TRAILING_JUNK, '');
}

/** A missing tag is `direct`; a tag that is not on the list is `other`. */
export function normalizeSource(raw: string | null | undefined): MarketingSource {
  if (!raw?.replace(INVISIBLE_CHARS, '').trim()) return DIRECT_SOURCE;
  const value = cleanTag(raw);
  return isMarketingSource(value) ? value : OTHER_SOURCE;
}

/** The campaign as typed in the link, or null when it is missing or has another shape. */
export function normalizeCampaign(raw: string | null | undefined): string | null {
  const value = cleanTag(raw);
  return value && CAMPAIGN_PATTERN.test(value) ? value : null;
}

/**
 * A tag that is not on the list, as a campaign word (`fb_ads` → `fb-ads`), so the owner's users table
 * shows which link an `other` sign-up came from. Null when nothing of it fits the campaign shape.
 */
export function unknownTagAsCampaign(raw: string | null | undefined): string | null {
  const word = cleanTag(raw).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return word.length <= MAX_CAMPAIGN_LENGTH ? normalizeCampaign(word) : null;
}
