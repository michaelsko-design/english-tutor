/**
 * Renders the English read-aloud clips in the new sound (englishSound.ts: Azure Ava at 48 kHz, then
 * mastered with ffmpeg) into public/tts/v2/female/<key>.mp3. The Hebrew voice is rendered with Gemini
 * instead: `npm run tts:render:he` (renderGeminiBatch.ts).
 *
 *   npm run tts:render                          plan only: what is missing and how many characters
 *   npm run tts:render -- --max-chars 400000    render up to 400,000 Azure characters (the owner approves each batch)
 *   npm run tts:render -- --scope all ...       also the unreleased packs (default: only what learners see today)
 *   npm run tts:render -- --remaster            master the kept raw clips again (no Azure call)
 *   npm run tts:render -- --redo <word> --max-chars N   render again every clip with that word
 *
 * It skips clips already rendered, so a stopped run continues where it left off. Before the switch
 * (TTS_AUDIO_VERSION still 1) it leaves public/tts/manifest.json alone, since the app plays v1; after
 * it, it rewrites the manifest and `--redo` bumps the revisions in clipRevisions.ts. Needs
 * AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env.local, and ffmpeg on PATH.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv } from 'vite';
import { AzureTtsError, readAzureConfig, synthesize, type AzureConfig } from '../../api/_lib/azureTts';
import type { ClipVoice } from '../../src/services/tts/ttsText';
import { collectCorpus, collectReleasedEnglishCorpus, type CorpusPhrase } from './corpus';
import { writeManifest } from './clipManifest';
import { bumpClipRevisions } from './clipRevisions';
import { ENGLISH_SOUND, NEXT_CLIP_DIR, RAW_DIR, assertFfmpeg, isEnglishSoundLive, listMp3Keys, masterClip } from './englishSound';
import { parseMaxChars, planBatch } from './englishRenderPlan';

const CONCURRENCY = 2;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_ATTEMPTS = 6;
const FIRST_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 120_000;
/** This many clips failing in a row (Azure's quota or an outage) stops the run instead of trying every clip. */
const MAX_FAILURES_IN_A_ROW = 5;
const PROGRESS_EVERY = 200;

function readArg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const rawFile = (key: string) => join(RAW_DIR, `${key}.mp3`);
const clipFile = (key: string) => join(NEXT_CLIP_DIR, `${key}.mp3`);

/** A raw clip kept from an earlier run (a redo excepted) is mastered again without asking Azure. */
async function renderOne(phrase: CorpusPhrase, config: AzureConfig, isRedo: boolean): Promise<boolean> {
  if (isRedo || !existsSync(rawFile(phrase.key))) {
    if (!(await fetchRaw(phrase, config))) return false;
  }
  masterClip(rawFile(phrase.key), clipFile(phrase.key));
  return true;
}

async function fetchRaw(phrase: CorpusPhrase, config: AzureConfig): Promise<boolean> {
  let backoff = FIRST_BACKOFF_MS;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const voice = ENGLISH_SOUND.voice as ClipVoice;
      const audio = await synthesize(phrase.text, voice, phrase.speed, config, REQUEST_TIMEOUT_MS, fetch, ENGLISH_SOUND.azure);
      writeFileSync(rawFile(phrase.key), Buffer.from(audio));
      return true;
    } catch (error) {
      const status = error instanceof AzureTtsError ? error.status : 0;
      if (status === 401 || status === 403) throw error;
      if (attempt === MAX_ATTEMPTS) {
        console.error(`Failed ${phrase.key} (status ${status || 'network'}): "${phrase.text.slice(0, 60)}"`);
        return false;
      }
      await sleep(backoff);
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
    }
  }
  return false;
}

function remasterAll(): void {
  const raws = [...listMp3Keys(RAW_DIR)];
  raws.forEach((key, index) => {
    masterClip(rawFile(key), clipFile(key));
    if ((index + 1) % PROGRESS_EVERY === 0) console.log(`  ${index + 1}/${raws.length}`);
  });
  console.log(`Mastered ${raws.length} clips again from ${RAW_DIR}; no Azure characters used.`);
}

