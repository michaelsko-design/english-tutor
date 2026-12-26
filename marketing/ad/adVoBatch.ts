/**
 * Ad narration through Gemini's batch API (half price), apart from the app's corpus and manifest:
 *   npx vite-node <this file> -- submit [v2] | status | collect
 * Run from the project root (GEMINI_API_KEY in .env.local). State and clips stay next to this file.
 */
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { buildGeminiRequest, GEMINI_API_BASE, responseToMp3, type GeminiResponse } from '../../scripts/tts/geminiTts';
import { toGeminiText } from '../../scripts/tts/geminiSpelling';

const HERE = dirname(fileURLToPath(import.meta.url));
const STATE_FILE = join(HERE, 'vo-batch.json');
const OUT_DIR = join(HERE, 'vo');
const TAKES = 3;
/** The full model, not lite (the app's clips moved to it on 2026-10-30): far fewer English accents. */
const AD_TTS_MODEL = 'gemini-3.8-flash-tts';
const DONE_STATES = new Set(['BATCH_STATE_SUCCEEDED', 'BATCH_STATE_FAILED', 'BATCH_STATE_CANCELLED', 'BATCH_STATE_EXPIRED']);

/** Spoken text (the on-screen captions may be spelled differently, e.g. א׳–י״ב). */
export const LINES = [
  'אנגלית? הכי כיף כשזה משחק!',
  'באינגליש וייב משחקים, אוספים יהלומים, ושומרים על הרצף.',
  'הכול מותאם לתוכנית הלימודים של משרד החינוך, מכיתה אָלֶף ועד יוּד בֵּית.',
  'עם הכנה למבחנים ולבגרות, ומעקב התקדמות להורים.',
  'אינגליש וייב. לומדים אנגלית בכיף!',
];

/**
 * Version 2 (`submit v2`), every line on the full model. The Hebrew spelling of the name was read as
 * "Veib", so it is written in English; the tagline is read on its own, so the name gives it no accent.
 * The curriculum line says only what docs/ministry-sources/coverage-findings.md backs: built on the
 * Ministry's topics and grammar order, not "matches the curriculum" (the word lists aren't covered).
 */
const V2_LINES = [
  { key: 'v2-1', text: LINES[0] },
  { key: 'v2-2', text: 'ב־English Vibe משחקים, אוספים יהלומים, ושומרים על הרצף.' },
  { key: 'v2-3', text: 'מכיתה אָלֶף ועד יוּד בֵּית, בנוי על נושאי הלימוד וסדר הדקדוק של משרד החינוך.' },
  { key: 'v2-4', text: LINES[3] },
  { key: 'v2-5-name', text: 'EnglishVibe. לומדים אנגלית בכיף!' },
  { key: 'v2-5-tag', text: 'לומדים אנגלית בכיף!' },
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

async function submit(apiKey: string, isV2: boolean): Promise<void> {
  if (existsSync(STATE_FILE)) throw new Error('A batch is already waiting: run collect first.');
  const jobs = isV2 ? V2_LINES : LINES.map((text, line) => ({ key: `vo-${line + 1}`, text }));
  const requests = jobs.flatMap(({ key, text }) =>
    Array.from({ length: TAKES }, (_, take) => ({ request: buildGeminiRequest(toGeminiText(text)), metadata: { key: `${key}-${take + 1}` } })),
  );
  const batch = await gemini<{ name: string }>(apiKey, `models/${AD_TTS_MODEL}:batchGenerateContent`, {
    method: 'POST',
    body: JSON.stringify({ batch: { display_name: 'englishvibe-ad-vo', input_config: { requests: { requests } } } }),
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
const run = command === 'submit' ? submit(apiKey, process.argv.includes('v2')) : command === 'status' ? collect(apiKey, true) : command === 'collect' ? collect(apiKey, false) : Promise.reject(new Error('Use submit | status | collect.'));
run.catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
