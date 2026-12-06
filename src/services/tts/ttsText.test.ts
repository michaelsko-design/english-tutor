import { describe, expect, it } from 'vitest';
import {
  addListenerGender,
  splitHebrewCloser,
  splitEnglishLead,
  hebrewLineParts,
  splitHebrewOpener,
  parseListenerGender,
  buildLiveTtsQuery,
  getClipKey,
  getClipSpeed,
  getClipText,
  getSpeedBucket,
  isCloudSpeakable,
  isHebrewSpeakable,
  isSpeakableBy,
  splitLangRuns,
  letterToken,
  parseLetterToken,
  toPlainSpeech,
  MAX_TTS_CHARS,
  normalizeTtsText,
  toSpeakableText,
} from './ttsText';

describe('toSpeakableText', () => {
  it('drops bidi isolates, so an isolated English run keeps the clip key', () => {
    expect(toSpeakableText('A כמו ⁦apple⁩.')).toBe('A כמו apple.');
  });

  it('reads blanks as "blank" and drops emoji', () => {
    expect(toSpeakableText('I ___ a cat 🐱')).toBe('I blank a cat');
  });

  it('drops the keycap mark of a keycap emoji', () => {
    expect(toSpeakableText('What is this? 3️⃣')).toBe('What is this? 3');
  });
});

describe('normalizeTtsText', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeTtsText('  Hello \n  world  ')).toBe('Hello world');
  });
});

describe('getClipText', () => {
  it('lowercases a single word and drops its edge punctuation', () => {
    expect(getClipText('School.')).toBe('school');
    expect(getClipText('"Hi,"')).toBe('hi');
  });

  it('keeps the pronoun I capitalized', () => {
    expect(getClipText('I')).toBe('I');
  });

  it('keeps sentences as written', () => {
    expect(getClipText('I like  Apples.')).toBe('I like Apples.');
  });
});

describe('isCloudSpeakable', () => {
  it('accepts plain English', () => {
    expect(isCloudSpeakable("Don't forget your hat!")).toBe(true);
  });

  it('accepts accented Latin letters and grammar formulas', () => {
    expect(isCloudSpeakable('Does this café serve matcha?')).toBe(true);
    expect(isCloudSpeakable('If + had + V3, would have + V3')).toBe(true);
  });

  it('rejects Hebrew, empty and over-long text', () => {
    expect(isCloudSpeakable('שלום')).toBe(false);
    expect(isCloudSpeakable('   ')).toBe(false);
    expect(isCloudSpeakable('a'.repeat(MAX_TTS_CHARS + 1))).toBe(false);
  });

  it('allows a longer limit for rendered clips', () => {
    expect(isCloudSpeakable('a '.repeat(150), 2000)).toBe(true);
  });

  it('rejects markup characters', () => {
    expect(isCloudSpeakable('<speak>hi</speak>')).toBe(false);
  });
});

describe('speed buckets', () => {
  it('treats 0.8 and below as slow', () => {
    expect(getSpeedBucket(0.65)).toBe('slow');
    expect(getSpeedBucket(0.8)).toBe('slow');
    expect(getSpeedBucket(0.85)).toBe('normal');
  });

  it('only single words get a slow clip', () => {
    expect(getClipSpeed('cat', 'slow')).toBe('slow');
    expect(getClipSpeed('a big cat', 'slow')).toBe('normal');
  });
});

describe('getClipKey', () => {
  it('gives a word chip and a vocabulary word the same key', () => {
    expect(getClipKey('School.', 'normal')).toBe(getClipKey('school', 'normal'));
  });

  it('tells speeds and texts apart', () => {
    expect(getClipKey('cat', 'slow')).not.toBe(getClipKey('cat', 'normal'));
    expect(getClipKey('cat', 'normal')).not.toBe(getClipKey('cap', 'normal'));
  });

  it('uses the normal clip for a slow sentence', () => {
    expect(getClipKey('a big cat', 'slow')).toBe(getClipKey('a big cat', 'normal'));
  });
});

