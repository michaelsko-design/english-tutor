/**
 * The public landing site's facts (/parents/ (the main page; /home/ redirects there), /kids/, /terms/, /privacy/, /refunds/): prices, business and
 * contact details. Prices come from the checkout's own table, so the site can never show a price the
 * server would not charge. Grow's site check needs every plan, the phone and the address on the site.
 */
import { APP_NAME, KIDS_LANDING_PAGE_PATH, LANDING_PAGE_PATH, PRIVACY_CONTACT_EMAIL, SUPPORT_WHATSAPP_NUMBER } from '../config/appInfo';
import {
  FREE_COMPANION_IDS,
  FREE_THEME_IDS,
  FREE_WORD_LISTS,
  PRO_PRICES_AGOROT,
  type ProSeatCount,
} from '../config/proTier';

/** The legal pages' go-live switch lives in config/appInfo.ts, so the app's links follow it too */
export { LEGAL_PAGES_LIVE } from '../config/appInfo';

/** The free tier never asks for a card: Pro is bought by a parent, in the parent portal only */
export const FREE_START_LINE_HE = 'מתחילים חינם, ללא צורך בכרטיס אשראי';

/** Every link from the site into the app carries this, so the funnel can tell where sign-ups came from */
export const APP_ENTRY_URL = '/?src=landing';

/**
 * The parents' landing page (/parents/) opens the parent area's sign-up, never the child's game.
 * Its own tag (`landing`, campaign `parents`; owner decision 2026-12-12) counts a parent who came to
 * the page directly; a tag the page itself was opened with (`/go` → `?src=wa-parents&c=launch`) is
 * kept by keepSourceTag.ts, and the first tag wins in the app too.
 */
export const PARENT_SIGNUP_URL = '/?parent&signup=1&src=landing&c=parents';

/** The two landing pages link to each other: one for children, one for parents */
export const KIDS_LANDING_PATH = KIDS_LANDING_PAGE_PATH;
export const PARENTS_LANDING_PATH = LANDING_PAGE_PATH;

export const BUSINESS = {
  nameHe: 'SHK טכנולוגיות',
  /** Osek Patur: no VAT, receipts (not tax invoices) */
  registrationHe: 'עוסק פטור 310720370',
  addressHe: 'החיטה 323, מאור',
} as const;

const PHONE_LOCAL_DIGITS_START = 3; // 972|52...: the country code is three digits

/** 972552903310 → 055-2903310 */
export function formatIsraeliPhone(internationalDigits: string): string {
  if (!/^972\d{8,9}$/.test(internationalDigits)) {
    throw new Error(`formatIsraeliPhone: expected 972 and 8-9 digits, got "${internationalDigits}"`);
  }
  const local = `0${internationalDigits.slice(PHONE_LOCAL_DIGITS_START)}`;
  return `${local.slice(0, 3)}-${local.slice(3)}`;
}

/** The phone is in the footer for Grow's site check (legal audit Task 7, 2026-11-20); false takes it off */
export const SHOW_PHONE_ON_SITE = true;

export const CONTACT = {
  email: PRIVACY_CONTACT_EMAIL,
  phoneDisplay: formatIsraeliPhone(SUPPORT_WHATSAPP_NUMBER),
  phoneHref: `tel:+${SUPPORT_WHATSAPP_NUMBER}`,
  responseHoursHe: 'מענה לכל פנייה בתוך 3 ימי עסקים (א׳–ה׳, 09:00–17:00)',
} as const;

const AGOROT_PER_SHEKEL = 100;

/** 3900 → "₪39"; 6450 → "₪64.50" */
export function formatShekels(agorot: number): string {
  if (!Number.isInteger(agorot) || agorot < 0) throw new Error(`formatShekels: bad amount ${agorot}`);
  const whole = Math.floor(agorot / AGOROT_PER_SHEKEL);
  const rest = agorot % AGOROT_PER_SHEKEL;
  return rest === 0 ? `₪${whole}` : `₪${whole}.${String(rest).padStart(2, '0')}`;
}

