/**
 * Pictures for the stories of a mission's story step (all Explorer and Master ones, and the Challenger
 * ones redrawn since; an id without a level is Challenger's): one picture per story in
 * scripts/art/storyPictureList.json, drawn nine to a sheet (3 x 3 wide panels on a 16:9 page at 2K,
 * so a panel is about 900 px wide), all sheets in ONE batch (half price). scripts/art/slice_story_sheet.py
 * cuts the sheets into public/art/stories/<id>.webp.
 *
 * The scene never quotes the story: given the passage, the model letters its sentences into the
 * picture (that happened to the October 2026 pictures of the Challenger stories).
 *
 * Usage:
 *   node scripts/art/renderStoryPictures.mjs prompts [sheet …]   print the prompts, no API call
 *   node scripts/art/renderStoryPictures.mjs submit [sheet …]    every missing sheet (or the named ones) as one batch
 *   node scripts/art/renderStoryPictures.mjs status
 *   node scripts/art/renderStoryPictures.mjs collect
 * Sheets land in art-src/story-sheets/ (or the folder after --out) as sheet-<n>.png. To redraw
 * pictures, move their entries in storyPictureList.json to a new sheet number (cells 0 to 8) and
 * submit that sheet by its number (a sheet whose pictures already exist is not "missing").
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { batchItems, fetchBatch, imageFrom, readApiKey, stateStore, submitBatch } from './geminiBatch.mjs';

const MODEL = 'gemini-3.1-flash-image';
const LIST_FILE = join(process.cwd(), 'scripts', 'art', 'storyPictureList.json');
const PICTURES_DIR = join(process.cwd(), 'public', 'art', 'stories');
const PER_SHEET = 9;
const OUT_FLAG = '--out';
const plainArgs = process.argv.slice(2);
const outIndex = plainArgs.indexOf(OUT_FLAG);
const SHEETS_DIR = outIndex >= 0 ? plainArgs[outIndex + 1] : join(process.cwd(), 'art-src', 'story-sheets');
const state = stateStore(join(process.cwd(), '.art-gemini-story-batches.json'));

const STYLE = [
  'Cute 2.5D game illustrations for a children’s English-learning app (ages 6–17). Soft rounded shapes, thick clean dark outlines, simple cel shading with one soft highlight, warm friendly lighting.',
  'Outline colour: dark plum (#3B2A5A). Colour palette: peach #FFD9C7, rose #F27BA4, lavender #B39DDB, violet #9B5CF6, butter yellow #FFD66B, mint #8FDDB8, cream #FFF6EC, plus the natural colours a scene names. People always have natural human skin tones, never pink, purple or grey.',
  'The images contain no writing at all: no letters, no words, no numbers, no captions, no logos, no watermark, no signature. Books, papers, screens, maps, calendars and shop fronts show only plain shapes, pictures or blank lines. No clock faces.',
].join('\n');

const LAYOUT = [
  'Layout: one page holding exactly nine separate story illustrations in a strict 3 × 3 grid (three rows, three columns) of equal wide 16:9 panels, listed below in reading order: left to right, top to bottom.',
  'Every illustration is a complete scene that fills its own rectangular panel right up to straight edges, with a simple coloured background (never a white one). Thick, perfectly straight pure white (#FFFFFF) gutters separate the panels, and a white margin runs around the page. Nothing crosses a gutter. No panel borders, no numbers, no captions.',
  'In each panel the main characters and objects are large, complete and in the middle, with some room above and below them. Draw the number of people, animals and things exactly as described. The panels are unrelated stories with different characters.',
].join('\n');

/** How old the children of a story look, by the grade it is written for. */
function agePhrase(grade) {
  if (grade <= 2) return 'children look about six to eight';
  if (grade <= 4) return 'children look about nine or ten';
  if (grade <= 6) return 'children look about eleven or twelve';
  if (grade <= 9) return 'young people look like young teenagers';
  return 'young people look like older teenagers';
}

function gradeOf(id) {
  return Number(/^g(\d+)-/.exec(id)[1]);
}

function loadSheets() {
  const sheets = new Map();
  for (const entry of JSON.parse(readFileSync(LIST_FILE, 'utf8'))) {
    sheets.set(entry.sheet, [...(sheets.get(entry.sheet) ?? []), entry]);
  }
  return sheets;
}

