/**
 * Narration of the social videos through Gemini's batch API (paid: owner's OK first), a copy of
 * marketing/ad/wordlist/wordlistVoBatch.ts with its own lines, state file and output folder:
 *   npx vite-node marketing/social/voice/socialVoBatch.ts -- plan <key ...> | submit <key ...> | status | collect
 * `plan` prints the requests and calls nothing. Lines are always named, so nothing is paid for twice.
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
/** The full model, as in the first ad: far fewer English accents than lite. */
const AD_TTS_MODEL = 'gemini-3.8-flash-tts';
const DONE_STATES = new Set(['BATCH_STATE_SUCCEEDED', 'BATCH_STATE_FAILED', 'BATCH_STATE_CANCELLED', 'BATCH_STATE_EXPIRED']);

/**
 * Spoken to parents in the plural, every Hebrew word with full niqqud.
 * A clip's whole narration is ONE request (`*-full`): recorded line by line, the voice, pace and intonation
 * differed between lines (owner, 2026-12-25). It is cut only at its pauses, to meet the scenes. The single v1-* lines are the rejected version.
 * One take per line (owner, 2026-12-25). To render a line again raise its `take`: the file is <key>-<take>.mp3.
 */
/** The owner wants the clips fast and exciting (2026-12-25). Sent as `speechMetadata.style`, beside the text, so it is not read aloud. */
const EXCITED = 'excited, upbeat and fast-paced, one energetic voice-over for a short social media ad, with the same energy from the first word to the last';

/** V2's first take ended flat (owner): this one asks for a finish that rises */
const EXCITED_TO_THE_END = 'excited, upbeat and fast-paced, one energetic voice-over for a short social media ad; the excitement keeps growing, and the prize, the brand name and the last line are the most thrilled and joyful of all, a big triumphant finish that never winds down';

/** The same rising finish for a clip without a prize */
const EXCITED_RISING = 'excited, upbeat and fast-paced, one energetic voice-over for a short social media ad; the excitement keeps growing, and the brand name and the last line are the most thrilled and joyful of all, a big triumphant finish that never winds down';

interface Line {
  key: string;
  take: number;
  text: string;
  /** How to say it; the V1 lines were recorded without one */
  style?: string;
}

