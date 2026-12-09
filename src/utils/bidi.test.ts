import { describe, expect, it } from 'vitest';
import { formatGainLtr, formatVibeGain, getTextLang, isolateEnglishRuns, isolateLtr } from './bidi';

describe('isolateLtr', () => {
  it('wraps the text in a left-to-right isolate', () => {
    expect(isolateLtr('+10 XP')).toBe('\u2066+10 XP\u2069');
  });
});

describe('formatGainLtr', () => {
  it('puts the plus sign in front of the amount and isolates it', () => {
    expect(formatGainLtr(5, 'XP')).toBe('\u2066+5 XP\u2069');
    expect(formatGainLtr(2, '💎')).toBe('\u2066+2 💎\u2069');
  });
});

describe('getTextLang', () => {
  it('marks English-only text as English', () => {
    expect(getTextLang('She is reading a book.')).toBe('en');
  });

  it('leaves Hebrew and mixed text to the page language', () => {
    expect(getTextLang('לרוץ מהר')).toBeUndefined();
    expect(getTextLang('לרוץ מהר (to run)')).toBeUndefined();
    expect(getTextLang('12')).toBeUndefined();
  });
});

describe('isolateEnglishRuns', () => {
  const ltr = (text: string) => `⁦${text}⁩`;

  it('keeps an English list in one piece and leaves the Hebrew sentence its punctuation', () => {
    expect(isolateEnglishRuns('פעלים שנגמרים ב-sh, ch, s, x או o מקבלים es: watches, goes.')).toBe(
      `פעלים שנגמרים ב-${ltr('sh, ch, s, x')} או ${ltr('o')} מקבלים ${ltr('es: watches, goes')}.`
    );
  });

  it('isolates formulas and words with apostrophes', () => {
    expect(isolateEnglishRuns('עם he / she / it מוסיפים s')).toBe(`עם ${ltr('he / she / it')} מוסיפים ${ltr('s')}`);
    expect(isolateEnglishRuns('ו-mustn’t? אסור!')).toBe(`ו-${ltr('mustn’t')}? אסור!`);
  });

  it('keeps an arrow between English words inside the run, so it points the reading way', () => {
    expect(isolateEnglishRuns('מוסיפים ed: play → played.')).toBe(`מוסיפים ${ltr('ed: play → played')}.`);
  });

  // Mission story hooks and titles (habit audit follow-up, 2026-11-29): punctuation at the edge of an English
  // sentence used to fall outside the run, so a "?", "…" or bracket showed on the wrong side of the English
  it('keeps letters joined by an en dash in order', () => {
    expect(isolateEnglishRuns('אתגר הבוס: צלילי היער D–E–F')).toBe(`אתגר הבוס: צלילי היער ${ltr('D–E–F')}`);
  });

  it('keeps the question mark of an English question with the question', () => {
    expect(isolateEnglishRuns('בואו נשאל ונענה: What do you eat? What do you drink?')).toBe(
      `בואו נשאל ונענה: ${ltr('What do you eat? What do you drink?')}`
    );
    expect(isolateEnglishRuns('ושואלים Would you like…?')).toBe(`ושואלים ${ltr('Would you like…?')}`);
  });

  it('keeps brackets that open and close inside the English with it', () => {
    expect(isolateEnglishRuns('לא אומרים I want אלא I would like (I\'d like), ושואלים')).toBe(
      `לא אומרים ${ltr('I want')} אלא ${ltr("I would like (I'd like)")}, ושואלים`
    );
    expect(isolateEnglishRuns('נלמד: It is raining, We are playing (am / is / are + ing).')).toBe(
      `נלמד: ${ltr('It is raining, We are playing (am / is / are + ing)')}.`
    );
    expect(isolateEnglishRuns('בעזרת Modals (must, should, could) ותוכניות')).toBe(
      `בעזרת ${ltr('Modals (must, should, could)')} ותוכניות`
    );
  });

  it('takes in brackets around English only', () => {
    expect(isolateEnglishRuns('בסביל (Is it used…? Where are they made?) ולומר מי עושה עם by.')).toBe(
      `בסביל ${ltr('(Is it used…? Where are they made?)')} ולומר מי עושה עם ${ltr('by')}.`
    );
    expect(isolateEnglishRuns('מבני היפוך (Inversion: Not only... but also...) ואוצר מילים')).toBe(
      `מבני היפוך ${ltr('(Inversion: Not only... but also...)')} ואוצר מילים`
    );
    expect(isolateEnglishRuns('בעזרת There is (ליחיד) ו-There are (לרבים).')).toBe(
      `בעזרת ${ltr('There is')} (ליחיד) ו-${ltr('There are')} (לרבים).`
    );
  });

  it('keeps an ellipsis and an opening quote that belong to the English', () => {
    expect(isolateEnglishRuns('משתמשים ב-who: the woman who invented…, the boy who built…')).toBe(
      `משתמשים ב-${ltr('who: the woman who invented…, the boy who built…')}`
    );
    expect(isolateEnglishRuns('אומרים said (that) … ומחליפים: "My team is ready" → He said that his team is ready.')).toBe(
      `אומרים ${ltr('said (that)')} … ומחליפים: ${ltr('"My team is ready" → He said that his team is ready')}.`
    );
    expect(isolateEnglishRuns('עם If…, will, ועל חלומות עם If I were…, I would.')).toBe(
      `עם ${ltr('If…, will')}, ועל חלומות עם ${ltr('If I were…, I would')}.`
    );
  });

  it('leaves a bracket that never closes to the Hebrew and still isolates the English after it', () => {
    expect(isolateEnglishRuns('אומרים cat (dog ועוד')).toBe(`אומרים ${ltr('cat')} (${ltr('dog')} ועוד`);
  });

  it('ends a run at a closing bracket it did not open', () => {
    expect(isolateEnglishRuns('דבר אחד (a, one)? There is. שניים או יותר? There are.')).toBe(
      `דבר אחד ${ltr('(a, one)')}? ${ltr('There is')}. שניים או יותר? ${ltr('There are')}.`
    );
  });

  it('keeps a quote that closes after its sentence mark', () => {
    expect(isolateEnglishRuns('Yael said, "My cat is sick." איך מוסרים את זה?')).toBe(
      `${ltr('Yael said, "My cat is sick."')} איך מוסרים את זה?`
    );
  });

  it('leaves the question mark of a Hebrew question about an English word to the Hebrew', () => {
    expect(isolateEnglishRuns('מה בא אחרי has ever?')).toBe(`מה בא אחרי ${ltr('has ever')}?`);
  });

  it('ends a run where a Hebrew sentence ends and the next starts with an English word', () => {
    expect(isolateEnglishRuns('לא אומרים I have been knowing. know הוא פועל מצב: I have known.')).toBe(
      `לא אומרים ${ltr('I have been knowing')}. ${ltr('know')} הוא פועל מצב: ${ltr('I have known')}.`
    );
    expect(isolateEnglishRuns('משתמשים ב-would: I was going to call you. She said that she would come.')).toBe(
      `משתמשים ב-${ltr('would: I was going to call you. She said that she would come')}.`
    );
  });

  it('keeps one-word examples after a Hebrew prefix apart, though a comma joins them', () => {
    expect(isolateEnglishRuns('sh כמו ב-ship, ch כמו ב-chip ו-th כמו ב-bath, עם הלשון.')).toBe(
      `${ltr('sh')} כמו ב-${ltr('ship')}, ${ltr('ch')} כמו ב-${ltr('chip')} ו-${ltr('th')} כמו ב-${ltr('bath')}, עם הלשון.`
    );
  });

  it('keeps one-word examples written with full stops apart', () => {
    expect(isolateEnglishRuns('A כמו apple. B כמו ball. C כמו cat.')).toBe(
      `${ltr('A')} כמו ${ltr('apple')}. ${ltr('B')} כמו ${ltr('ball')}. ${ltr('C')} כמו ${ltr('cat')}.`
    );
  });

  it('leaves Hebrew-only text unchanged', () => {
    expect(isolateEnglishRuns('שלום לכולם!')).toBe('שלום לכולם!');
  });
});

describe('formatVibeGain', () => {
  it('isolates the number and the word inside a right-to-left run, number first', () => {
    expect(formatVibeGain(10)).toBe('⁧⁦+10⁩ ⁦Vibe⁩⁩');
  });
});
