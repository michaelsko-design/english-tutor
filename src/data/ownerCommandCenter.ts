/**
 * Single source of truth for the Owner Command Center tabs (Actions, Marketing, Market Research,
 * Launch Reviews). Contains zero PII (no real user names, emails, or phone numbers).
 *
 * Sync rule (claude.md): update this file whenever a new feature/fix is planned or shipped,
 * a launch review is run, or marketing/market-research decisions change.
 */

export const COMMAND_CENTER_UPDATED_AT = '2026-12-25';

export type ActionBucket = 'now' | 'product' | 'gated';
export type ActionCategory = 'marketing' | 'product' | 'ops' | 'gated';
export type ActionPriority = 'high' | 'medium' | 'low';

export interface OwnerActionItem {
  id: string;
  title: string;
  detail: string;
  bucket: ActionBucket;
  category: ActionCategory;
  priority: ActionPriority;
  timing?: string;
  gateNote?: string;
  sourceRef?: string;
}

export const OWNER_ACTION_ITEMS: ReadonlyArray<OwnerActionItem> = [
  // --- NOW: Urgent this week (owner outreach & distribution, no code) ---
  {
    id: 'act-followup-parents',
    title: 'פולו-אפ אישי ל-10–15 הורים שנרשמו בשבוע הראשון',
    detail:
      'לשאול שאלה ממוקדת ("איפה נתקעתם? המיקרופון הציק, או שפשוט שכחתם לחזור למחרת?") ולהזכיר שאפשר להעתיק את רשימת המילים של ההכתבה מווטסאפ.',
    bucket: 'now',
    category: 'marketing',
    priority: 'high',
    timing: 'היום–מחר (רביעי–חמישי)',
  },
  {
    id: 'act-tutors-10',
    title: 'פנייה אישית ל-10–15 מורים פרטיים לאנגלית',
    detail:
      'להציע את יבואן רשימות המילים לתרגול בין שיעורים (חינם עד 2 רשימות). מורה אחד מביא 15–30 תלמידים שחוזרים מדי שבוע.',
    bucket: 'now',
    category: 'marketing',
    priority: 'high',
    timing: 'חמישי בבוקר או ראשון אחה"צ',
    sourceRef: 'marketing/paid-ads-strategy.md',
  },
  {
    id: 'act-netfree-rimon',
    title: 'הגשת בקשת אישור דומיין בנטפרי (NetFree) ורימון',
    detail:
      'אישור englishvibe.co.il אצל ספקי הסינון. עלות ₪0 — פותח את האפליקציה לקהל דתי (חמ"ד) וחרדי-מודרני ללא תלות בחנות אפליקציות.',
    bucket: 'now',
    category: 'ops',
    priority: 'high',
    timing: 'השבוע',
    sourceRef: 'target-audience-israel-report.html',
  },
  {
    id: 'act-wa-g3-g6',
    title: 'הפצת הודעת "הכתבה ביום חמישי" בקבוצות הורי כיתות ג׳–ו׳',
    detail:
      'לבקש מ-5 חברים/משפחה עם ילדים בכיתות ג׳–ח׳ להעביר בקבוצות הכיתה את הודעת ההכתבה + סרטון wordlist (במקום פגיעה רק בהורי כיתה א׳).',
    bucket: 'now',
    category: 'marketing',
    priority: 'high',
    timing: 'שלישי ורביעי 16:30–20:30',
  },
  {
    id: 'act-fb-groups',
    title: 'פוסט סיפור + ערך ב-3–4 קבוצות פייסבוק של הורים ושכונות',
    detail:
      'לא מהפרופיל הפרטי (שהביא רק 2 הרשמות). לבדוק חוקי קבוצה, לבקש אישור מנהלים, ולצרף ?src=fb&c=parents-group.',
    bucket: 'now',
    category: 'marketing',
    priority: 'medium',
    timing: 'מוצ"ש 20:30–22:30 או שלישי ערב',
  },
  {
    id: 'act-organic-reels',
    title: 'העלאת 2 סרטונים קצרים אורגניים בשבוע (Reels / Shorts / TikTok)',
    detail:
      'להעלות את marketing/ad/wordlist (15s) ו-marketing/ad/game (10s) — אותו קובץ ב-4 פלטפורמות — כמבחן קריאייטיב חינמי לפני תשלום.',
    bucket: 'now',
    category: 'marketing',
    priority: 'medium',
    timing: 'פעמיים בשבוע (שלישי + מוצ"ש)',
    sourceRef: 'marketing/ad/',
  },

  // --- PRODUCT: Dev & UX fixes identified from Week 1 data ---

  // --- GATED: Wait until product/funnel gates pass ---
  {
    id: 'gate-meta-test',
    title: 'מבחן פרסום ממומן קטן ב-Meta (₪300–500, ₪25–30/יום)',
    detail:
      'קידום הפוסט המנצח משלב 2 ב-Ads Manager (יעד Landing Page Views, Ad Set A רחב להורים 28–52) עד עלות הרשמה < ₪20.',
    bucket: 'gated',
    category: 'gated',
    priority: 'low',
    gateNote: 'ממתין לשער: סיום משימה 1 > 60% (כעת 42%) וחזרה ביום 2+ > 25% (כעת 12.3%).',
    sourceRef: 'marketing/paid-ads-strategy.md',
  },
  {
    id: 'gate-seo-jan',
    title: 'פתיחה לגוגל (הסרת noindex) + מבחן Search קטן לבגרויות חורף',
    detail:
      'רישום ב-Google Search Console והפעלת קמפיין Search מדויק (₪15/יום) לקראת מבחני סמסטר ובגרויות חורף.',
    bucket: 'gated',
    category: 'gated',
    priority: 'low',
    gateNote: 'מתוכנן לאמצע ינואר 2027, רק לאחר מעבר שערי ההשקה השקטה.',
  },
  {
    id: 'gate-family-cobe',
    title: 'הרחבות עתידיות: מנוי משפחתי (Family Plan), סימולטור COBE וגפ"ן',
    detail:
      'תמיכה בפרופילים מרובים תחת מנוי אחד (במשפחה ממוצעת בישראל ~3 ילדים), הכנה לבחינת הדיבור COBE (20% מ-5 יח"ל) ומסלול B2B.',
    bucket: 'gated',
    category: 'gated',
    priority: 'low',
    gateNote: 'לאחר ייצוב המרה ראשונית לתשלום (100+ משפחות משלמות).',
  },
];

