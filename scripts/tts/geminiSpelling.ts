/**
 * The text the Gemini Hebrew voice is given for a clip. Gemini reads Hebrew by context, so most
 * lines go as written, with no instructions: an instruction in the text is read aloud, and naming
 * the listener ("to a girl") doesn't change the forms it uses. Checked by ear (2026-10):
 * - a word written the same for a girl and a boy ("בנית") is read in either form, so each clip gets
 *   that one word in niqqud for its listener (בָּנִיתְּ banit / בָּנִיתָ banita; the closing sheva
 *   and dagesh mark the girl's form, as in שָׁמַעַתְּ: sheva alone, or none, often gave banita);
 * - a few words it misreads get niqqud too (ובחרי as uvhari, לחץ as lahetz).
 * Azure's IPA list (api/_lib/hebrewPronunciation.ts) stays for the online voice.
 */
import { LISTENER_GENDERED_WORDS, parseListenerGender, SPEAKER_GENDERED, SPEAKER_GENDERED_VERBS, type ListenerGender } from '../../src/services/tts/ttsText';

type GenderedWord = (typeof LISTENER_GENDERED_WORDS)[number];

/** A girl's form of each word that reads by gender. */
export const GEMINI_GIRL_FORMS: Record<GenderedWord, string> = {
  // Shva plus dagesh, like the other girl forms: with the shva alone (בָּנִיתְ) Gemini said banita in
  // many takes; this one was banit in 3 of 3 (2026-11 spelling test)
  בנית: 'בָּנִיתְּ',
  שמעת: 'שָׁמַעַתְּ',
  ששמעת: 'שֶׁשָּׁמַעַתְּ',
  קראת: 'קָרָאתְ',
  סיימת: 'סִייַּמְתְּ',
  דילגת: 'דִּילַגְתְּ',
  אותך: 'אוֹתָךְ',
  שלך: 'שֶׁלָּךְ',
  לך: 'לָךְ',
  שלומך: 'שְׁלוֹמֵךְ',
  איתך: 'אִיתָּךְ',
  בשבילך: 'בִּשְׁבִילֵךְ',
  // "Great!" is feminine (me'ula) for a girl and masculine (me'ule) for a boy
  מעולה: 'מְעֻלָּה',
};

/** A boy's form: without niqqud Gemini sometimes says the girl's (בנית as banit). */
export const GEMINI_BOY_FORMS: Record<GenderedWord, string> = {
  בנית: 'בָּנִיתָ',
  שמעת: 'שָׁמַעְתָּ',
  ששמעת: 'שֶׁשָּׁמַעְתָּ',
  קראת: 'קָרָאתָ',
  סיימת: 'סִייַּמְתָּ',
  דילגת: 'דִּילַגְתָּ',
  אותך: 'אוֹתְךָ',
  שלך: 'שֶׁלְּךָ',
  לך: 'לְךָ',
  שלומך: 'שְׁלוֹמְךָ',
  איתך: 'אִיתְּךָ',
  בשבילך: 'בִּשְׁבִילְךָ',
  מעולה: 'מְעֻלֶּה',
};

/**
 * The verbs of SPEAKER_GENDERED_VERBS in a girl's and a boy's form, said after "אני": the learner is
 * the one saying "I" ("קראת משפט שלם: 'אני רואה תרנגולת'"). After a name ("נועה רואה") they stay as written.
 */
export const GEMINI_SPEAKER_FORMS: Record<(typeof SPEAKER_GENDERED_VERBS)[number], Record<ListenerGender, string>> = {
  רואה: { girl: 'רוֹאָה', boy: 'רוֹאֶה' },
  שותה: { girl: 'שׁוֹתָה', boy: 'שׁוֹתֶה' },
  רוצה: { girl: 'רוֹצָה', boy: 'רוֹצֶה' },
  משקה: { girl: 'מַשְׁקָה', boy: 'מַשְׁקֶה' },
  מכה: { girl: 'מַכָּה', boy: 'מַכֶּה' },
  מחכה: { girl: 'מְחַכָּה', boy: 'מְחַכֶּה' },
  שוחה: { girl: 'שׂוֹחָה', boy: 'שׂוֹחֶה' },
};