describe('buildLiveTtsQuery', () => {
  it('survives URL parsing unchanged, apostrophes included', () => {
    const query = buildLiveTtsQuery("Don't stop (now)!", 'female', 'normal');
    expect(new URL(`https://app.test/api/tts${query}`).search).toBe(query);
    expect(new URL(`https://app.test/api/tts${query}`).searchParams.get('t')).toBe("Don't stop (now)!");
  });
});

describe('isHebrewSpeakable', () => {
  it('accepts Hebrew with English words, quotes and Hebrew punctuation', () => {
    expect(isHebrewSpeakable('מעולה! cat פירושו "חתול".')).toBe(true);
    expect(isHebrewSpeakable('כיתה א׳ — מתחילים!')).toBe(true);
  });

  it('refuses text without Hebrew, unsupported characters or too long', () => {
    expect(isHebrewSpeakable('hello')).toBe(false);
    expect(isHebrewSpeakable('שלום <b>')).toBe(false);
    expect(isHebrewSpeakable('א'.repeat(MAX_TTS_CHARS + 1))).toBe(false);
  });

  it('is what the Hebrew voice reads, while the English voices read English', () => {
    expect(isSpeakableBy('he-female', 'שלום')).toBe(true);
    expect(isSpeakableBy('he-female', 'hello')).toBe(false);
    expect(isSpeakableBy('female', 'שלום')).toBe(false);
  });
});

describe('splitLangRuns', () => {
  it('splits Hebrew text into Hebrew and English runs', () => {
    expect(splitLangRuns('A כמו apple. B כמו ball.')).toEqual([
      { lang: 'en', text: 'A' },
      { lang: 'he', text: ' כמו ' },
      { lang: 'en', text: 'apple. B' },
      { lang: 'he', text: ' כמו ' },
      { lang: 'en', text: 'ball' },
      { lang: 'he', text: '.' },
    ]);
  });

  it('keeps a Hebrew-only text as one run', () => {
    expect(splitLangRuns('שימו לב!')).toEqual([{ lang: 'he', text: 'שימו לב!' }]);
  });
});

describe('letter tokens', () => {
  it('keeps a letter token as its own clip text and reads it as capitals elsewhere', () => {
    expect(letterToken('B')).toBe('[letter:b]');
    expect(getClipText('[letter:b]')).toBe('[letter:b]');
    expect(parseLetterToken('[letter:sh]')).toBe('SH');
    expect(parseLetterToken('ball')).toBeNull();
    expect(toPlainSpeech('[letter:a]')).toBe('A');
    expect(toPlainSpeech('[letter:z]')).toBe('Zed');
    expect(toPlainSpeech('apple')).toBe('apple');
  });
});