async function renderBatch(todo: CorpusPhrase[], config: AzureConfig, isRedo: boolean): Promise<{ done: string[]; failed: number; chars: number }> {
  const done: string[] = [];
  let failed = 0;
  let failedInARow = 0;
  let chars = 0;
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < todo.length && failedInARow < MAX_FAILURES_IN_A_ROW) {
      const phrase = todo[next];
      next += 1;
      if (await renderOne(phrase, config, isRedo)) {
        done.push(phrase.key);
        chars += phrase.text.length;
        failedInARow = 0;
      } else {
        failed += 1;
        failedInARow += 1;
      }
      if ((done.length + failed) % PROGRESS_EVERY === 0) console.log(`  ${done.length + failed}/${todo.length} (${chars} characters so far)`);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  if (failedInARow >= MAX_FAILURES_IN_A_ROW) console.error(`Stopped after ${MAX_FAILURES_IN_A_ROW} failures in a row (Azure quota or outage?). Run again later; it continues.`);
  return { done, failed, chars };
}

async function main(): Promise<void> {
  if (readArg('voice') && readArg('voice') !== ENGLISH_SOUND.voice) {
    throw new Error(`Only the ${ENGLISH_SOUND.voice} English voice is rendered (the boy voice was retired); Hebrew uses npm run tts:render:he.`);
  }
  assertFfmpeg();
  mkdirSync(RAW_DIR, { recursive: true });
  mkdirSync(NEXT_CLIP_DIR, { recursive: true });
  if (process.argv.includes('--remaster')) return remasterAll();

  const scope = readArg('scope') ?? 'live';
  if (scope !== 'live' && scope !== 'all') throw new Error('--scope is live (what learners see today) or all.');
  const corpus = scope === 'live' ? collectReleasedEnglishCorpus() : collectCorpus('female');
  const redoWord = readArg('redo');
  const redoPattern = redoWord ? new RegExp(`\\b${redoWord.replace(/[^a-z]/gi, '')}\\b`, 'i') : null;
  // --redo-exact "<text>" (repeatable): render again only phrases written exactly so, e.g. "[letter:a]".
  const redoExact = new Set(process.argv.flatMap((arg, i) => (process.argv[i - 1] === '--redo-exact' ? [arg] : [])));
  const isRedo = redoPattern !== null || redoExact.size > 0;
  const rendered = isRedo ? new Set<string>() : listMp3Keys(NEXT_CLIP_DIR);
  const candidates = isRedo
    ? corpus.filter((phrase) => redoExact.has(phrase.text) || (redoPattern?.test(phrase.text) ?? false))
    : corpus;
  const maxChars = parseMaxChars(readArg('max-chars'));
  const plan = planBatch(candidates, rendered, maxChars ?? Infinity);
  console.log(`English v${ENGLISH_SOUND.version} (${ENGLISH_SOUND.azure.voiceName}), scope ${scope}: ${corpus.length} phrases, ${rendered.size} clips rendered.`);
  console.log(`To render: ${plan.todo.length} clips, ${plan.todoChars} characters; left after this batch: ${plan.leftAfter} (${plan.leftAfterChars} characters).`);
  if (maxChars === null) {
    console.log('Plan only. To render, pass the approved budget: npm run tts:render -- --max-chars <characters>');
    return;
  }

  const config = readAzureConfig(loadEnv('development', process.cwd(), 'AZURE_'));
  if (!config) throw new Error('Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env.local.');
  const { done, failed, chars } = await renderBatch(plan.todo, config, isRedo);
  console.log(`Rendered ${done.length}, failed ${failed}, ${chars} characters used.`);

  if (!isEnglishSoundLive()) {
    console.log('The app still plays v1: manifest.json left as it is. Upload with npm run tts:upload -- --english-next.');
    return;
  }
  if (isRedo && done.length > 0) {
    bumpClipRevisions('female', done);
    console.log(`Bumped ${done.length} clip revisions; upload them with npm run tts:upload -- --revised --voice female.`);
  }
  const manifest = writeManifest((voice) => new Set(collectCorpus(voice).map((phrase) => phrase.key)));
  console.log(`Manifest: ${Object.entries(manifest.voices).map(([v, keys]) => `${v} ${keys?.length ?? 0}`).join(', ')}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