const withSpeakerForms = (text: string, gender: ListenerGender): string =>
  text.replace(SPEAKER_GENDERED, (_match, lead: string, verb: keyof typeof GEMINI_SPEAKER_FORMS) => lead + GEMINI_SPEAKER_FORMS[verb][gender]);

/** Words Gemini misreads without niqqud, for every listener. Add one only after hearing it wrong. */
export const GEMINI_SPELLINGS: Readonly<Record<string, string>> = {
  ובחרי: 'וּבִחְרִי',
  // Segol, not tsere: by ear (2026-10) הַקְשֵׁב still came out hakshiv in 4 of 6 takes, הַקְשֶׁב never
  הקשב: 'הַקְשֶׁב',
  והקשב: 'וְהַקְשֶׁב',
  // Qamatz: by ear (2026-10) לְחַץ still came out lahetz in 5 of 18 takes, לְחָץ never
  לחץ: 'לְחָץ',
  וקרא: 'וּקְרָא',
  // "be-BOS" (in the boss), stress on the last syllable; unvoweled it was read "Babos"
  בבוס: 'בְּבּוֹס',
  // Heard wrong in the 2026-10 review, and right once voweled (the listening lab, scripts/tts/geminiLab.ts)
  קראי: 'קִרְאִי',
  וחשבי: 'וְחִשְׁבִי',
  קראו: 'קִרְאוּ',
  וקראי: 'וְקִרְאִי',
  אמרו: 'אִמְרוּ',
  חשבו: 'חִשְׁבוּ',
  מטרייה: 'מִטְרִיָּה',
  דובי: 'דּוּבִי',
  לאוגר: 'לָאוֹגֵר',
  מצדף: 'מִצֶּדֶף',
  מיטה: 'מִטָּה',
  לימון: 'לִימוֹן',
  תרנגולת: 'תַּרְנְגֹלֶת',
  זו: 'זוֹ',
  // Heard wrong in the 2026-11 review (איזו מילה באנגלית פירושה מחבט)
  מחבט: 'מַחְבֵּט',
  // Goat (ez), said "az" (strong) in the 2026-11 review; in grades 1–2 עז is always the goat
  עז: 'עֵז',
  // Heard wrong in the 2026-11-27 review: egg (not bitza), shell, mouth, and "emor" (say)
  ביצה: 'בֵּיצָה',
  צדף: 'צֶדֶף',
  פה: 'פֶּה',
  אמור: 'אֱמוֹר',
  // Map, said "mipo" (from here) in the 2026-12-07 review; every מפה in the app is a map
  מפה: 'מַפָּה',
  למפה: 'לַמַּפָּה',
  // Heard wrong in the 2026-12-07 review: the moon, the bat (with ו and ה), "after"
  ירח: 'יָרֵחַ',
  ומחבט: 'וּמַחְבֵּט',
  המחבט: 'הַמַּחְבֵּט',
  אחרי: 'אַחֲרֵי',
};

/**
 * Words read by their neighbour (2026-12-07 review): ספרו is "count" (sifru) before בקול and "tell"
 * (sapru) elsewhere; birds are counted in the feminine form; צ׳ was said by a name, not its sound.
 */