// ---------------------------------------------------------------------------
// Marketing Hub
// ---------------------------------------------------------------------------

export interface MarketingStep {
  step: number;
  name: string;
  budget: string;
  goal: string;
  gate: string;
  status: 'done' | 'current' | 'locked';
}

export const MARKETING_LADDER: ReadonlyArray<MarketingStep> = [
  {
    step: 0,
    name: 'תשתיות (Foundations)',
    budget: '₪0',
    goal: 'העברת תגי src/c בדף הנחיתה, דף פייסבוק + אינסטגרם, הכנת מודעות 1–3.',
    gate: 'הושלם ונפתח ב-09.12.2026',
    status: 'done',
  },
  {
    step: 1,
    name: 'משפחות מוזמנות ומעגל קרוב (אנחנו כאן)',
    budget: '₪0',
    goal: 'הפצה בווטסאפ, פולו-אפ להורים, פנייה ל-10–15 מורים פרטיים, תיקון דליפות אונבורדינג.',
    gate: '100 נרשמים · ≥60% סיום משימה 1 · ≥25% חזרה ליום 2+',
    status: 'current',
  },
  {
    step: 2,
    name: 'חשיפה ציבורית חינמית',
    budget: '₪0',
    goal: 'קבוצות פייסבוק הורים, 2 סרטונים קצרים בשבוע (Reels/Shorts/TikTok), רכזות אנגלית, נטפרי/רימון.',
    gate: '300 נרשמים · פוסט/סרטון אחד מנצח בבירור',
    status: 'locked',
  },
  {
    step: 3,
    name: 'דחיפת המנצח ב-Meta',
    budget: '₪300–500 (₪25–30/יום)',
    goal: 'קידום הקריאייטיב שניצח בשלב 2 ב-Ads Manager למשך 10–14 יום.',
    gate: 'עלות להרשמה < ₪20',
    status: 'locked',
  },
  {
    step: 4,
    name: 'פרסום שוטף קטן (מינואר)',
    budget: '₪1,000–1,500/חודש',
    goal: 'Meta ₪30/יום (3 קריאייטיבים) + Google Search ₪15/יום (מילות מבחן/מורה פרטי).',
    gate: 'עלות למשפחה משלמת < ₪150 (בדיקה ל-4 שבועות)',
    status: 'locked',
  },
  {
    step: 5,
    name: 'השקעה חוזרת מרווחים',
    budget: 'עד 50% מהכנסות Pro של חודש קודם',
    goal: 'הוספת מודעות 4–6, Retargeting (עם Pixel בדף הנחיתה בלבד) וקהל Lookalike.',
    gate: 'נשמר כל עוד עלות למשפחה משלמת < ₪150',
    status: 'locked',
  },
];

export interface PostingWindow {
  window: string;
  badge: 'peak' | 'good' | 'avoid';
  channels: string;
  reason: string;
}

