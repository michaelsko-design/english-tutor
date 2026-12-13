/**
 * Build-time HTML for the public landing site. The pages (home/, parents/, terms/, privacy/, refunds/ at the
 * repo root) are plain HTML with `<!--site:name-->` markers; the `site-pages` Vite plugin replaces
 * each marker with the block below, so prices, contact details and legal text have one source.
 * Runs in Node (vite.config.ts) and in the unit tests, never in the browser.
 */
import { marked } from 'marked';
import { ACCESSIBILITY_PAGE_PATH, APP_NAME, CANCEL_PAGE_PATH } from '../config/appInfo';
import { PRIVACY_NOTICE_SECTIONS, splitNoticeLine } from '../config/privacyNotice';
import {
  APP_ENTRY_URL,
  BUSINESS,
  CONTACT,
  FAQ,
  FREE_PLAN_FEATURES,
  FREE_START_LINE_HE,
  LEGAL_PAGES_LIVE,
  PARENT_BENEFITS,
  PARENT_SIGNUP_URL,
  PRICE_ROWS,
  PRO_PLAN_FEATURES,
  SHOW_PHONE_ON_SITE,
  TRUST_CARDS,
  type SiteCard,
} from './siteContent';

export const TERMS_DOC_PATH = 'docs/legal/pro-legal-drafts.md';
export const REFUNDS_DOC_PATH = 'docs/legal/Service and Refund Policy.md';
export const ACCESSIBILITY_DOC_PATH = 'docs/legal/accessibility-statement.md';

/** Reads a repo file (path relative to the repo root) as UTF-8 text */
export type ReadRepoText = (relativePath: string) => string;

const MARKER_PATTERN = /<!--site:([a-z-]+)-->/g;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Replaces every `<!--site:name-->`; an unknown name fails the build instead of shipping a hole */
export function fillSiteMarkers(html: string, blocks: Readonly<Record<string, () => string>>): string {
  return html.replace(MARKER_PATTERN, (_marker, name: string) => {
    const render = blocks[name];
    if (!render) throw new Error(`site-pages: no block named "${name}"`);
    return render();
  });
}

/**
 * The part of a markdown file from the line that starts with `startHeading` up to (not including)
 * the next `---` rule or the end of the file, without the heading line itself.
 */
export function extractMarkdownSection(markdown: string, startHeading: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((line) => line.startsWith(startHeading));
  if (start < 0) throw new Error(`site-pages: heading "${startHeading}" not found`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.trim() === '---');
  return (end < 0 ? rest : rest.slice(0, end)).join('\n').trim();
}

/** Our own legal drafts, so the HTML is trusted; marked only turns it into tags */
export function markdownToHtml(markdown: string): string {
  return marked.parse(markdown, { async: false, gfm: true });
}