const PHRASE_SPELLINGS: readonly (readonly [string, string])[] = [
  ['ספרו בקול', 'סִפְרוּ בקול'],
  ['שמונה ציפורים', 'שְׁמוֹנֶה ציפורים'],
  // צְ׳ alone was still said by a name (2026-12-07 compare): the sound in a word it knows
  ['כמו צ׳', 'כמו בְּצִ׳יפְּס'],
  // 2026-12-09 compare: no pause before "ו-th", then garbled with the comma; a list like "sh כמו ש׳,", so th is its own piece.
  // בְּצִ׳יפְּס there came out "chin": the sound itself, in English letters, its own piece (the owner's choice)
  ['כמו בְּצִ׳יפְּס ו-th', 'כמו tch. th'],
  // 2026-12-09 compare: שֶׁלָּךְ at the line's end came out shelcha; the a before the kaf keeps it shelach
  ['למפה שֶׁלָּךְ', 'למפה שֶׁלָּאךְ'],
  // 2026-12-09 compare: a pause after בסוף, and the article "a" said by its name (the owner's choice);
  // "Aye" was heard as "I", so the name goes in Hebrew letters, as on the "a: a bag" line
  ['s בסוף אומר', 's בסוף, אומר'],
  ['ואחר כך a והדבר', 'ואחר כך אֵיי והדבר'],
];

const spellPhrases = (text: string): string => PHRASE_SPELLINGS.reduce((line, [phrase, spelled]) => line.split(phrase).join(spelled), text);

/** A question to the listener that opens with רוצה ("רוצה שאזכיר לך מחר?"): rotza to a girl, rotze to a boy. */
const LISTENER_LEAD_VERB = /^רוצה(?![א-ת])/;
const LISTENER_LEAD_FORMS: Record<ListenerGender, string> = { girl: 'רוֹצָה', boy: 'רוֹצֶה' };

/**
 * Whole lines that come out with an English accent even when each word is right: all of it goes in
 * niqqud, which keeps Gemini on Hebrew sounds. Keyed by the line without its trailing punctuation.
 */
export const GEMINI_FULL_NIQQUD: Readonly<Record<string, string>> = {
  'הקשב ואמור את המילה בקול': 'הַקְשֶׁב וֶאֱמוֹר אֶת הַמִּלָּה בְּקוֹל',
  'הקשיבי ואמרי את המילה בקול': 'הַקְשִׁיבִי וְאִמְרִי אֶת הַמִּלָּה בְּקוֹל',
};

const TRAILING_PUNCTUATION = /[\s:.!?]*$/;

/**
 * אות is feminine, so a count of letters is said in the feminine form: "8 אותיות" came out shmona
 * (2026-11-27 review), it is shmone.
 */
const FEMININE_NUMBERS: Readonly<Record<string, string>> = {
  '2': 'שְׁתֵּי', '3': 'שָׁלוֹשׁ', '4': 'אַרְבַּע', '5': 'חָמֵשׁ', '6': 'שֵׁשׁ', '7': 'שֶׁבַע', '8': 'שְׁמוֹנֶה', '9': 'תֵּשַׁע',
  '10': 'עֶשֶׂר', '11': 'אַחַת עֶשְׂרֵה', '12': 'שְׁתֵּים עֶשְׂרֵה',
};

const sayLetterCountFeminine = (text: string): string =>
  text.replace(/(?<![\d])(\d{1,2}) אותיות/g, (match, count: string) => (FEMININE_NUMBERS[count] ? `${FEMININE_NUMBERS[count]} אותיות` : match));

function applyFullNiqqud(text: string): string {
  const punctuation = TRAILING_PUNCTUATION.exec(text)?.[0] ?? '';
  const line = text.slice(0, text.length - punctuation.length);
  const voweled = GEMINI_FULL_NIQQUD[line];
  return voweled ? voweled + punctuation : text;
}

const HEBREW_LETTER = '\\u05d0-\\u05ea';

function replaceWords(text: string, spellings: Readonly<Record<string, string>>): string {
  const words = Object.keys(spellings);
  if (words.length === 0) return text;
  const pattern = new RegExp(`(?<![${HEBREW_LETTER}])(${words.join('|')})(?![${HEBREW_LETTER}])`, 'g');
  return text.replace(pattern, (word) => spellings[word] ?? word);
}

/**
 * English letters it reads as Hebrew words, by their name: "האות Z" came out as ze (זה). Only a
 * capital letter standing alone; the screen still shows the letter.
 */
export const GEMINI_LETTER_NAMES: Readonly<Record<string, string>> = {
  Z: 'Zed',
};