export const POSTING_SCHEDULE: ReadonlyArray<PostingWindow> = [
  {
    window: 'שלישי ורביעי, 16:30–20:30',
    badge: 'peak',
    channels: 'קבוצות ווטסאפ הורי ג׳–ו׳ + Reels (wordlist) + קבוצות פייסבוק',
    reason: 'שיא שבועי: יומיים לפני הכתבות חמישי–שישי, ו-61% מההרשמות בדאטה קרו ב-15:00–21:59.',
  },
  {
    window: 'מוצ"ש 20:30–22:30 · ראשון 16:30–20:00',
    badge: 'good',
    channels: 'פוסט סיפור אישי בקבוצות פייסבוק הורים + קרוסלת דוח שבועי',
    reason: 'הורים מתארגנים לשבוע הלימודים וקוראים פוסטים ארוכים יותר בערב.',
  },
  {
    window: 'חמישי, 09:00–11:00',
    badge: 'good',
    channels: 'פנייה אישית למורים פרטיים + תזכורת קצרה',
    reason: 'בדאטה נרשם גל בוקר מובהק ב-09:00–10:59 (10 הרשמות), והפעילות בחמישי–שישי הייתה הגבוהה ביותר.',
  },
  {
    window: 'שישי מ-13:00 עד מוצ"ש · ראשון 07:00–09:00',
    badge: 'avoid',
    channels: 'להימנע מפרסום',
    reason: 'כניסת שבת, עומס משפחתי והתארגנות בוקר — הודעות נבלעות בלי פתיחה.',
  },
];

export interface MarketingTemplate {
  id: string;
  title: string;
  channel: string;
  bestTime: string;
  mediaHint: string;
  trackingUrl: string;
  body: string;
}

export const MARKETING_TEMPLATES: ReadonlyArray<MarketingTemplate> = [
  {
    id: 'tpl-wa-wordlist',
    title: 'הודעת ווטסאפ להורים — הכתבה בחמישי (כיתות ג׳–ו׳)',
    channel: 'קבוצות ווטסאפ כיתתיות',
    bestTime: 'שלישי / רביעי, 16:30–20:30',
    mediaHint: 'לצרף סרטון: marketing/ad/wordlist/englishvibe-ad-wordlist-15s-9x16.mp4',
    trackingUrl: 'https://englishvibe.co.il/go',
    body: `הכתבה באנגלית ביום חמישי? 📚🎮
במקום לשבת ולשנן מילים במחברת, יש אפליקציה ישראלית חדשה בשם EnglishVibe שבה מדביקים את רשימת המילים שהמורה שלחה בווטסאפ — והילדים מתרגלים אותה במשחקים, באיות ובהגייה מול המיקרופון.

✔️ בנויה על נושאי הלימוד וסדר הדקדוק של משרד החינוך (כיתות א׳–י״ב)
✔️ עובדת בדפדפן בטלפון או במחשב, בלי להוריד כלום ובלי פרסומות
✔️ כולל דוח שבועי להורים
🆓 מתחילים חינם, ללא צורך בכרטיס אשראי

לכניסה: https://englishvibe.co.il/go
מוזמנים להעביר לקבוצות הורים אחרות 🙏`,
  },
  {
    id: 'tpl-fb-parents',
    title: 'פוסט לקבוצות פייסבוק של הורים / אמהות / שכונות',
    channel: 'קבוצות פייסבוק הורים (לא פרופיל פרטי)',
    bestTime: 'מוצ"ש 20:30–22:30 או שלישי ערב',
    mediaHint: 'לצרף תמונת השוואה (marketing/ad/tutor/) או סרטון 10 שניות (marketing/ad/game/)',
    trackingUrl: 'https://englishvibe.co.il/home/?src=fb&c=parents-group',
    body: `הילדים שלכם רוצים מסך. אתם רוצים שיתרגלו אנגלית. מכירים את המאבק הזה? 😅

בניתי בחודשים האחרונים אפליקציה ישראלית לתרגול אנגלית לתלמידי כיתות א׳–י״ב — EnglishVibe — כי הרגשתי שחסר פתרון שגם מרגיש לילדים כמו משחק אמיתי וגם מותאם לישראל.

מה אפשר לעשות שם (בעברית מלאה):
• להדביק את רשימת המילים של ההכתבה מבית הספר ולהפוך אותה למשחקים ותרגול הגייה
• משימות קצרות של 5 דקות ביום (בנויה על נושאי הלימוד וסדר הדקדוק של משרד החינוך)
• סביבה בטוחה: בלי פרסומות ובלי צ׳אט פתוח, עם דוח שבועי להורים ואפשרות למנוחה בשישי–שבת בלי לשבור רצף

עובד ישר בדפדפן בלי להוריד כלום. מתחילים חינם, ללא צורך בכרטיס אשראי (ומי שרוצה בהמשך מסלול מלא — ₪39 לחודש או ₪349 לשנה).

אשמח מאוד שתנסו עם הילדים ותגידו לי בכנות מה עובד ומה צריך לשפר 👇
https://englishvibe.co.il/home/?src=fb&c=parents-group`,
  },
  {
    id: 'tpl-tutors',
    title: 'הודעה אישית למורים פרטיים / מורות לאנגלית',
    channel: 'ווטסאפ / הודעה אישית (10–15 מורים)',
    bestTime: 'חמישי 09:00–11:00 או ראשון אחה"צ',
    mediaHint: 'אפשר לצרף קישור ישיר או סרטון wordlist',
    trackingUrl: 'https://englishvibe.co.il/home/?src=wa-teachers&c=tutors',
    body: `היי [שם], שמי מיכאל. בניתי אפליקציית ווב ישראלית לתרגול אנגלית (EnglishVibe, כיתות א׳–י״ב) ורציתי לשאול את דעתך המקצועית.

יש בה כלי שבו תלמיד או הורה מדביקים את רשימת המילים מהשיעור, והאפליקציה הופכת אותה מיד ל-3 סבבי תרגול (משמעות, איות והגייה מול המיקרופון) — בדיוק בשביל התרגול בין שיעור לשיעור.

היא חינמית להתחלה (עד 2 רשימות מילים פעילות ללא עלות, בלי כרטיס אשראי) ועובדת בדפדפן בלי הורדה. אם יש לך 2 דקות להציץ ולהגיד אם זה משהו שיכול לעזור לתלמידים שלך — ממש אעריך את הפידבק:
https://englishvibe.co.il/home/?src=wa-teachers&c=tutors`,
  },
  {
    id: 'tpl-followup',
    title: 'הודעת פולו-אפ אישית להורים שכבר נרשמו',
    channel: 'ווטסאפ אישי (מעגל קרוב שנרשם בשבוע 1)',
    bestTime: 'היום–מחר',
    mediaHint: 'טקסט בלבד — שיחה אישית כנה',
    trackingUrl: 'https://englishvibe.co.il/go',
    body: `היי [שם]! תודה ענקית שנרשמתם להשקה השקטה של EnglishVibe 🙏
סקרן לשמוע בכנות — הילדים הספיקו לשחק במשימה הראשונה? ואם משהו הפריע (מיקרופון, כניסה, רמה) — ממש יעזור לי לדעת כדי לתקן.
טיפ קטן למבחן או להכתבה הקרובה: אפשר להדביק באפליקציה את רשימת המילים מבית הספר וזה הופך למשחק תרגול תוך שנייה.`,
  },
];

