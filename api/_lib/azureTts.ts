/**
 * Azure Neural text-to-speech, shared by the /api/tts proxy and the clip render script
 * (scripts/tts/renderClips.ts). Voices and prosody live here only, so changing a voice is one edit
 * (and a re-render of the clips).
 */
import {
  parseLetterToken,
  parseListenerGender,
  splitLangRuns,
  type ClipVoice,
  type ListenerGender,
  type TtsSpeed,
} from '../../src/services/tts/ttsText.js';
import { markPronunciations } from './hebrewPronunciation.js';

export type TtsVoiceId = ClipVoice;

/**
 * Hebrew is read by a multilingual voice: it speaks the Hebrew and switches to native English for
 * the English words inside an instruction ("מעולה! cat פירושו חתול"). Chosen by ear over
 * he-IL-HilaNeural, which reads those words with a Hebrew accent.
 */
export const AZURE_VOICE_NAMES: Record<TtsVoiceId, string> = {
  female: 'en-US-AvaNeural',
  'he-female': 'en-US-AvaMultilingualNeural',
};

const XML_LANG = { en: 'en-US', he: 'he-IL' } as const;

const PROSODY_RATE: Record<TtsSpeed, string> = {
  normal: '-8%',
  slow: '-30%',
};

/** Silence before the speech, so a phone or Bluetooth speaker that wakes up late doesn't cut the first sound. */
const LEADING_BREAK_MS = 200;

export const AZURE_OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';

export interface AzureConfig {
  key: string;
  region: string;
}

export class AzureTtsError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AzureTtsError';
  }
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** A Hebrew run with its misread words spelled out in IPA (hebrewPronunciation.ts); English as it is. */
function buildRunText(text: string, lang: 'en' | 'he', gender: ListenerGender | null): string {
  if (lang === 'en') return withEnglishPronunciations(escapeXml(text));
  return markPronunciations(text, gender)
    .map((segment) =>
      segment.ipa
        ? `<phoneme alphabet="ipa" ph="${escapeXml(segment.ipa)}">${escapeXml(segment.text)}</phoneme>` +
          (segment.pauseAfterMs ? `<break time="${segment.pauseAfterMs}ms"/>` : '')
        : escapeXml(segment.text),
    )
    .join('');
}

/**
 * Hebrew text as <lang> runs, so the multilingual voice switches language at each English word.
 * A `[to:girl]` / `[to:boy]` tag says whom it addresses, for words like "בנית" (banit / banita).
 */
function buildHebrewBody(tagged: string, speed: TtsSpeed): string {
  const { gender, text } = parseListenerGender(tagged);
  return splitLangRuns(text)
    .map(
      (run) =>
        `<lang xml:lang="${XML_LANG[run.lang]}"><prosody rate="${PROSODY_RATE[speed]}">${buildRunText(run.text, run.lang, gender)}</prosody></lang>`,
    )
    .join('');
}

/** Letter names as Israeli schools teach them, where the American voice differs: Z is "zed", not "zee". */
const LETTER_NAME_IPA: Readonly<Record<string, string>> = { Z: 'zɛd' };
const LONE_CAPITAL = /(?<![A-Za-z])([A-Z])(?![A-Za-z])/g;

function sayLetterName(letter: string): string {
  const ipa = LETTER_NAME_IPA[letter];
  return ipa ? `<phoneme alphabet="ipa" ph="${ipa}">${letter}</phoneme>` : letter;
}

/**
 * Every letter's name in IPA, for a letter said alone (`[letter:a]`). Read as a spelled-out
 * character, a lone letter came out clipped and odd ("A" above all); said as a word with its
 * pronunciation given, it gets a word's natural shape. Z stays "zed" (LETTER_NAME_IPA).
 */
const LONE_LETTER_IPA: Readonly<Record<string, string>> = {
  A: 'eɪ', B: 'biː', C: 'siː', D: 'diː', E: 'iː', F: 'ɛf', G: 'dʒiː', H: 'eɪtʃ', I: 'aɪ',
  J: 'dʒeɪ', K: 'keɪ', L: 'ɛl', M: 'ɛm', N: 'ɛn', O: 'oʊ', P: 'piː', Q: 'kjuː', R: 'ɑɹ',
  S: 'ɛs', T: 'tiː', U: 'juː', V: 'viː', W: 'ˈdʌ.bəl.juː', X: 'ɛks', Y: 'waɪ',
  ...LETTER_NAME_IPA,
};

/**
 * A vowel said alone is a single long sound, and the voice made it odd even in IPA (by ear,
 * 2026-12-09); written as a short word it gets a word's natural shape.
 */
const LONE_VOWEL_WORDS: Readonly<Record<string, string>> = {
  // "Ay." was read "eye"; plain IPA came out short ("eh"), and a long vowel lost the glide: so a
  // long vowel, said slower, ending on an explicit "y".
  A: '<prosody rate="-20%"><phoneme alphabet="ipa" ph="ˈeːɪj">A</phoneme>.</prosody>',
  E: 'Ee.',
  I: 'Eye.',
  O: 'Oh.',
  U: 'You.',
};

