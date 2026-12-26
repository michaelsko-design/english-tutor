/**
 * Narration of the "Before they can read" ad (grades 1-2) through Gemini's batch API, three takes
 * per line; a copy of marketing/ad/adVoBatch.ts with its own lines, state file and output folder:
 *   npx vite-node marketing/ad/young/youngVoBatch.ts -- submit | status | collect
 * Run from the project root (GEMINI_API_KEY in .env.local). State and clips stay next to this file.
 */
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { buildGeminiRequest, GEMINI_API_BASE, responseToMp3, type GeminiResponse } from '../../../scripts/tts/geminiTts';
import { toGeminiText } from '../../../scripts/tts/geminiSpelling';

const HERE = dirname(fileURLToPath(import.meta.url));
const STATE_FILE = join(HERE, 'young-vo-batch.json');
const OUT_DIR = join(HERE, 'vo');
const TAKES = 3;
/** The full model, not lite (the app's clips moved to it on 2026-10-30): far fewer English accents. */
const AD_TTS_MODEL = 'gemini-3.8-flash-tts';
const DONE_STATES = new Set(['BATCH_STATE_SUCCEEDED', 'BATCH_STATE_FAILED', 'BATCH_STATE_CANCELLED', 'BATCH_STATE_EXPIRED']);

/**
 * The two lines said to parents (beats 3 and 4 of marketing/ad/young/young.html). The mission's own
 * instruction and letter are the app's clips (fetchClips.ts), not rendered here. The name is written
 * in English: its Hebrew spelling is read wrongly (see marketing/ad/adVoBatch.ts).
 */
export const LINES = [
  { key: 'young-1', text: 'ההוראות מוקראות בקול. הילדים משחקים לבד.' },
  { key: 'young-2', text: 'EnglishVibe. אנגלית כבר מכיתה אָלֶף.' },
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

async function submit(apiKey: string): Promise<void> {
  if (existsSync(STATE_FILE)) throw new Error('A batch is already waiting: run collect first.');
  const requests = LINES.flatMap(({ key, text }) =>
    Array.from({ length: TAKES }, (_, take) => ({ request: buildGeminiRequest(toGeminiText(text)), metadata: { key: `${key}-${take + 1}` } })),
  );
  const batch = await gemini<{ name: string }>(apiKey, `models/${AD_TTS_MODEL}:batchGenerateContent`, {
    method: 'POST',
    body: JSON.stringify({ batch: { display_name: 'englishvibe-ad-young-vo', input_config: { requests: { requests } } } }),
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

const command = process.argv.slice(2).find((arg) => arg !== '--');
const apiKey = readApiKey();
const run = command === 'submit' ? submit(apiKey) : command === 'status' ? collect(apiKey, true) : command === 'collect' ? collect(apiKey, false) : Promise.reject(new Error('Use submit | status | collect.'));
run.catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