export interface AdCreativeInfo {
  id: number;
  name: string;
  tag: string;
  format: string;
  audience: string;
  path: string;
}

export const AD_CREATIVES: ReadonlyArray<AdCreativeInfo> = [
  { id: 1, name: 'The Game (10s & 20s)', tag: 'game', format: 'Video 9:16 + 4:5', audience: 'הורי יסודי ג׳–ו׳', path: 'marketing/ad/game/' },
  { id: 2, name: 'Test on Thursday (15s)', tag: 'wordlist', format: 'Video 9:16 + 4:5', audience: 'הורי כיתות ג׳–ט׳', path: 'marketing/ad/wordlist/' },
  { id: 3, name: 'One lesson or a whole month', tag: 'tutor', format: 'Still 1:1 + 4:5', audience: 'הורים למורים פרטיים (ה׳–י׳)', path: 'marketing/ad/tutor/' },
  { id: 4, name: 'What did they do this week?', tag: 'report', format: 'Carousel 4×1:1', audience: 'הורים זהירים (בטיחות ודוח)', path: 'marketing/ad/report/' },
  { id: 5, name: 'Not a kids app (15s)', tag: 'exam', format: 'Video 9:16 + 4:5', audience: 'חטיבה עליונה ותיכון (ט׳–י״ב)', path: 'marketing/ad/exam/' },
  { id: 6, name: 'Before they can read (15s)', tag: 'young', format: 'Video 9:16 + 4:5', audience: 'הורי כיתות א׳–ב׳', path: 'marketing/ad/young/' },
  { id: 7, name: 'Google Search Text Ads', tag: 'search-*', format: 'RSA Text', audience: 'חיפוש כוונה גבוהה (ינואר)', path: 'marketing/ad/search/' },
  { id: 8, name: 'Social pilot: dictation (V1 + P2)', tag: 'v1-dictation / p2-dictation', format: 'Reel 9:16 + Still 4:5', audience: 'הורי כיתות ג׳–ו׳', path: 'marketing/social/out/' },
  { id: 9, name: 'Social pilot: weekly report (V3 + P1)', tag: 'v3-report / p1-report', format: 'Reel 9:16 + Still 4:5', audience: 'הורי כיתות ג׳–ו׳', path: 'marketing/social/out/' },
  { id: 10, name: 'Social: daily mission (V2 + P3 + P7)', tag: 'v2-daily / p3-mission / p7-home', format: 'Reel 9:16 + Still 4:5', audience: 'הורי כיתות ג׳–ו׳', path: 'marketing/social/approved/' },
  { id: 11, name: 'Social: closing gaps in middle school (V4 + P5)', tag: 'v4-gaps / p5-level', format: 'Reel 9:16 + Still 4:5', audience: 'הורי חטיבה', path: 'marketing/social/approved/' },
  { id: 12, name: 'Social: my room (V8 + P4)', tag: 'v8-room / p4-room', format: 'Reel 9:16 + Still 4:5', audience: 'הורי כיתות ג׳–ו׳', path: 'marketing/social/approved/' },
  { id: 13, name: 'Social: exam prep (P6; V5 video in progress)', tag: 'p6-certificate', format: 'Still 4:5', audience: 'הורי חטיבה', path: 'marketing/social/approved/' },
];