/**
 * Letters kept as first rendered (spelled out as a character): every other take of B ("biː",
 * "Bee.", slower) sounded more like "P" to the owner's ear, 2026-12-09.
 */
const SPELLED_OUT_LETTERS: ReadonlySet<string> = new Set(['B']);

/** A letter token's letters ("SH") as their names, one word each, at the normal clip speed. */
function sayLoneLetters(letters: string): string {
  if (SPELLED_OUT_LETTERS.has(letters)) return `<say-as interpret-as="characters">${letters}</say-as>`;
  const vowelWord = LONE_VOWEL_WORDS[letters];
  if (vowelWord) return `<prosody rate="${PROSODY_RATE.normal}">${vowelWord}</prosody>`;
  const names = [...letters]
    .map((letter) => `<phoneme alphabet="ipa" ph="${LONE_LETTER_IPA[letter]}">${letter}</phoneme>`)
    .join(' ');
  return `<prosody rate="${PROSODY_RATE.normal}">${names}</prosody>`;
}

/** English (already XML-escaped) with a lone capital letter said by its taught name ("Z is for zebra"). */
function withLetterNames(escaped: string): string {
  return escaped.replace(LONE_CAPITAL, (letter) => sayLetterName(letter));
}

/**
 * Hebrew words used in English sentences, said the Israeli way where the American voice says them
 * otherwise: "sukkah" is soo-KAH, not SUK-uh. A change here re-renders every clip with the word
 * (`npm run tts:render -- --redo <word>`).
 */
const ENGLISH_WORD_IPA: Readonly<Record<string, string>> = {
  sukkah: 'suːˈkɑː',
  sukkahs: 'suːˈkɑːz',
};
const LEXICON_WORD = new RegExp(`\\b(${Object.keys(ENGLISH_WORD_IPA).join('|')})\\b`, 'gi');

/** Words read aloud by `ENGLISH_WORD_IPA`, so a re-render can find their clips. */
export function hasEnglishLexiconWord(text: string): boolean {
  return new RegExp(LEXICON_WORD.source, 'i').test(text);
}

/** English (already XML-escaped) with taught letter names and the lexicon's words in IPA. */
function withEnglishPronunciations(escaped: string): string {
  return withLetterNames(escaped).replace(
    LEXICON_WORD,
    (word) => `<phoneme alphabet="ipa" ph="${ENGLISH_WORD_IPA[word.toLowerCase()]}">${word}</phoneme>`,
  );
}

/** A render that differs from the live voice: the clip render's new English sound (scripts/tts/englishSound.ts). */
export interface SynthesizeOptions {
  voiceName?: string;
  outputFormat?: string;
}

export function buildSsml(text: string, voice: TtsVoiceId, speed: TtsSpeed, voiceName: string = AZURE_VOICE_NAMES[voice]): string {
  const isHebrew = voice === 'he-female';
  const letters = parseLetterToken(text);
  const english = letters
    ? sayLoneLetters(letters)
    : `<prosody rate="${PROSODY_RATE[speed]}">${withEnglishPronunciations(escapeXml(text))}</prosody>`;
  const body = isHebrew ? buildHebrewBody(text, speed) : english;
  return (
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${isHebrew ? XML_LANG.he : XML_LANG.en}">` +
    `<voice name="${voiceName}">` +
    `<break time="${LEADING_BREAK_MS}ms"/>` +
    body +
    `</voice></speak>`
  );
}

/** Reads AZURE_SPEECH_KEY / AZURE_SPEECH_REGION, or null when either is missing. */
export function readAzureConfig(env: Record<string, string | undefined>): AzureConfig | null {
  const key = env.AZURE_SPEECH_KEY?.trim();
  const region = env.AZURE_SPEECH_REGION?.trim();
  if (!key || !region || !/^[a-z0-9]+$/i.test(region)) return null;
  return { key, region };
}

/** Synthesizes one phrase to MP3 bytes. Throws AzureTtsError with Azure's HTTP status on failure. */
export async function synthesize(
  text: string,
  voice: TtsVoiceId,
  speed: TtsSpeed,
  config: AzureConfig,
  timeoutMs: number,
  fetchImpl: typeof fetch = fetch,
  options: SynthesizeOptions = {},
): Promise<ArrayBuffer> {
  const response = await fetchImpl(`https://${config.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': config.key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': options.outputFormat ?? AZURE_OUTPUT_FORMAT,
      'User-Agent': 'englishvibe-tts',
    },
    body: buildSsml(text, voice, speed, options.voiceName),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new AzureTtsError(`Azure TTS failed with status ${response.status}`, response.status);
  }
  const audio = await response.arrayBuffer();
  if (audio.byteLength === 0) throw new AzureTtsError('Azure TTS returned no audio', 502);
  return audio;
}