function renderFeatureList(features: readonly string[]): string {
  return `<ul class="site-plan-features">${features.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
}

/** The Pro cards show the one-child price; the table below has every family size */
const ONE_CHILD_PRICE_HE = 'המחיר לילד/ה אחד/ת';

/** Under the table: how each period is paid and cancelled */
const PAYMENT_NOTE_HE =
  'חודשי: בכרטיס אשראי, מתחדש כל חודש ומבטלים בלחיצה בפורטל ההורים. שנתי: תשלום אחד שלא מתחדש מעצמו, בכרטיס אשראי, <bdi>Bit</bdi>, <bdi>Apple Pay</bdi> או <bdi>Google Pay</bdi>. המחירים בשקלים ופטורים ממע״מ (עוסק פטור), והם הסכום הסופי לתשלום.';

interface PlanCard {
  name: string;
  price: string;
  per: string;
  /** One line under the price: who the Pro price is for, or the free plan's no-card line */
  tag: string;
  isFeatured?: boolean;
}

function renderPlanCard(plan: PlanCard, features: readonly string[]): string {
  const badge = plan.isFeatured ? '<span class="site-plan-badge">הכי משתלם</span>' : '';
  return [
    `<div class="site-plan${plan.isFeatured ? ' site-plan-featured' : ''}">`,
    badge,
    `<p class="site-plan-name">${plan.name}</p>`,
    `<p class="site-price">${plan.price}<span>${plan.per}</span></p>`,
    `<p class="site-plan-tag">${plan.tag}</p>`,
    renderFeatureList(features),
    '</div>',
  ].join('');
}

function renderPricing(): string {
  const rows = PRICE_ROWS.map(
    (row) =>
      `<tr><td>${row.seats === 1 ? 'ילד/ה אחד/ת' : `${row.seats} ילדים`}</td><td>${row.monthly}</td><td>${row.yearly}</td></tr>`,
  ).join('');
  return [
    '<div class="site-price-cards">',
    renderPlanCard({ name: 'חינם', price: '₪0', per: '', tag: escapeHtml(FREE_START_LINE_HE) }, FREE_PLAN_FEATURES),
    renderPlanCard(
      {
        name: '<bdi>Pro</bdi> חודשי',
        price: PRICE_ROWS[0].monthly,
        per: ' לחודש',
        tag: ONE_CHILD_PRICE_HE,
      },
      PRO_PLAN_FEATURES,
    ),
    renderPlanCard(
      {
        name: '<bdi>Pro</bdi> שנתי',
        price: PRICE_ROWS[0].yearly,
        per: ' לשנה',
        tag: ONE_CHILD_PRICE_HE,
        isFeatured: true,
      },
      PRO_PLAN_FEATURES,
    ),
    '</div>',
    '<table class="site-table" aria-label="המחיר לפי מספר הילדים במנוי">',
    '<thead><tr><th scope="col">ילדים במנוי</th><th scope="col">חודשי</th><th scope="col">שנתי</th></tr></thead>',
    `<tbody>${rows}</tbody></table>`,
    `<p class="site-note">${PAYMENT_NOTE_HE}</p>`,
    LEGAL_PAGES_LIVE
      ? `<p class="site-note">ביטול בתוך 14 יום בהחזר מלא. <a href="${CANCEL_PAGE_PATH}">ביטול עסקה</a></p>`
      : '',
  ].join('');
}

function renderFaq(): string {
  return FAQ.map(
    (item) =>
      `<details class="site-faq"><summary>${escapeHtml(item.questionHe)}</summary><p>${escapeHtml(item.answerHe)}</p></details>`,
  ).join('');
}

/** The parents' page's benefit cards: an icon, a heading and a line each */
function renderBenefits(): string {
  const cards = PARENT_BENEFITS.map(
    (card) =>
      `<article class="benefit"><span class="benefit-icon" aria-hidden="true">${card.icon ?? ''}</span><h3>${escapeHtml(card.titleHe)}</h3><p>${escapeHtml(card.bodyHe)}</p></article>`,
  ).join('');
  return `<div class="benefits">${cards}</div>`;
}

/** The trust cards; the app's name stays left to right inside the Hebrew */
function renderTrust(privacyMore: string): string {
  const renderCard = (card: SiteCard): string => {
    const body = escapeHtml(card.bodyHe).split(APP_NAME).join(`<bdi>${APP_NAME}</bdi>`);
    return `<article><h3>${escapeHtml(card.titleHe)}</h3><p>${body}${card.linksPrivacy ? privacyMore : ''}</p></article>`;
  };
  return `<div class="trust">${TRUST_CARDS.map(renderCard).join('')}</div>`;
}

/** Under the prices: only a parent pays, in the parent area */
const WHO_PAYS_NOTE_HE =
  '<p class="site-note">רק הורה משלם, דרך פורטל ההורים, והילדים לא רואים מחירים. התשלום בעמוד המאובטח של <bdi>Grow</bdi>, פרטי הכרטיס לא מגיעים אלינו, וקבלה נשלחת באימייל.</p>';

function renderContact(): string {
  return [
    '<ul class="site-contact">',
    `<li>אימייל: <a href="mailto:${CONTACT.email}" dir="ltr">${CONTACT.email}</a></li>`,
    SHOW_PHONE_ON_SITE ? `<li>טלפון: <a href="${CONTACT.phoneHref}" dir="ltr">${CONTACT.phoneDisplay}</a></li>` : '',
    `<li>${escapeHtml(CONTACT.responseHoursHe)}.</li>`,
    '</ul>',
  ].join('');
}

function renderLegalLinks(): string {
  if (!LEGAL_PAGES_LIVE) return '';
  return [
    '<nav class="site-legal-links" aria-label="מסמכים">',
    `<a class="site-cancel-link" href="${CANCEL_PAGE_PATH}">ביטול עסקה</a>`,
    '<a href="/terms/">תנאי שימוש ומנוי</a><a href="/privacy/">פרטיות ומידע</a><a href="/refunds/">מדיניות שירות וביטולים</a>',
    `<a href="${ACCESSIBILITY_PAGE_PATH}">הצהרת נגישות</a>`,
    '</nav>',
  ].join('');
}

function renderFooter(): string {
  return [
    '<footer class="site-footer"><div class="site-wrap">',
    `<p><strong><bdi>${APP_NAME}</bdi></strong> מופעלת על ידי ${escapeHtml(BUSINESS.nameHe)}, ${escapeHtml(BUSINESS.registrationHe)}, ${escapeHtml(BUSINESS.addressHe)}.</p>`,
    renderContact(),
    renderLegalLinks(),
    '</div></footer>',
  ].join('');
}

/** Drafts stay out of search and say so until the lawyer approves them */
function renderLegalHead(): string {
  return LEGAL_PAGES_LIVE ? '' : '<meta name="robots" content="noindex, nofollow" />';
}

function renderDraftBanner(): string {
  return LEGAL_PAGES_LIVE
    ? ''
    : '<p class="site-draft" role="note">טיוטה לבדיקה משפטית. הנוסח עוד עשוי להשתנות.</p>';
}

/** A notice line with its web addresses as links (left to right inside the Hebrew) */
function renderNoticeLine(line: string): string {
  return splitNoticeLine(line)
    .map((part) =>
      part.kind === 'text'
        ? escapeHtml(part.text)
        : `<a href="${escapeHtml(part.href)}" dir="ltr" target="_blank" rel="noopener noreferrer">${escapeHtml(part.href)}</a>`,
    )
    .join('');
}

function renderPrivacy(): string {
  return PRIVACY_NOTICE_SECTIONS.map(
    (section) =>
      `<h2>${escapeHtml(section.titleHe)}</h2>${section.bodyHe.map((line) => `<p>${renderNoticeLine(line)}</p>`).join('')}`,
  ).join('');
}

function stripTitle(markdown: string): string {
  return markdown.replace(/\r\n/g, '\n').replace(/^# .*\n+/, '');
}

/** Every block the site's pages can use */
export function buildSiteBlocks(readRepoText: ReadRepoText): Readonly<Record<string, () => string>> {
  const privacyMore = LEGAL_PAGES_LIVE ? ' <a href="/privacy/">למדיניות הפרטיות המלאה</a>' : '';
  return {
    'app-link': () => APP_ENTRY_URL,
    'parent-signup-link': () => escapeHtml(PARENT_SIGNUP_URL),
    'parent-benefits': renderBenefits,
    trust: () => renderTrust(privacyMore),
    'who-pays': () => WHO_PAYS_NOTE_HE,
    'free-line': () => escapeHtml(FREE_START_LINE_HE),
    pricing: renderPricing,
    faq: renderFaq,
    contact: renderContact,
    'privacy-more': () => privacyMore,
    'email-link': () => `<a href="mailto:${CONTACT.email}" dir="ltr">${CONTACT.email}</a>`,
    footer: renderFooter,
    'legal-head': renderLegalHead,
    'draft-banner': renderDraftBanner,
    terms: () => markdownToHtml(extractMarkdownSection(readRepoText(TERMS_DOC_PATH), '## 1. תנאי שימוש')),
    privacy: renderPrivacy,
    refunds: () => markdownToHtml(stripTitle(readRepoText(REFUNDS_DOC_PATH))),
    accessibility: () => markdownToHtml(stripTitle(readRepoText(ACCESSIBILITY_DOC_PATH))),
  };
}