export interface PriceRow {
  seats: ProSeatCount;
  monthly: string;
  yearly: string;
}

const SEAT_COUNTS: readonly ProSeatCount[] = [1, 2, 3, 4];

export const PRICE_ROWS: readonly PriceRow[] = SEAT_COUNTS.map((seats) => ({
  seats,
  monthly: formatShekels(PRO_PRICES_AGOROT[seats].monthly),
  yearly: formatShekels(PRO_PRICES_AGOROT[seats].yearly),
}));

/** The extra child's monthly price, as the plan picker words it ("₪25 לכל ילד נוסף") */
export const EXTRA_CHILD_MONTHLY = formatShekels(PRO_PRICES_AGOROT[2].monthly - PRO_PRICES_AGOROT[1].monthly);

/**
 * Pro's active word lists (`MAX_ACTIVE_LISTS` in data/customWordLists.ts; not imported, since that
 * module pulls in the curriculum loader and this file runs in vite.config.ts). A test keeps them equal.
 */
export const PRO_WORD_LISTS = 10;

/** What every plan has: the last rows of each card, the same text in all three */
const SHARED_PLAN_FEATURES: readonly string[] = ['מבחן רמה, חדר אישי, מדבקות ומשחקי מילים', 'אתגרים עם חברים ודוח שבועי להורים'];

export const FREE_PLAN_FEATURES: readonly string[] = [
  'יחידות הלימוד הראשונות בכל כיתה',
  'יום טעימה מתוכנית ההכנה למבחן',
  `עד ${FREE_WORD_LISTS} רשימות מילים מבית הספר`,
  `${FREE_THEME_IDS.length} עיצובים ו-${FREE_COMPANION_IDS.length} דמויות לבחירה`,
  ...SHARED_PLAN_FEATURES,
];

/** Parallel to the free list, row by row (the cards line the rows up), so the difference reads across */
export const PRO_PLAN_FEATURES: readonly string[] = [
  'כל יחידות הלימוד בכל הכיתות',
  'הכנה מלאה למבחן: כל ימי התרגול, מבחן תרגול ותעודת מוכנות',
  `עד ${PRO_WORD_LISTS} רשימות מילים פעילות`,
  'כל העיצובים וכל הדמויות',
  ...SHARED_PLAN_FEATURES,
];

export interface FaqItem {
  questionHe: string;
  answerHe: string;
}

export const FAQ: readonly FaqItem[] = [
  {
    questionHe: 'לאילו כיתות זה מתאים?',
    answerHe: 'לכיתות א׳ עד י״ב. מבחן רמה קצר בהתחלה מתאים את נקודת הפתיחה לרמה של הילד/ה.',
  },
  {
    questionHe: 'מה אפשר לעשות בחינם?',
    answerHe: `${FREE_START_LINE_HE}. בחינם פתוחות היחידות הראשונות של כל כיתה, תרגול של עד 2 רשימות מילים מבית הספר, משחקי מילים והחדר האישי. המנוי פותח את כל היחידות, הכנה מלאה למבחנים ועד 10 רשימות מילים פעילות.`,
  },
  {
    questionHe: 'צריך להוריד אפליקציה?',
    answerHe: `לא. ${APP_NAME} עובדת בדפדפן, בטלפון, בטאבלט ובמחשב. אפשר להוסיף אותה למסך הבית כמו אפליקציה רגילה.`,
  },
  {
    questionHe: 'הילד/ה צריכים לדעת לקרוא עברית?',
    answerHe: 'בכיתות א׳–ב׳ ההוראות בעברית מוקראות בקול, כך שגם מי שעוד לא קורא/ת בעצמו/ה יכול/ה לשחק.',
  },
  {
    questionHe: 'זה בטוח לילדים?',
    answerHe: 'אין פרסומות, אין צ׳אט פתוח ואין טקסט חופשי בין ילדים. מתחת לגיל 13 מרכז החברים כבוי עד שהורה מפעיל אותו.',
  },
  {
    questionHe: 'איך מבטלים מנוי?',
    answerHe:
      'בפורטל ההורים, בעמוד "ביטול עסקה", באימייל או בטלפון. בתוך 14 יום מהתשלום הראשון מקבלים החזר מלא. מנוי חודשי: אחרי הביטול אין חיובים נוספים, וה-Pro נשאר עד סוף החודש ששולם. מנוי שנתי לא מתחדש מעצמו, וביטול שלו אחרי 14 יום מחזיר את מה ששולם פחות המחיר החודשי הרגיל של כל חודש שהתחיל. כל הפרטים במדיניות השירות והביטולים.',
  },
  {
    questionHe: 'איך משלמים?',
    answerHe: 'רק הורה משלם, דרך פורטל ההורים, בעמוד התשלום המאובטח של Grow. מנוי חודשי: כרטיס אשראי. מנוי שנתי: כרטיס אשראי, Bit, Apple Pay או Google Pay. פרטי הכרטיס לא מגיעים אלינו.',
  },
];