export const BRAND_HARD_RULES: ReadonlyArray<string> = [
  'תוכנית לימודים: רק "בנוי על נושאי הלימוד וסדר הדקדוק של משרד החינוך" (לעולם לא "תואם את תוכנית הלימודים").',
  'שורת חינם: "מתחילים חינם, ללא צורך בכרטיס אשראי".',
  'מחיר אחיד לכולם: ₪39 לחודש / ₪349 לשנה לילד ראשון (בלי "מבצע" או הנחות פרטיות).',
  'פנייה להורים בלשון רבים בלבד ("הילדים שלכם", "נסו"). שיווק חיצוני להורים/מורים בלבד — לא לקטינים.',
  'בלי המלצות מומצאות, מספרי משתמשים מומצאים, הבטחות ציון או תמונות/AI של ילדים.',
];

// ---------------------------------------------------------------------------
// Market Research Digest
// ---------------------------------------------------------------------------

export interface MarketStat {
  label: string;
  value: string;
  note: string;
}

export const MARKET_OVERVIEW_STATS: ReadonlyArray<MarketStat> = [
  { label: 'תלמידי א׳–י״ב בישראל', value: '2.054M', note: '58% יסודי · 16.5% חט"ב · 25.5% תיכון' },
  { label: 'עוגן תמחור (מורה פרטי)', value: '₪5,500–8,000', note: 'בשנה לשיעור שבועי (₪120–250 לשעה)' },
  { label: 'מחיר EnglishVibe Pro', value: '₪39/חודש', note: 'כ-25% ממחיר שיעור פרטי אחד (₪349/שנה)' },
  { label: 'חדירת וואטסאפ בישראל', value: '~98%', note: 'ערוץ ההפצה החזק ביותר בקבוצות כיתה' },
];

export interface MarketSector {
  name: string;
  studentsTotal: string;
  samRate: string;
  kidsPerFamily: string;
  fitNote: string;
}

export const MARKET_SECTORS: ReadonlyArray<MarketSector> = [
  {
    name: 'ממלכתי עברי (חילונים ומסורתיים)',
    studentsTotal: '760,000 (405K יסודי · 145K חט"ב · 210K תיכון)',
    samRate: '95% SAM בעברית',
    kidsPerFamily: '1.55 ילדים/משפחה',
    fitNote: 'ליבת ההשקה הראשונית — נגישות דיגיטלית מלאה, כאב גבוה של זמן מסך והכתבות.',
  },
  {
    name: 'ממלכתי-דתי (חמ"ד)',
    studentsTotal: '330,000 (185K יסודי · 60K חט"ב · 85K תיכון)',
    samRate: '90% SAM בעברית',
    kidsPerFamily: '1.95 ילדים/משפחה',
    fitNote: 'מעורבות הורים גבוהה + יתרון מובנה של "מנוחה בשבת". דורש אישור נטפרי/רימון.',
  },
  {
    name: 'חרדי',
    studentsTotal: '480,000 (300K יסודי · 43K חט"ב · 137K תיכון)',
    samRate: '25% SAM בעברית',
    kidsPerFamily: '2.35 ילדים/משפחה',
    fitNote: 'רק 7% עמידה בדרישות אנגלית בכיתה ט׳; ~60% אינטרנט ביתי מסונן. יתרון Web App ללא חנות.',
  },
  {
    name: 'ערבי (מוסלמים, דרוזים, נוצרים, בדואים)',
    studentsTotal: '484,000 (295K יסודי · 90K חט"ב · 99K תיכון)',
    samRate: '15% SAM בעברית',
    kidsPerFamily: '1.85 ילדים/משפחה',
    fitNote: '>90% סמארטפון (Mobile-First); רק 9% עמידה בכיתה ט׳. התרחבות עתידית עם ממשק ערבי.',
  },
];