function buildPrompt(entries) {
  const byCell = new Map(entries.map((entry) => [entry.cell, entry]));
  const lines = Array.from({ length: PER_SHEET }, (_, cell) => {
    const place = `Row ${Math.floor(cell / 3) + 1}, column ${(cell % 3) + 1}`;
    const entry = byCell.get(cell);
    return entry ? `${place} (${agePhrase(gradeOf(entry.id))}): ${entry.scene}.` : `${place}: empty, plain white.`;
  });
  return [STYLE, '', LAYOUT, '', ...lines].join('\n');
}

function request(entries) {
  return {
    contents: [{ role: 'user', parts: [{ text: buildPrompt(entries) }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '16:9', imageSize: '2K' } },
  };
}

const sheetPath = (n) => join(SHEETS_DIR, `sheet-${n}.png`);

/** A sheet is drawn when it was collected, or when all its pictures are in the app (the sheets themselves aren't in git). */
function isDrawn(n, entries) {
  return existsSync(sheetPath(n)) || entries.every(({ id }) => existsSync(join(PICTURES_DIR, `${id}.webp`)));
}

function sheetsToDraw(named) {
  const sheets = loadSheets();
  const missing = [...sheets.keys()].filter((n) => !isDrawn(n, sheets.get(n)));
  const numbers = named.length ? named.map(Number) : missing;
  return numbers.sort((a, b) => a - b).map((n) => {
    if (!sheets.has(n)) throw new Error(`No sheet ${n} in ${LIST_FILE}`);
    return { n, entries: sheets.get(n) };
  });
}

function describe(todo) {
  const pictures = todo.reduce((sum, sheet) => sum + sheet.entries.length, 0);
  return `${pictures} picture(s) on ${todo.length} sheet(s), ${todo.length} request(s)`;
}

async function submit(apiKey, named) {
  if (state.read().length > 0) throw new Error('A batch is still in flight: run status / collect first.');
  const todo = sheetsToDraw(named);
  console.log(describe(todo));
  if (todo.length === 0) return;
  const requests = todo.map(({ n, entries }) => ({ request: request(entries), metadata: { key: String(n) } }));
  const batch = await submitBatch(apiKey, MODEL, `story-pictures-${Date.now()}`, requests);
  state.write([{ name: batch.name, sheets: todo.map((sheet) => sheet.n), submittedAt: new Date().toISOString() }]);
  console.log(`Submitted ${batch.name}`);
}

async function status(apiKey) {
  const batches = state.read();
  if (batches.length === 0) console.log('No batch in flight.');
  for (const batch of batches) {
    const { state: batchState } = await fetchBatch(apiKey, batch.name);
    console.log(`${batch.name} (${batch.sheets.length} sheets, submitted ${batch.submittedAt}): ${batchState}`);
  }
}

function saveItem(item) {
  const key = item.metadata?.key;
  const buf = imageFrom(item.response);
  if (!key || !buf) {
    console.error(`Sheet ${key ?? '?'} has no image:`, JSON.stringify(item.error ?? item.response ?? {}).slice(0, 300));
    return;
  }
  writeFileSync(sheetPath(key), buf);
  console.log(`Saved sheet-${key}.png (${(buf.length / 1024).toFixed(0)} KB)`);
}

async function collect(apiKey) {
  const remaining = [];
  mkdirSync(SHEETS_DIR, { recursive: true });
  for (const batch of state.read()) {
    const { data, state: batchState } = await fetchBatch(apiKey, batch.name);
    if (batchState !== 'BATCH_STATE_SUCCEEDED') {
      console.log(`${batch.name}: ${batchState}, kept.`);
      remaining.push(batch);
      continue;
    }
    for (const item of await batchItems(apiKey, data)) saveItem(item);
  }
  state.write(remaining);
}

async function main() {
  const [command = 'status', ...named] = plainArgs.filter((_, i) => outIndex < 0 || (i !== outIndex && i !== outIndex + 1));
  if (command === 'prompts') {
    const todo = sheetsToDraw(named);
    for (const { n, entries } of todo) console.log(`--- sheet ${n} ---\n${buildPrompt(entries)}\n`);
    return console.log(describe(todo));
  }
  const apiKey = readApiKey();
  if (command === 'submit') await submit(apiKey, named);
  else if (command === 'status') await status(apiKey);
  else if (command === 'collect') await collect(apiKey);
  else console.log('Usage: node scripts/art/renderStoryPictures.mjs [prompts|submit|status|collect] [sheet …] [--out DIR]');
}

main().catch((err) => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