describe('listener gender', () => {
  it('tags a Hebrew line whose words read by gender, and only those', () => {
    expect(addListenerGender('מעולה! בנית את המילה cat', 'girl')).toBe('[to:girl] מעולה! בנית את המילה cat');
    expect(addListenerGender('מעולה! בנית את המילה cat', 'boy')).toBe('[to:boy] מעולה! בנית את המילה cat');
    expect(addListenerGender('הקשיבי ובחרי את האות:', 'girl')).toBe('הקשיבי ובחרי את האות:');
    // A longer word that contains one isn't tagged
    expect(addListenerGender('הבנית שלו', 'girl')).toBe('הבנית שלו');
    expect(addListenerGender('מעולה! בנית', null)).toBe('מעולה! בנית');
  });

  it('tags the "you" words written alike for a girl and a boy (לך, שלומך, איתך, בשבילך)', () => {
    expect(addListenerGender('איך קוראים לך?', 'boy')).toBe('[to:boy] איך קוראים לך?');
    expect(addListenerGender('שלום! מה שלומך היום?', 'girl')).toBe('[to:girl] שלום! מה שלומך היום?');
    expect(addListenerGender('העוגה בשבילך.', 'boy')).toBe('[to:boy] העוגה בשבילך.');
    // Not inside another word: הלך, נלך
    expect(addListenerGender('החתול שלי הלך לאיבוד.', 'girl')).toBe('החתול שלי הלך לאיבוד.');
    expect(addListenerGender('בואו נלך למסיבה!', 'boy')).toBe('בואו נלך למסיבה!');
  });

  it('says a line that calls someone by name to that person, whatever the learner', () => {
    expect(addListenerGender('מה שלומך, דן?', 'girl')).toBe('[to:boy] מה שלומך, דן?');
    expect(addListenerGender('דן, כמה חתולים יש לך?', 'girl')).toBe('[to:boy] דן, כמה חתולים יש לך?');
    expect(addListenerGender('היי, סבתא! מה שלומך היום?', 'boy')).toBe('[to:girl] היי, סבתא! מה שלומך היום?');
    expect(addListenerGender('שתהיה לך שנה טובה, אמא!', 'boy')).toBe('[to:girl] שתהיה לך שנה טובה, אמא!');
    // A name that is talked about, not called, leaves the line to the learner
    expect(addListenerGender('אמא שלך בבית?', 'boy')).toBe('[to:boy] אמא שלך בבית?');
    expect(addListenerGender('דן, כמה חתולים יש לך?', null)).toBe('דן, כמה חתולים יש לך?');
  });

  it('tags a line where the learner says "אני" with a verb written alike for a girl and a boy', () => {
    expect(addListenerGender('אני שותה חלב.', 'girl')).toBe('[to:girl] אני שותה חלב.');
    expect(addListenerGender('אני רואה שעון.', 'boy')).toBe('[to:boy] אני רואה שעון.');
    expect(addListenerGender('אני לא רוצה לישון.', 'boy')).toBe('[to:boy] אני לא רוצה לישון.');
    // The learner says "I", so a name called in the line doesn't change it
    expect(addListenerGender('אמא, אני רואה כלב!', 'boy')).toBe('[to:boy] אמא, אני רואה כלב!');
    // A verb said of someone else, or one written per gender, isn't tagged
    expect(addListenerGender('נועה רואה כלב.', 'girl')).toBe('נועה רואה כלב.');
    expect(addListenerGender('אני גרה ליד דן.', 'girl')).toBe('אני גרה ליד דן.');
  });

  it('reads the tag back, and a tagged line is still speakable Hebrew', () => {
    const tagged = addListenerGender('סיימת את המשימה!', 'boy');
    expect(addListenerGender(tagged, 'girl')).toBe(tagged);
    expect(parseListenerGender(tagged)).toEqual({ gender: 'boy', text: 'סיימת את המשימה!' });
    expect(parseListenerGender('סיימת את המשימה!')).toEqual({ gender: null, text: 'סיימת את המשימה!' });
    expect(isHebrewSpeakable(tagged)).toBe(true);
    expect(getClipKey(tagged, 'normal')).not.toBe(getClipKey(addListenerGender('סיימת את המשימה!', 'girl'), 'normal'));
  });
});

describe('splitHebrewOpener', () => {
  it('splits a line that opens with the praise and goes on', () => {
    expect(splitHebrewOpener('מעולה! duck מתחיל באות D.')).toEqual({ opener: 'מעולה!', rest: 'duck מתחיל באות D.' });
  });

  it('splits "לא בדיוק —" off a wrong-answer line, so the explanation is the clip it already has alone', () => {
    const explanation = 'מילים מתחרזות מסתיימות באותו צליל: big ו-pig מסתיימות ב-ig.';
    expect(splitHebrewOpener(`לא בדיוק — ${explanation}`)).toEqual({ opener: 'לא בדיוק —', rest: explanation });
  });

  it('leaves other lines whole', () => {
    expect(splitHebrewOpener('מעולה!')).toBeNull();
    expect(splitHebrewOpener('אמרו מעולה! cat')).toBeNull();
    expect(splitHebrewOpener('כל הכבוד!')).toBeNull();
  });
});