const LONE_LETTER = /(?<![A-Za-z])([A-Z])(?![A-Za-z])/g;

/** The letters' English names. A Latin letter alone in a Hebrew sentence is sometimes not read at all ("M: אותה אות"). */
const ENGLISH_LETTER_NAMES: Readonly<Record<string, string>> = {
  A: 'Ay', B: 'Bee', C: 'Cee', D: 'Dee', E: 'E', F: 'Eff', G: 'Gee', H: 'Aitch', I: 'Eye', J: 'Jay', K: 'Kay', L: 'El', M: 'Em',
  N: 'En', O: 'Oh', P: 'Pee', Q: 'Cue', R: 'Ar', S: 'Ess', T: 'Tee', U: 'You', V: 'Vee', W: 'Double-u', X: 'Ex', Y: 'Why', Z: 'Zed',
};

/**
 * "B b: אותה אות, גדולה וקטנה" (a capital and its small form on the screen) was read as the letter
 * twice, "bee bee" (2026-11, by ear). Said once, by its name: the Hebrew that follows names both forms.
 */
const LETTER_PAIR = /(?<![A-Za-z])([A-Z]) \1(?![A-Za-z])/gi;

function sayLetterPairOnce(text: string): string {
  return text.replace(LETTER_PAIR, (_pair, letter: string) => ENGLISH_LETTER_NAMES[letter.toUpperCase()] ?? letter);
}

/**
 * "6 six מסתיים באות X": the numeral and its word were read as "six six" (2026-11, by ear). The word
 * alone is heard; the screen keeps the numeral.
 */
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const NUMERAL_BEFORE_WORD = /(?<![\w.])(\d{1,2}) ([A-Za-z]+)(?![A-Za-z])/g;

/** "six זה שש 6": a numeral at the end of a line that names its number in English was read as שש twice (2026-12-07). */
const TRAILING_NUMERAL = /\s+(\d{1,2})\s*$/;

function dropNumeralBeforeItsWord(text: string): string {
  const before = text.replace(NUMERAL_BEFORE_WORD, (match, numeral: string, word: string) =>
    NUMBER_WORDS[Number(numeral)] === word.toLowerCase() ? word : match,
  );
  const trailing = TRAILING_NUMERAL.exec(before);
  const word = trailing ? NUMBER_WORDS[Number(trailing[1])] : undefined;
  const isRepeat = word !== undefined && new RegExp(`(?<![A-Za-z])${word}(?![A-Za-z])`, 'i').test(before);
  return isRepeat && trailing ? before.slice(0, trailing.index) : before;
}

/** A line about letters ("…שייכת לאות…") has its lone Latin letters, capital or small, read by name; elsewhere "I" and "a" are words. */
const LETTER_LINE = /אות(?![א-ת])/;
const ANY_LONE_LETTER = /(?<![A-Za-z'’/])([A-Za-z])(?![A-Za-z'’/])/g;

function sayLoneLettersByName(text: string): string {
  if (!LETTER_LINE.test(text)) return text;
  return text.replace(ANY_LONE_LETTER, (letter) => ENGLISH_LETTER_NAMES[letter.toUpperCase()] ?? letter);
}

/**
 * English lead words that Gemini acts out instead of reading, sent spelled by their sound
 * ("yawn" came out as a yawn in 4 takes; "yon" picked by ear, 2026-11-24).
 */
const LEAD_WORD_SPELLINGS: Readonly<Record<string, string>> = { yawn: 'yon' };

/**
 * Whole lines sent rewritten, from the 2026-11-28 review: "ו" (the gloss of "and") came out in a
 * male voice; "a: a bag" confused it (said without the example, "a" by the letter's name, the owner's choice); "pot" in a Hebrew accent sounds like a rude Hebrew word;
 * "(נמצא)" misled the reading; קרא was read as past tense. The screen keeps the line as written.
 */
