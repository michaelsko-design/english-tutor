/**
 * Bidirectional text helpers (Feature 27: the whole app is right-to-left).
 *
 * Inside a Hebrew sentence, "+10 XP" shows as "XP 10+" because the plus sign takes the
 * sentence's right-to-left direction. JSX can wrap such parts in <bdi>; plain strings
 * (feedback messages, status lines) wrap them in a left-to-right isolate instead.
 */
const LEFT_TO_RIGHT_ISOLATE = '\u2066';
const POP_DIRECTIONAL_ISOLATE = '\u2069';

/** `text` as a left-to-right island inside right-to-left text. */
export function isolateLtr(text: string): string {
  return `${LEFT_TO_RIGHT_ISOLATE}${text}${POP_DIRECTIONAL_ISOLATE}`;
}

/**
 * The core of an English run: words joined by spaces and English punctuation, from its first letter to its
 * last letter or digit ("sh, ch, s, x", "es: watches, goes", "he / she / it", "D–E–F", "Is it used…? Where").
 * A Hebrew letter always ends it, and so does a full stop, "?" or "!" before a lowercase word: there the Hebrew
 * sentence ends and the next one starts with an English word ("Unlike the poem. in contrast פותח משפט").
 */
const ENGLISH_CORE = /[A-Za-z][A-Za-z0-9'’]*(?:(?:[\s,/+:;→\-–…()"]|\.{2,}|[.?!](?!\s+[a-z]))+[A-Za-z0-9][A-Za-z0-9'’]*)*/g;
/** An ellipsis straight after the last word ("built…", "but also...") */
const TRAILING_ELLIPSIS = /^(?:…|\.{3})+/;
/** A question or exclamation mark straight after the last word */
const TRAILING_MARK = /^[?!]+/;
/** Punctuation that never ends a run: it belongs to the Hebrew sentence around it */
const LOOSE_END = /[\s,:;\-–(]$/;

const count = (text: string, char: string): number => text.split(char).length - 1;

/** A run ending in punctuation of the Hebrew around it: a comma, colon, a full stop (not an ellipsis), a stray quote. */
function isLooseEnd(run: string): boolean {
  if (LOOSE_END.test(run)) return true;
  if (run.endsWith('.')) return !run.endsWith('..');
  return run.endsWith('"') && count(run, '"') % 2 === 1;
}

/**
 * Where a run should end when a sentence mark joins it to a single word: "apple. B כמו" is two runs (each with its
 * Hebrew), while "call you. She said that she would come" is one English stretch. The full length when none.
 */
function endBeforeLoneWord(run: string): number {
  const SENTENCE_BREAK = /(?<!\.)[.?!]\s+/g;
  for (let m = SENTENCE_BREAK.exec(run); m; m = SENTENCE_BREAK.exec(run)) {
    const rest = run.slice(m.index + m[0].length);
    const next = rest.search(/(?<!\.)[.?!]\s/);
    if (!/\s/.test(next >= 0 ? rest.slice(0, next) : rest)) return m.index;
  }
  return run.length;
}

/**
 * A word after a Hebrew prefix ("ב-ship") is one example, even when a comma joins it to the next word
 * ("ב-ship, ch כמו ב-chip"): joined, the two would show left to right, "ch" first for a Hebrew reader.
 */
const AFTER_HEBREW_PREFIX = /[א-ת]-$/;
const TWO_WORDS_BY_COMMA = /^[^\s,]+(?=,\s+[^\s,]+$)/;

function endAfterPrefixedWord(text: string, start: number, end: number): number {
  if (!AFTER_HEBREW_PREFIX.test(text.slice(Math.max(0, start - 2), start))) return end;
  const word = TWO_WORDS_BY_COMMA.exec(text.slice(start, end));
  return word ? start + word[0].length : end;
}

/** The index of the first ")" with no "(" before it, or -1. */
function findUnopenedClose(run: string): number {
  let depth = 0;
  for (let i = 0; i < run.length; i++) {
    if (run[i] === '(') depth += 1;
    else if (run[i] === ')' && --depth < 0) return i;
  }
  return -1;
}

/** Where an English run starts and ends once the punctuation at its edges is settled. */
function settleRun(text: string, start: number, end: number, minStart: number): [number, number] {
  let s = start;
  let e = endAfterPrefixedWord(text, start, start + endBeforeLoneWord(text.slice(start, end)));
  if (e === end) e += text.slice(end).match(TRAILING_ELLIPSIS)?.[0].length ?? 0;
  // An English sentence ("What do you drink?") keeps its mark; a word asked about in Hebrew
  // ("מה בא אחרי has ever?", "ו-mustn’t? אסור!") leaves it to the Hebrew question
  if (/^[A-Z]/.test(text[s]) && /\s/.test(text.slice(s, e))) e += text.slice(e).match(TRAILING_MARK)?.[0].length ?? 0;

  // A closing bracket the run didn't open ends it ("(a, one)? There is" is two runs)
  const unopened = findUnopenedClose(text.slice(s, e));
  if (unopened >= 0) e = s + unopened;

  // Brackets: the closing one of an opening inside, or both around English only
  const opens = count(text.slice(s, e), '(');
  const closes = count(text.slice(s, e), ')');
  if (opens > closes && text[e] === ')') e += 1;
  else if (opens === closes && s > minStart && text[s - 1] === '(' && text[e] === ')') {
    s -= 1;
    e += 1;
  }
  // A quote opened just before the English and closed inside it ("My team is ready" → ...), or opened
  // inside and closed after its sentence's own mark (Yael said, "My cat is sick.")
  if (count(text.slice(s, e), '"') % 2 === 1) {
    const closing = text.slice(e).match(/^[.?!…]?"/)?.[0];
    if (s > minStart && text[s - 1] === '"') s -= 1;
    else if (closing) e += closing.length;
  }

  // A bracket still open inside the run belongs to the Hebrew text: the run stops before it
  const run = text.slice(s, e);
  if (count(run, '(') > count(run, ')')) e = s + run.lastIndexOf('(');
  while (e > s && isLooseEnd(text.slice(s, e))) e -= 1;
  return [s, e];
}

/**
 * Hebrew text with every English run isolated left-to-right. Without it, the commas and colons
 * inside an English list take the Hebrew direction and the list comes out in the wrong order, and a
 * "?", "…" or bracket at the edge of an English sentence shows on the wrong side of it.
 * Read-aloud strips the isolates (`toSpeakableText`), so clip keys don't change.
 */
export function isolateEnglishRuns(text: string): string {
  const parts: string[] = [];
  let done = 0;
  ENGLISH_CORE.lastIndex = 0;
  for (let match = ENGLISH_CORE.exec(text); match; match = ENGLISH_CORE.exec(text)) {
    const [s, e] = settleRun(text, match.index, match.index + match[0].length, done);
    parts.push(text.slice(done, s), isolateLtr(text.slice(s, e)));
    done = e;
    // A run cut short at an open bracket goes on searching from there ("cat (dog" isolates "dog" too)
    ENGLISH_CORE.lastIndex = e;
  }
  parts.push(text.slice(done));
  return parts.join('');
}

/** A gained amount, e.g. "+10 XP" or "+2 💎", isolated so its plus sign stays in front. */
export function formatGainLtr(amount: number, unit: string): string {
  return isolateLtr(`+${amount} ${unit}`);
}

/** A gained Vibe amount as text: the number first when read right to left, with its plus sign in front. */
export function formatVibeGain(amount: number): string {
  return `⁧${isolateLtr(`+${amount}`)} ${isolateLtr('Vibe')}⁩`;
}

/**
 * The language to mark on text that may be English or Hebrew (answer options), so screen readers
 * read English with an English voice. Mixed text stays with the page's Hebrew.
 */
export function getTextLang(text: string): 'en' | undefined {
  return /[A-Za-z]/.test(text) && !/[֐-׿]/.test(text) ? 'en' : undefined;
}
