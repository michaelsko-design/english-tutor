import { describe, expect, it } from 'vitest';
import { collectCorpus, collectReleasedEnglishCorpus } from './corpus';

const TIMEOUT_MS = 120_000;

describe('collectReleasedEnglishCorpus', () => {
  it('is the part of the full English corpus that learners see today', () => {
    const all = new Set(collectCorpus('female').map((phrase) => phrase.key));
    const released = collectReleasedEnglishCorpus();

    expect(released.length).toBeGreaterThan(0);
    expect(released.length).toBeLessThan(all.size);
    expect(released.filter((phrase) => !all.has(phrase.key))).toEqual([]);
  }, TIMEOUT_MS);
});
