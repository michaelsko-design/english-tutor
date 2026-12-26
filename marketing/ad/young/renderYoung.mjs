/**
 * Renders marketing/ad/young/young.html frame by frame (window.seek) straight from the file (its art
 * and sounds are in ./assets, so no dev server), then muxes the app's own read-aloud clips, the two
 * narration lines and the app's sound effects into the MP4s. Needs ffmpeg on PATH (or FFMPEG=<path>).
 *   node marketing/ad/young/renderYoung.mjs                     both sizes: frames + MP4
 *   node marketing/ad/young/renderYoung.mjs --format feed       one size (story = 9:16, feed = 4:5)
 *   node marketing/ad/young/renderYoung.mjs --mux-only          MP4s from the frames already rendered
 *   node marketing/ad/young/renderYoung.mjs --stills 1,4,7      PNG stills at those seconds, in stills/
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const AD_DIR = dirname(fileURLToPath(import.meta.url));
const FPS = 30;
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const SFX_VOLUME = 0.35;
const FORMATS = {
  story: { width: 1080, height: 1920, query: '', output: 'englishvibe-ad-young-15s-9x16.mp4' },
  feed: { width: 1080, height: 1350, query: '?format=feed', output: 'englishvibe-ad-young-15s-4x5.mp4' },
};

/**
 * The voice track: file, the speech inside it (seconds), and the cue of youngTimeline.js it plays on.
 * clips/ are the app's own recordings (fetchClips.ts); vo/ are the narration takes (youngVoBatch.ts).
 */
const VOICE = [
  { file: 'clips/instruction-he.mp3', speechStart: 0.38, speechEnd: 2.9, cue: 'instructionAt' },
  { file: 'clips/letter-en.mp3', speechStart: 0.36, speechEnd: 0.85, cue: 'letterAt' },
  { file: 'clips/feedback-opener-he.mp3', speechStart: 0.38, speechEnd: 1.15, cue: 'praiseAt' },
  { file: 'vo/young-1-1.mp3', speechStart: 0.47, speechEnd: 3.78, cue: 'roomLineAt' },
  { file: 'vo/young-2-2.mp3', speechStart: 0.44, speechEnd: 3.38, cue: 'endLineAt' },
];
/** The app's own sounds (public/sfx, copied to assets/). */
const SFX = [
  { name: 'correct', cue: 'tapAt' },
  { name: 'star', cue: 'starAt' },
  { name: 'star', cue: 'stickerAt' },
  { name: 'celebrate', cue: 'endConfettiAt' },
];

async function openAd(format) {
  const { width, height, query } = FORMATS[format];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error('pageerror:', error.message));
  page.on('requestfailed', (request) => console.error('request failed:', request.url()));
  await page.goto(`${pathToFileURL(join(AD_DIR, 'young.html')).href}${query}`, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode()));
  });
  // The mascot's other poses are swapped in mid-ad: load them before the first frame
  await page.evaluate(() => Promise.all(['think', 'cheer', 'idle', 'wave'].map((pose) => {
    const img = new Image();
    img.src = `assets/companion-${pose}.webp`;
    return img.decode();
  })));
  return { browser, page };
}

async function renderAt(format, times, dir, nameOf) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { browser, page } = await openAd(format);
  const cues = await page.evaluate(() => window.AD_CUES);
  for (const [index, t] of times.entries()) {
    await page.evaluate(async (seconds) => {
      window.seek(seconds);
      await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));
    }, t);
    await page.screenshot({ path: join(dir, nameOf(t, index)) });
    if (index % 90 === 0) console.log(`${format}: frame ${index}/${times.length}`);
  }
  await browser.close();
  return cues;
}

async function readCues() {
  const { browser, page } = await openAd('story');
  const cues = await page.evaluate(() => window.AD_CUES);
  await browser.close();
  return cues;
}

function mux(format, cues) {
  const duration = cues.durationS;
  const inputs = [
    ...VOICE.flatMap(({ file }) => ['-i', join(AD_DIR, file)]),
    ...SFX.flatMap(({ name }) => ['-i', join(AD_DIR, 'assets', `${name}.ogg`)]),
  ];
  const delay = (cue) => {
    if (typeof cues[cue] !== 'number') throw new Error(`Unknown cue "${cue}"`);
    const ms = Math.round(cues[cue] * 1000);
    return `adelay=${ms}|${ms}`;
  };
  const voice = VOICE.map(({ speechStart, speechEnd, cue }, i) =>
    // The fades come after asetpts, which restarts the piece's timestamps at 0
    `[${i + 1}:a]atrim=start=${speechStart}:end=${speechEnd},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st=${(speechEnd - speechStart - 0.05).toFixed(3)}:d=0.05,aresample=48000,aformat=channel_layouts=stereo,${delay(cue)}[v${i}]`);
  const effects = SFX.map(({ cue }, i) =>
    `[${VOICE.length + 1 + i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${SFX_VOLUME},${delay(cue)}[f${i}]`);
  const labels = [...VOICE.map((_, i) => `[v${i}]`), ...SFX.map((_, i) => `[f${i}]`)].join('');
  const mix = `${labels}amix=inputs=${VOICE.length + SFX.length}:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,apad,atrim=end=${duration}[aout]`;
  const output = join(AD_DIR, FORMATS[format].output);
  execFileSync(FFMPEG, [
    '-y', '-v', 'warning', '-framerate', String(FPS), '-i', join(AD_DIR, `frames-${format}`, '%04d.png'), ...inputs,
    '-filter_complex', [...voice, ...effects, mix].join(';'),
    '-map', '0:v', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(duration), '-movflags', '+faststart',
    output,
  ], { stdio: 'inherit' });
  console.log(`Wrote ${output}`);
}

const argOf = (flag) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : undefined);
const formatArg = argOf('--format');
if (formatArg && !FORMATS[formatArg]) throw new Error(`Unknown format "${formatArg}": use story or feed.`);
const formats = formatArg ? [formatArg] : Object.keys(FORMATS);
const stillsArg = argOf('--stills');

for (const format of formats) {
  if (stillsArg) {
    await renderAt(format, stillsArg.split(',').map(Number), join(AD_DIR, 'stills', format), (t) => `t${t.toFixed(2)}.png`);
    continue;
  }
  const cues = process.argv.includes('--mux-only')
    ? await readCues()
    : await renderAt(format, Array.from({ length: FPS * 15 }, (_, frame) => frame / FPS), join(AD_DIR, `frames-${format}`), (_, index) => `${String(index).padStart(4, '0')}.png`);
  mux(format, cues);
}