export interface MarketPersona {
  id: 'g3_6' | 'g7_9' | 'g1_2' | 'g10_12';
  label: string;
  badge?: string;
  decider: string;
  pain: string;
  objection: string;
  valueProp: string;
  hook: string;
  campaignTag: string;
}

export const MARKET_PERSONAS: ReadonlyArray<MarketPersona> = [
  {
    id: 'g3_6',
    label: 'ג׳–ו׳ (8–12)',
    badge: '⭐ Beachhead #1',
    decider: 'ההורה מחליט ומשלם; הילד לוחץ להמשיך בגלל המשחק.',
    pain: 'אנגלית הופכת למקצוע חובה עם הכתבות ומבחנים שבועיים, וכל שבוע יש מריבה על תרגול מילים.',
    objection: '"יש כבר Duolingo בחינם." מענה: Duolingo לא מותאם לסילבוס בישראל ואי אפשר להדביק בו את רשימת המילים מהמורה.',
    valueProp: 'יבואן רשימות מילים להכתבה + משימות 5 דקות בעברית מלאה + דוח שבועי להורה.',
    hook: 'הכתבה באנגלית ביום חמישי? מקלידים את הרשימה מבית הספר והילדים מתרגלים אותה במשחק.',
    campaignTag: 'wordlist / game / report',
  },
  {
    id: 'g7_9',
    label: 'ז׳–ט׳ (12–15)',
    badge: '⭐ Beachhead #2',
    decider: 'משותף: ההורה מחפש חיסכון מול מורה פרטי; המתבגר דורש מראה בוגר.',
    pain: 'המעבר להקבצות א׳/ב׳ יוצר לחץ; מורה פרטי עולה ₪120–250 לשעה (₪5,500–8,000 בשנה).',
    objection: '"זה נראה משחק של ילדים קטנים." מענה: ערכת Urban Night הבוגרת + אימון מבחנים ייעודי.',
    valueProp: 'תרגול יומי קצר בין שיעורים או כהכנה להקבצות במחיר של רבע שיעור פרטי בחודש.',
    hook: 'שיעור פרטי אחד (כ-₪150) או חודש שלם של תרגול יומי ב-₪39?',
    campaignTag: 'tutor / wordlist',
  },
  {
    id: 'g1_2',
    label: 'א׳–ב׳ (6–8)',
    decider: '100% ההורה בטלפון או טאבלט ביתי.',
    pain: 'הילד עוד לא קורא שוטף, וההורים חוששים מזמן מסך פסיבי ביוטיוב.',
    objection: '"הילד עוד לא יודע לקרוא הוראות." מענה: הקראה מלאה בעברית מנוקדת + שמע באנגלית.',
    valueProp: 'חשיפה ראשונה ורגועה לאנגלית במשחק קצר שמכין את הילד בביטחון לכיתה ג׳.',
    hook: 'עוד לא קוראים? ההוראות מוקראות בקול בעברית — והילדים משחקים לבד.',
    campaignTag: 'young',
  },
  {
    id: 'g10_12',
    label: 'י׳–י״ב (15–18)',
    decider: 'התלמיד/ה יוזם לקראת בגרות; ההורה מאשר תשלום.',
    pain: 'לחץ בגרות 4–5 יח"ל, אנסינים ו-20% ציון דיבור ממוחשב (COBE).',
    objection: '"אפליקציות לא מכינות לבגרות." מענה: מודולים C, E, G, HOTS ותוכנית ספירה לאחור למבחן.',
    valueProp: 'תוכנית תרגול יומית עד המבחן + מבחן סימולציה ותעודת מוכנות.',
    hook: 'מבחן באנגלית בעוד שבועיים? תוכנית תרגול יומית ומבחן סימולציה בעיצוב בוגר.',
    campaignTag: 'exam / tutor',
  },
];

export interface CompetitorRow {
  name: string;
  strength: string;
  weakness: string;
  price: string;
}

export const COMPETITORS: ReadonlyArray<CompetitorRow> = [
  { name: 'Duolingo / ABC', strength: 'גיימיפיקציה חזקה ומותג מוכר', weakness: 'לא בנוי לסילבוס הישראלי, אי אפשר להזין הכתבה, פרסומות בחינם', price: 'חינם עם פרסומות / ~₪50+' },
  { name: 'גלים / אופק (מט"ח)', strength: 'מוכר בבתי הספר ותואם סילבוס', weakness: 'UX מיושן, נתפס כ"שיעורי בית", אפס מוטיבציה אחה"צ', price: 'מוסדי / חלקי' },
  { name: 'Novakid / הלן דורון', strength: 'דיבור אנושי ומובנה', weakness: 'יקר מאוד ותלוי בתיאום שעות קבועות', price: 'מאות–אלפי ₪ בחודש' },
  { name: 'מורים פרטיים', strength: 'התאמה אישית מלאה', weakness: '₪120–250 לשעה; אין תרגול יומי בין שיעורים', price: '₪400–800+ לחודש' },
  { name: 'EnglishVibe', strength: 'עברית ראשונה + הקראה + משחוק + יבואן הכתבות + דוח הורים + שמירת שבת', weakness: 'דורש בניית אמון הורים, אישורי סינון וחדירת מותג', price: 'חינם / ₪39 לחודש (₪349/שנה)' },
];