export const LINES: readonly Line[] = [
  { key: 'v1-hook-1', take: 2, text: 'הַכְתָּבָה בְּאַנְגְּלִית מָחָר?' },
  { key: 'v1-hook-2', take: 1, text: 'כָּכָה מְתַרְגְּלִים בְּלִי לָרִיב.' },
  { key: 'v1-match', take: 1, text: 'בּוֹחֲרִים אֶת הַפֵּירוּשׁ הַנָּכוֹן.' },
  { key: 'v1-spell', take: 1, text: 'מְאַיְּתִים אוֹת אַחֲרֵי אוֹת.' },
  { key: 'v1-voice', take: 1, text: 'וְאוֹמְרִים אֶת הַמִּלָּה בְּקוֹל.' },
  { key: 'v1-result', take: 2, text: 'חָמֵשׁ דַּקּוֹת בְּיוֹם.' },
  { key: 'v1-full', take: 1, style: EXCITED, text: [
    'הַכְתָּבָה בְּאַנְגְּלִית מָחָר?',
    'כָּכָה מְתַרְגְּלִים בְּלִי לָרִיב!',
    'מַקְלִידִים אֶת הָרְשִׁימָה מִבֵּית הַסֵּפֶר, וּמְתַרְגְּלִים בְּמִשְׂחָק!',
    'בּוֹחֲרִים אֶת הַפֵּירוּשׁ הַנָּכוֹן.',
    'מְאַיְּתִים אוֹת אַחֲרֵי אוֹת.',
    'וְאוֹמְרִים אֶת הַמִּלָּה בְּקוֹל!',
    'חָמֵשׁ דַּקּוֹת בְּיוֹם!',
    'EnglishVibe.',
    'לוֹמְדִים אַנְגְּלִית בְּכֵיף!',
  ].join('\n') },
  { key: 'v3-full', take: 1, style: EXCITED, text: [
    'מָה הֵם תִּרְגְּלוּ הַשָּׁבוּעַ?',
    'רוֹאִים, בְּלִי לַעֲמוֹד מֵעַל הָרֹאשׁ!',
    'פּוֹתְחִים אֶת הַדּוֹ״ח לַהוֹרִים, וְרוֹאִים אֵיךְ הָיָה הַשָּׁבוּעַ!',
    'כַּמָּה הֵם הִתְקַדְּמוּ,',
    'וְאֵילוּ מִלִּים חֲדָשׁוֹת הֵם כְּבָר יוֹדְעִים!',
    'וְאֶפְשָׁר לְשַׁתֵּף גַּם בְּוָואטְסְאַפּ!',
    'EnglishVibe.',
    'לוֹמְדִים אַנְגְּלִית בְּכֵיף!',
  ].join('\n') },
  { key: 'v2-full', take: 2, style: EXCITED_TO_THE_END, text: [
    'חָמֵשׁ דַּקּוֹת בְּיוֹם. זֶה הַכֹּל!',
    'כָּל יוֹם מְחַכָּה מְשִׂימָה קְצָרָה, שֶׁמַּרְגִּישָׁה כְּמוֹ מִשְׂחָק!',
    'מְזַהִים מִלָּה לְפִי תְּמוּנָה,',
    'בּוֹנִים מִשְׁפָּט שָׁלֵם בְּאַנְגְּלִית,',
    'אוֹסְפִים יַהֲלוֹמִים,',
    'וּמְקַבְּלִים פְּרָס!',
    'EnglishVibe!',
    'לוֹמְדִים אַנְגְּלִית בְּכֵיף!',
  ].join('\n') },
  { key: 'v4-full', take: 1, style: EXCITED_RISING, text: [
    'בַּחֲטִיבָה, הָאַנְגְּלִית קוֹפֶצֶת רָמָה!',
    'אָז מַתְחִילִים מֵהָרָמָה הָאֲמִיתִּית, עִם הֶסְבֵּרִים בְּעִבְרִית!',
    'מִבְחַן רָמָה קָצָר מַרְאֶה מֵאֵיפֹה לְהַתְחִיל,',
    'שִׁיעוּר קְצַרְצַר מַסְבִּיר אֶת הַכְּלָל,',
    'עוֹנִים נָכוֹן,',
    'וּמִתְקַדְּמִים, מְשִׂימָה אַחֲרֵי מְשִׂימָה!',
    'EnglishVibe!',
    'לוֹמְדִים אַנְגְּלִית בְּכֵיף!',
  ].join('\n') },
  { key: 'v8-full', take: 2, style: EXCITED_RISING, text: [
    'לָמָּה הֵם חוֹזְרִים לְתַרְגֵּל לְבַד?',
    'כִּי בַּמְּשִׂימוֹת אוֹסְפִים יַהֲלוֹמִים!',
    'קוֹנִים פָּרִיט חָדָשׁ לַחֶדֶר,',
    'אוֹמְרִים אֶת הַשֵּׁם שֶׁלּוֹ בְּאַנְגְּלִית,',
    'וְהוּא נִכְנָס לַחֶדֶר!',
    'וְיֵשׁ גַּם דְּמוּיוֹת חֲדָשׁוֹת!',
    'EnglishVibe!',
    'לוֹמְדִים אַנְגְּלִית בְּכֵיף!',
  ].join('\n') },
  { key: 'v5-full', take: 1, style: EXCITED_RISING, text: [
    'הַמִּבְחָן מִתְקָרֵב?',
    'תּוֹכְנִית הֲכָנָה יוֹמִית, עַד הַיּוֹם הַגָּדוֹל!',
    'בּוֹחֲרִים אֶת תַּאֲרִיךְ הַמִּבְחָן,',
    'וּמְקַבְּלִים תִּרְגּוּל קָצָר לְכָל יוֹם!',
    'בַּסּוֹף עוֹבְרִים מִבְחָן לְדוּגְמָה,',
    'וּמְקַבְּלִים תְּעוּדַת מוּכָנִים לַמִּבְחָן!',
    'EnglishVibe!',
    'לוֹמְדִים אַנְגְּלִית בְּכֵיף!',
  ].join('\n') },
];

function requestOf({ text, style }: Line) {
  const request = buildGeminiRequest(text);
  return style ? { ...request, contents: [{ parts: [{ text, speechMetadata: { style } }] }] } : request;
}

/** The lines named on the command line. */
function linesOf(keys: readonly string[]): Line[] {
  const unknown = keys.filter((key) => !LINES.some((line) => line.key === key));
  if (keys.length === 0 || unknown.length > 0) throw new Error(`Name the lines to render${unknown.length > 0 ? ` (unknown: ${unknown.join(', ')})` : ''}: ${LINES.map(({ key }) => key).join(', ')}`);
  return LINES.filter(({ key }) => keys.includes(key));
}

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

/** One batch request per named line; the clip is named <key>-<take>. */
const requestsOf = (keys: readonly string[]) => linesOf(keys).map((line) => ({ request: requestOf(line), metadata: { key: `${line.key}-${line.take}` } }));

async function submit(apiKey: string, keys: readonly string[]): Promise<void> {
  if (existsSync(STATE_FILE)) throw new Error('A batch is already waiting: run collect first.');
  const requests = requestsOf(keys);
  const batch = await gemini<{ name: string }>(apiKey, `models/${AD_TTS_MODEL}:batchGenerateContent`, {
    method: 'POST',
    body: JSON.stringify({ batch: { display_name: 'englishvibe-social-vo', input_config: { requests: { requests } } } }),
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

async function main(): Promise<void> {
  const [command, ...keys] = process.argv.slice(2).filter((arg) => arg !== '--');
  if (command === 'plan') return console.log(JSON.stringify(requestsOf(keys), null, 1));
  if (command === 'submit') return submit(readApiKey(), keys);
  if (command === 'status' || command === 'collect') return collect(readApiKey(), command === 'status');
  throw new Error('Use plan | submit | status | collect.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
