/** Which English clips one render batch sends to Azure (scripts/tts/renderClips.ts). Pure, so it is tested. */
import type { CorpusPhrase } from './corpusBuilder';

export interface BatchPlan {
  todo: CorpusPhrase[];
  todoChars: number;
  /** Clips still missing after this batch. */
  leftAfter: number;
  leftAfterChars: number;
}

const charsOf = (phrases: readonly CorpusPhrase[]): number => phrases.reduce((sum, phrase) => sum + phrase.text.length, 0);

/**
 * The missing clips, in corpus order, up to `maxChars` Azure characters. A phrase that would cross
 * the budget ends the batch, so a batch never spends more than it was approved for.
 */
export function planBatch(corpus: readonly CorpusPhrase[], rendered: ReadonlySet<string>, maxChars: number): BatchPlan {
  const missing = corpus.filter((phrase) => !rendered.has(phrase.key));
  const todo: CorpusPhrase[] = [];
  let todoChars = 0;
  for (const phrase of missing) {
    if (todoChars + phrase.text.length > maxChars) break;
    todo.push(phrase);
    todoChars += phrase.text.length;
  }
  const left = missing.slice(todo.length);
  return { todo, todoChars, leftAfter: left.length, leftAfterChars: charsOf(left) };
}

/** `--max-chars 480000` (underscores allowed): the batch's approved Azure character budget. */
export function parseMaxChars(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = Number(value.replace(/_/g, ''));
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`--max-chars needs a positive whole number, not "${value}".`);
  return parsed;
}