/** A heading and a line of the parents' page (/parents/): its benefit cards and its trust cards */
export interface SiteCard {
  icon?: string;
  titleHe: string;
  bodyHe: string;
  /** The card ends with the privacy page's link (when the legal pages are live) */
  linksPrivacy?: boolean;
}

const SAFE_FOR_KIDS_HE = FAQ.find((item) => item.questionHe === 'זה בטוח לילדים?')?.answerHe ?? '';

/**
 * What a parent gets (/parents/). Only facts the app already does: the weekly report (§4.15 parent
 * report), the learner's opt-in push reminders (§4.27, on the child's device, never messages to the
 * parent), the FAQ's safety answer and exam prep.
 */
export const PARENT_BENEFITS: readonly SiteCard[] = [
  {
    icon: '📊',
    titleHe: 'דוח שבועי להורים',
    bodyHe: 'ימי תרגול, משימות, כוכבים ומילים חדשות, במקום אחד. רואים מה התקדם השבוע, וקל לשתף את הדוח בוואטסאפ.',
  },
  {
    icon: '🔔',
    titleHe: 'תזכורת יומית לתרגול',
    bodyHe:
      'אם מפעילים התראות במכשיר של הילד/ה, תזכורת קצרה מגיעה בשעה שבה בדרך כלל מתרגלים, עם מה שמחכה באפליקציה. אפשר לבחור מנוחה בשישי ובשבת.',
  },
  {
    icon: '🛡️',
    titleHe: 'בטוח לילדים, בלי פרסומות',
    bodyHe: SAFE_FOR_KIDS_HE,
  },
  {
    icon: '📝',
    titleHe: 'הכנה למבחנים ולהכתבות',
    bodyHe: 'מעתיקים את רשימת המילים שהמורה שלחה, או מזינים את תאריך המבחן, ומקבלים תרגול יומי עד היום הגדול.',
  },
];

/** Who runs it, what is kept, who controls it: on /home/ and /parents/ alike */
export const TRUST_CARDS: readonly SiteCard[] = [
  {
    titleHe: 'מי עומד מאחורי זה',
    bodyHe: `${APP_NAME} נבנתה בישראל, קודם כול בשביל הילדים שלנו בבית. זה עסק קטן ועצמאי, וכל פנייה נקראת ונענית על ידינו.`,
  },
  {
    titleHe: 'מה נשמר',
    bodyHe: 'שם פרטי, כיתה וההתקדמות במשימות. בלי פרסומות, בלי מכירת מידע ובלי מעקב מחוץ לאפליקציה.',
    linksPrivacy: true,
  },
  {
    titleHe: 'השליטה בידיים שלכם',
    bodyHe: 'בהגדרות אפשר להוריד את פרופיל הלמידה, ההתקדמות ומצב המנוי כקובץ, ולמחוק את החשבון ואת המידע שלו לצמיתות.',
  },
];