export const SEASONALITY_HIGHLIGHTS: ReadonlyArray<{ period: string; trigger: string }> = [
  { period: 'דצמבר (עכשיו)', trigger: 'השקה שקטה — ניקוי חיכוכים, פולו-אפ, ותחילת חדירה לכיתות ג׳–ו׳.' },
  { period: 'ינואר–פברואר ⭐', trigger: 'מבחני סמסטר א׳ + בגרויות חורף — שיא כוונת רכישה. פתיחת SEO ומבחן Meta קטן.' },
  { period: 'מאי–יוני ⭐', trigger: 'מתכונות ובגרויות קיץ + מעברי הקבצות לחטיבה/תיכון.' },
  { period: 'אוגוסט–ספטמבר ⭐', trigger: 'חזרה לבית הספר — שיא חיפושי הורים והרשמות שנתיות.' },
];

// ---------------------------------------------------------------------------
// Launch Reviews (dated snapshots, newest first)
// ---------------------------------------------------------------------------

export interface ReviewMetric {
  label: string;
  actual: string;
  gate: string;
  status: 'pass' | 'warn' | 'fail';
}

export interface LaunchReview {
  id: string;
  date: string;
  title: string;
  cohortNote: string;
  summary: string;
  metrics: ReadonlyArray<ReviewMetric>;
  beachheadFinding: string;
  productLeaks: ReadonlyArray<{ title: string; detail: string }>;
}