describe('splitHebrewCloser', () => {
  it('splits a shared ending off a line', () => {
    expect(splitHebrewCloser('card היא מילה אחרת מהרשימה. נסה שוב!')).toEqual({ body: 'card היא מילה אחרת מהרשימה.', closer: 'נסה שוב!' });
  });

  it('prefers the longer ending', () => {
    expect(splitHebrewCloser('כמעט. אמרי את המילה לאט ונסי שוב!')?.closer).toBe('אמרי את המילה לאט ונסי שוב!');
  });

  it('leaves the ending alone when it is not its own sentence or the whole line', () => {
    expect(splitHebrewCloser('נסי שוב!')).toBeNull();
    expect(splitHebrewCloser('הקשיבי ונסי שוב!')).toBeNull();
    expect(splitHebrewCloser('בואו נסו שוב!')).toBeNull();
  });
});

describe('splitEnglishLead', () => {
  it('splits an English word off a shared middle', () => {
    expect(splitEnglishLead('card היא מילה אחרת מהרשימה.')).toEqual({ lead: 'card', middle: 'היא מילה אחרת מהרשימה.' });
    expect(splitEnglishLead('Of course! היא מילה אחרת מהרשימה.')).toEqual({ lead: 'Of course!', middle: 'היא מילה אחרת מהרשימה.' });
  });

  it('leaves other lines alone: other Hebrew after the word, Hebrew in the lead, or no lead', () => {
    expect(splitEnglishLead('J כמו מיץ')).toBeNull();
    expect(splitEnglishLead('ב-card היא מילה אחרת מהרשימה.')).toBeNull();
    expect(splitEnglishLead('היא מילה אחרת מהרשימה.')).toBeNull();
    expect(splitEnglishLead('fox היא מילה אחרת מהרשימה. עוד')).toBeNull();
  });
});

describe('hebrewLineParts', () => {
  it('says an opener line as the opener, its own text and the closer', () => {
    expect(hebrewLineParts('לא בדיוק — cat פירושו "חתול". נסה שוב!')).toEqual([
      { text: 'לא בדיוק —', voice: 'he' },
      { text: 'cat פירושו "חתול".', voice: 'he' },
      { text: 'נסה שוב!', voice: 'he' },
    ]);
  });

  it('says a line with only a closer as its own text, then the closer', () => {
    expect(hebrewLineParts('כמעט. אמרי את המילה לאט ונסי שוב!')).toEqual([
      { text: 'כמעט.', voice: 'he' },
      { text: 'אמרי את המילה לאט ונסי שוב!', voice: 'he' },
    ]);
  });

  it('says an English lead word on its own, in the Hebrew voice, before a shared middle and the closer', () => {
    expect(hebrewLineParts('card היא מילה אחרת מהרשימה. נסי שוב!')).toEqual([
      { text: 'card', voice: 'he' },
      { text: 'היא מילה אחרת מהרשימה.', voice: 'he' },
      { text: 'נסי שוב!', voice: 'he' },
    ]);
    expect(hebrewLineParts('happy birthday היא מילה אחרת מהרשימה. נסה שוב!')?.map((part) => part.text)[0]).toBe('happy birthday');
  });

  it('keeps the English voice only for an English rest after an opener', () => {
    expect(hebrewLineParts('כל הכבוד! "The king has a gold crown."')).toEqual([
      { text: 'כל הכבוד!', voice: 'he' },
      { text: 'The king has a gold crown.', voice: 'en' },
    ]);
    expect(hebrewLineParts('לא בדיוק — "The cat." נסו שוב!')?.map((part) => part.voice)).toEqual(['he', 'he', 'he']);
  });

  it('is null for a line said as one clip', () => {
    expect(hebrewLineParts('שלום לכולם')).toBeNull();
    expect(hebrewLineParts('הקשיבי ונסי שוב!')).toBeNull();
  });
});

describe('toSpeakableText arrow button', () => {
  it('says the ➡️ button in Hebrew text and drops it from English text', () => {
    expect(toSpeakableText('לחצי על ➡️ כדי לשמוע')).toBe('לחצי על כפתור החץ כדי לשמוע');
    expect(toSpeakableText('Press ➡️ now')).toBe('Press  now');
  });
});
