/**
 * Narration of the word-list ad ("Test on Thursday") through Gemini's batch API, a copy of
 * marketing/ad/adVoBatch.ts with its own state file and output folder:
 *   npx vite-node marketing/ad/wordlist/wordlistVoBatch.ts -- submit | status | collect
 * Run from the project root (GEMINI_API_KEY in .env.local). State and clips stay next to this file.
 */
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { buildGeminiRequest, GEMINI_API_BASE, responseToMp3, type GeminiResponse } from '../../../scripts/tts/geminiTts';

const HERE = dirname(fileURLToPath(import.meta.url));
const STATE_FILE = join(HERE, 'vo-batch.json');
const OUT_DIR = join(HERE, 'vo');
const TAKES = 3;
/** The full model, as in the first ad: far fewer English accents than lite. */
const AD_TTS_MODEL = 'gemini-3.8-flash-tts';
const DONE_STATES = new Set(['BATCH_STATE_SUCCEEDED', 'BATCH_STATE_FAILED', 'BATCH_STATE_CANCELLED', 'BATCH_STATE_EXPIRED']);

/**
 * Spoken text, to parents in the plural, every Hebrew word with full niqqud (the first takes, sent
 * without it, were read wrongly; owner, 2026-11-17). The text goes to the model as written here,
 * not through `toGeminiText`. Each phrase is its own line, so the mux places whole clips and cuts
 * nothing; the name is written in English and read alone, so it gives the tagline no accent.
 */
export const LINES = [
  { key: 'wn-1', text: 'הַכְתָּבָה בְּאַנְגְּלִית בְּיוֹם חֲמִישִׁי?' },
  { key: 'wn-2', text: 'מַקְלִידִים אֶת הָרְשִׁימָה מִבֵּית הַסֵּפֶר.' },
  { key: 'wn-3', text: 'וּמְתַרְגְּלִים בְּמִשְׂחָק.' },
  { key: 'wn-4', text: 'EnglishVibe.' },
  { key: 'wn-5', text: 'לוֹמְדִים אַנְגְּלִית בְּכֵיף!' },
  /** Lines 2 and 3 read as one sentence (owner, 2026-11-18: the two clips left too long a gap). */
  { key: 'wn-6', text: 'מַקְלִידִים אֶת הָרְשִׁימָה מִבֵּית הַסֵּפֶר, וּמְתַרְגְּלִים בְּמִשְׂחָק.' },
];

interface BatchItem {
  metadata?: { key?: string };
  key?: string;
  response?: GeminiResponse;
  error?: { message?: string };
}

interface BatchStatus {
  metadata?: { state?: string; batchStats?: Record<string, string> };
  response?: { inlinedResponses?: { inlinedResponses?: BatchItem[] }; responsesFile?: string };
  error?: { message?: string };
}

function readApiKey(): string {
  const apiKey = loadEnv('development', process.cwd(), 'GEMINI_').GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error('Set GEMINI_API_KEY in .env.local (run from the project root).');
  return apiKey;
}

async function gemini<T>(apiKey: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${GEMINI_API_BASE}/${path}`, {
    ...init,
    headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
  });
  const body = (await response.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!response.ok) throw new Error(`Gemini ${response.status}: ${body.error?.message ?? path}`);
  return body;
}

/** `submit wn-6` renders only the lines named; plain `submit` renders them all. */
async function submit(apiKey: string, onlyKeys: readonly string[]): Promise<void> {
  if (existsSync(STATE_FILE)) throw new Error('A batch is already waiting: run collect first.');
  const lines = onlyKeys.length > 0 ? LINES.filter(({ key }) => onlyKeys.includes(key)) : LINES;
  if (lines.length === 0) throw new Error(`No line has the key ${onlyKeys.join(', ')}.`);
  const requests = lines.flatMap(({ key, text }) =>
    Array.from({ length: TAKES }, (_, take) => ({ request: buildGeminiRequest(text), metadata: { key: `${key}-${take + 1}` } })),
  );
  const batch = await gemini<{ name: string }>(apiKey, `models/${AD_TTS_MODEL}:batchGenerateContent`, {
    method: 'POST',
    body: JSON.stringify({ batch: { display_name: 'englishvibe-ad-wordlist-vo', input_config: { requests: { requests } } } }),
  });
  writeFileSync(STATE_FILE, JSON.stringify({ name: batch.name }));
  console.log(`Takes: ${requests.map((request) => request.metadata.key).join(', ')}`);
  console.log(`Submitted ${batch.name} (${requests.length} requests, ${AD_TTS_MODEL}).`);
}

async function batchItems(apiKey: string, status: BatchStatus): Promise<BatchItem[]> {
  const inline = status.response?.inlinedResponses?.inlinedResponses;
  if (inline) return inline;
  const file = status.response?.responsesFile;
  if (!file) return [];
  const response = await fetch(`${GEMINI_API_BASE.replace('/v1beta', '/download/v1beta')}/${file}:download?alt=media`, {
    headers: { 'x-goog-api-key': apiKey },
  });
  if (!response.ok) throw new Error(`Gemini ${response.status} downloading ${file}`);
  return (await response.text())
    .split('\n')
    .filter((row) => row.trim())
    .map((row) => JSON.parse(row) as BatchItem);
}

async function collect(apiKey: string, isStatusOnly: boolean): Promise<void> {
  if (!existsSync(STATE_FILE)) throw new Error('No batch submitted.');
  const { name } = JSON.parse(readFileSync(STATE_FILE, 'utf8')) as { name: string };
  const status = await gemini<BatchStatus>(apiKey, name);
  const state = status.metadata?.state ?? 'unknown';
  console.log(`${name}: ${state} ${JSON.stringify(status.metadata?.batchStats ?? {})}`);
  if (isStatusOnly || !DONE_STATES.has(state)) return;
  if (state !== 'BATCH_STATE_SUCCEEDED') throw new Error(`Batch ended ${state}: ${status.error?.message ?? ''}`);
  mkdirSync(OUT_DIR, { recursive: true });
  for (const item of await batchItems(apiKey, status)) {
    const key = item.metadata?.key ?? item.key;
    const mp3 = item.response ? responseToMp3(item.response) : null;
    if (!key || !mp3) {
      console.error(`No audio for ${key ?? '?'}: ${item.error?.message ?? 'empty answer'}`);
      continue;
    }
    writeFileSync(join(OUT_DIR, `${key}.mp3`), mp3);
    console.log(`Wrote ${key}.mp3`);
  }
  unlinkSync(STATE_FILE);
}

const [command, ...onlyKeys] = process.argv.slice(2).filter((arg) => arg !== '--');
const apiKey = readApiKey();
const run = command === 'submit' ? submit(apiKey, onlyKeys) : command === 'status' ? collect(apiKey, true) : command === 'collect' ? collect(apiKey, false) : Promise.reject(new Error('Use submit | status | collect.'));
run.catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