export const LAUNCH_REVIEWS: ReadonlyArray<LaunchReview> = [
  {
    id: '2026-12-16-week1',
    date: '2026-12-16',
    title: 'סקירת שבוע 1 להשקה השקטה (9–16.12.2026)',
    cohortNote: '57 משתמשים אמיתיים (לאחר ניכוי 8 חשבונות בדיקה)',
    summary:
      'ההפצה בקבוצות הווטסאפ הביאה תנועה ראשונית טובה (~25% המרה מצפייה להרשמה), אך 58% מהנרשמים לא סיימו אף משימה אחת ורק 12.3% חזרו ליום שני. המסקנה: לא לשים כסף על ממומן לפני שמתקנים הפעלה (60%+) והחזרה (25%+), ומסיטים הפצה מכיתה א׳ אל כיתות ג׳–ו׳.',
    metrics: [
      { label: 'נרשמים חדשים', actual: '57 (51 ב-9–12.12, 6 ב-13–16.12)', gate: 'יעד שלב 1: 100 ב-3 שבועות', status: 'warn' },
      { label: 'סיום משימה 1 (Activation)', actual: '42.1% (24/57)', gate: 'שער: > 60% (<40% = בעיית מוצר)', status: 'fail' },
      { label: 'חזרה ליום 2+ (Retention)', actual: '12.3% (7/57) · 3+ ימים: 3.5%', gate: 'שער: > 25% (<15% = לא לממן)', status: 'fail' },
      { label: 'קישור הורה (Parent Link)', actual: '0 לפני 13.12 → 6 אחרי Parent-First', gate: 'שער: > 25%', status: 'pass' },
      { label: 'לולאה ויראלית (הזמנות/חברים)', actual: '0 הזמנות, 0 תחרויות', gate: 'כל הזמנה', status: 'fail' },
      { label: 'ערוץ מוביל', actual: 'ווטסאפ: 36/57 (63%) · פייסבוק פרטי: 2', gate: 'התמקדות בווטסאפ + קבוצות הורים', status: 'pass' },
    ],
    beachheadFinding:
      '54% מהנרשמים (31/57) הגיעו מכיתה א׳ (כולל 8 שנעצרו על ברירת המחדל באונבורדינג), ורק 7 תלמידים מכיתות ג׳, ה׳, ו׳ יחד — הפוך מ-Beachhead #1 במחקר השוק (ג׳–ו׳). לעומת זאת, בחטיבה (ז׳–ט׳) 63% סיימו משימה והמשתמש הפעיל ביותר (87 משימות) הוא מכיתה ט׳.',
    productLeaks: [
      {
        title: '1. יבואן רשימות המילים כמעט שקוף (טופל ב-16.12)',
        detail: 'נוספו כרטיס גילוי אחרי משימה 1 במסך הבית של הילד, כרטיס שיתוף בדשבורד ההורה וקישור ישיר (/?open=word-lists) שפותח מיד את תרגול המילים להכתבה.',
      },
      {
        title: '2. נטישה במשימה 1 (26%) וחיכוך מיקרופון (טופל ב-14.12)',
        detail: 'הנתונים משקפים בעיקר נרשמי 9–12.12 (לפני התיקונים); ב-14.12 שוחררו קיצור משימה 1 ל-3 שלבים לכל הכיתות (7d04e10e) וזיכרון דילוג/חסימת מיקרופון (4e35837d). הערה: 15 הרשומות ב-g1-u11-m1 היו מספר ימי התחלה (starts), לא תקלות.',
      },
      {
        title: '3. תזכורות Push כמעט לא מגיעות (טופל ב-16.12 — מייל שבועי)',
        detail: 'נבנה מייל שבועי אוטומטי להורים בכל יום רביעי ב-16:00 דרך Resend (מכתובת michael@englishvibe.co.il) עם הסרה בלחיצה אחת ומתג בהגדרות; פעיל בפרודקשן ובסטייג׳ינג.',
      },
      {
        title: '4. צוואר בקבוק ב-Parent-First Handover (טופל ב-16.12)',
        detail: 'הפרדת ה-CTA לפי גיל: כיתות א׳–ג׳ מובילות ב״מתחילים עכשיו בטלפון הזה״, כיתות ד׳+ בשליחת קישור מהיר עם שם משתמש ממולא מראש (?u=), וכרטיס ילד שלא התחבר מציג כפתור פעולה ישיר.',
      },
      {
        title: '5. מבחן המיקום הקפיץ ילדים 3–4 כיתות למעלה (טופל ב-21.12)',
        detail: 'בנתוני ההשקה כיתה א׳ הומלצה לכיתה ד׳ וכיתה ד׳ לכיתה ח׳. מעכשיו מבחן אחד מעלה לכל היותר 2 כיתות מעל כיתת בית הספר, ברמת Challenger. בנוסף, כרטיס הילד אצל ההורה לא יגיד ״עוד לא התחבר/ה״ כשהנתונים פשוט לא נטענו.',
      },
      {
        title: '6. ילדים ״נשרפים״ ביום הראשון ולא חוזרים (טופל ב-21.12)',
        detail: 'ילדים שיחקו 7–17 משימות ביום 0 וכמעט אף אחד לא חזר. מעכשיו, ביום הראשון אחרי יעד 3 המשימות, מסך הניצחון ומסך הבית מראים תיבה סגורה שנפתחת מחר עם 20 יהלומים, ולמחרת מתנת ״ברוכים השבים״ פותחת אותה. המשחק לא ננעל. למדוד: day0_chest_shown מול welcome_back_claimed בכרטיס השימוש.',
      },
      {
        title: '7. לא ראינו כמה הורים מגיעים לעמוד ההורים, ו-10 הרשמות סומנו ״other״ (טופל ב-21.12)',
        detail: 'מעכשיו נספרת כל פתיחה של /parents/ ושל /kids/, לפי תגית הקישור, ובלשונית Funnel רואים בכל שורת תגית: עמוד הורים · עמוד ילדים · מסך כניסה · חשבון. ההרשמות ״other״ מ-10–12.12 הגיעו מקישור שאף חלק בקוד לא יוצר (כל הקישורים שלנו משתמשים בתגיות מהרשימה, ואף ילד עוד לא שיתף), ולא ידוע מה הייתה התגית. מעכשיו תגית לא מוכרת נשמרת כקמפיין, ותגית שהודבקה עם סימן כיווניות נסתר או נקודה בסוף נספרת נכון. המקור לא זוהה (כנראה קבוצת וייב-קודינג בפייסבוק, לפי התאריכים); נסגר כלא ידוע. לפוסט בקבוצה: ?src=fb&c=<שם הקבוצה>.',
      },
      {
        title: '8. כל ילד חדש הוריד את שיעורי כיתה ז׳ לשווא, ולחיצה מוקדמת בספר המשחקים לא עשתה כלום (טופל ב-21.12)',
        detail: 'בדיקת כל הבדיקות: לפני סיום ההרשמה האפליקציה טענה את תוכנית כיתה ז׳ (ברירת המחדל) לסנכרון התזכורות — עכשיו רק אחרי ההרשמה, את כיתת הילד. בספר המשחקים משחק שנלחץ לפני שהמילים נטענו נפתח כשהן מגיעות, ותקלת טעינה מציגה ״לנסות שוב״. גם בדיקות ה-e2e של חבילות התוכן ושגיאות lint תוקנו. עדיין אין הרצה אוטומטית של הבדיקות (CI).',
      },
    ],
  },
];
