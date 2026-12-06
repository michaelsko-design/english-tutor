/**
 * No Hebrew clip repeats another clip behind a short start. Clips are keyed by their text, so two
 * lines with the same text already share one clip; this catches the other kind of repeat: "לא בדיוק."
 * before 223 explanations that were also clips on their own (found by ear, 2026-12-06). A start that
 * opens several whole lines belongs in HEBREW_OPENERS (or the lines should use one that is there),
 * so the line plays the opener clip and then the clip the rest already has.
 */
import { describe, expect, it } from 'vitest';
import { HEBREW_VOICE, parseListenerGender } from '../../src/services/tts/ttsText';
import { collectCorpus } from './corpus';

/** A start of a few words ending in punctuation, then the rest of the line. */
const SHORT_START = /^(.{1,25}?[.!?:—])\s+(.+)$/;
/** Fewer repeats than this are one-off sentences that happen to be lines too ("שלום! ..."). */
const MIN_REPEATS = 3;
const CORPUS_TIMEOUT_MS = 120_000;

describe('Hebrew clips', () => {
  it(
    'no short start repeats before other whole lines without being split off',
    () => {
      const texts = collectCorpus(HEBREW_VOICE).map((phrase) => parseListenerGender(phrase.text).text);
      const lines = new Set(texts);
      const counts = new Map<string, number>();
      for (const text of texts) {
        const match = SHORT_START.exec(text);
        if (match && lines.has(match[2] as string)) counts.set(match[1] as string, (counts.get(match[1] as string) ?? 0) + 1);
      }
      const repeated = [...counts].filter(([, count]) => count >= MIN_REPEATS);
      expect(repeated).toEqual([]);
    },
    CORPUS_TIMEOUT_MS,
  );
});