const LINE_SPELLINGS: Readonly<Record<string, string>> = {
  ו: 've',
  'בוס: ציד אוצרות בגן': 'הבוס: ציד אוצרות בגן.',
  'לפני דבר אחד צריך להגיד a: a bag.': 'לפני דבר אחד אומרים "אֵיי".',
  'זה pot.': 'זה paht.',
  'הוא / היא (נמצא)': 'הוא או היא.',
  // The letter's name in Hebrew letters, as "אֵיי" above: split into English pieces it did not sound natural
  'זו האות Z. Z כמו zebra': 'זוֹ האות זֶד. זֶד כמו zebra.',
  'קרא את הסיפור הקצר. מה גדול?': 'קְרָא את הסיפור הקצר. מה גדול?',
  // Parent (horeh), voweled at the owner's request after the 2026-12-01 listen (onboarding step 8)
  'קוראים להורה! את התיבה הזאת הורה קורא ומסמן.': 'קוראים לְהוֹרֶה! את התיבה הזאת הוֹרֶה קורא ומסמן.',
  // 2026-12-09 compare: "a" by the letter's name; "(אח)" at the end came out as a sigh, so it is not said
  'a או an?': 'אֵיי או an?',
  'המילה שמתאימה כאן היא "brother" (אח).': 'המילה שמתאימה כאן היא "brother".',
};

/** English words in a Hebrew line said with a Hebrew sound, spelled by their sound (2026-11-28 review). */
const ENGLISH_IN_HEBREW_SPELLINGS: Readonly<Record<string, string>> = { zebra: 'zeebra' };
const ENGLISH_IN_HEBREW = new RegExp(`(?<![A-Za-z])(${Object.keys(ENGLISH_IN_HEBREW_SPELLINGS).join('|')})(?![A-Za-z])`, 'g');

/**
 * The letter R ("Ar") came out in a Hebrew accent before Hebrew words (2026-11-28 review): a comma
 * after it gives it a pause, in place of a full stop right after it.
 */
const R_NAME = /(?<![A-Za-z])Ar(?![A-Za-z,])\.?/g;

const sayEnglishInHebrew = (text: string): string =>
  text.replace(ENGLISH_IN_HEBREW, (word) => ENGLISH_IN_HEBREW_SPELLINGS[word] ?? word).replace(R_NAME, 'Ar,');

/** A Hebrew clip's text (maybe tagged `[to:girl] …`) as Gemini reads it. */

export function toGeminiText(clipText: string): string {
  const { gender, text } = parseListenerGender(clipText);
  if (LINE_SPELLINGS[text]) return LINE_SPELLINGS[text];
  // An English lead word said alone (splitEnglishLead): bare, as picked by ear
  if (!/[א-ת]/.test(text)) return LEAD_WORD_SPELLINGS[text] ?? text;
  const forms = gender === 'girl' ? GEMINI_GIRL_FORMS : gender === 'boy' ? GEMINI_BOY_FORMS : null;
  const paired = sayLoneLettersByName(sayLetterPairOnce(dropNumeralBeforeItsWord(sayLetterCountFeminine(text))));
  const whole = applyFullNiqqud(paired);
  if (whole !== paired) return withFinalStop(whole);
  const forListener = forms && gender ? withSpeakerForms(replaceWords(paired, forms), gender).replace(LISTENER_LEAD_VERB, LISTENER_LEAD_FORMS[gender]) : paired;
  const spelled = replaceWords(spellPhrases(forListener), GEMINI_SPELLINGS).replace(LONE_LETTER, (letter) => GEMINI_LETTER_NAMES[letter] ?? letter);
  return withFinalStop(sayEnglishInHebrew(spelled));
}

const ENDS_WITH_PUNCTUATION = /[.!?:;,…—"”')]$/;

/**
 * A sentence with no closing mark came out sounding like a question (2026-11, by ear). A full stop
 * is not read aloud and keeps the ending falling. Single words (vault, letters) stay as they are.
 */
function withFinalStop(text: string): string {
  const line = text.trimEnd();
  return /\s/.test(line) && !ENDS_WITH_PUNCTUATION.test(line) ? `${line}.` : text;
}
