import { describe, expect, it } from 'vitest';
import { parseMaxChars, planBatch } from './englishRenderPlan';
import { buildMasterArgs, ENGLISH_SOUND, isEnglishSoundLive } from './englishSound';
import type { CorpusPhrase } from './corpusBuilder';

const phrase = (key: string, text: string): CorpusPhrase => ({ key, text, speed: 'normal' });
const corpus = [phrase('a', 'cat'), phrase('b', 'a dog'), phrase('c', 'the bird'), phrase('d', 'fish')];

describe('planBatch', () => {
  it('skips rendered clips and stops before the budget is crossed', () => {
    const plan = planBatch(corpus, new Set(['a']), 13);

    expect(plan.todo.map((p) => p.key)).toEqual(['b', 'c']);
    expect(plan.todoChars).toBe(13);
    expect(plan.leftAfter).toBe(1);
    expect(plan.leftAfterChars).toBe(4);
  });

  it('never spends more than the budget, even when a later phrase would fit', () => {
    // 'the bird' would cross 12; 'fish' would still fit, but the batch ends in corpus order
    const plan = planBatch(corpus, new Set(), 12);

    expect(plan.todo.map((p) => p.key)).toEqual(['a', 'b']);
    expect(plan.todoChars).toBe(8);
  });

  it('plans everything missing when there is no budget', () => {
    expect(planBatch(corpus, new Set(['d']), Infinity).todo).toHaveLength(3);
  });
});

describe('parseMaxChars', () => {
  it('reads a budget, with or without underscores', () => {
    expect(parseMaxChars('400_000')).toBe(400_000);
    expect(parseMaxChars(undefined)).toBeNull();
  });

  it('refuses a budget that is not a positive whole number', () => {
    expect(() => parseMaxChars('0')).toThrow();
    expect(() => parseMaxChars('lots')).toThrow();
  });
});

describe('English sound', () => {
  it('masters to 44.1 kHz mono with the chosen filter', () => {
    const args = buildMasterArgs('in.mp3', 'out.mp3');

    expect(args).toEqual(expect.arrayContaining(['-af', ENGLISH_SOUND.masterFilter, '-ar', '44100', '-ac', '1']));
    expect(args[args.length - 1]).toBe('out.mp3');
  });

  it('is live only once the app plays its audio version', () => {
    expect(isEnglishSoundLive(1)).toBe(false);
    expect(isEnglishSoundLive(ENGLISH_SOUND.version)).toBe(true);
  });
});
