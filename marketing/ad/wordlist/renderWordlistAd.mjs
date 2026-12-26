/**
 * Renders marketing/ad/wordlist/wordlistAd.html frame by frame (window.seek) through a dev server
 * (the art and sounds come from /art and /sfx), then muxes the narration and the app's sound effects
 * into englishvibe-ad-wordlist-15s-<format>.mp4. Needs a Vite server (`npx vite --port 5183`, or
 * AD_SERVER=<origin>) and ffmpeg on PATH (or FFMPEG=<path>). From the project root:
 *   node marketing/ad/wordlist/renderWordlistAd.mjs                    both formats: frames + MP4
 *   node marketing/ad/wordlist/renderWordlistAd.mjs --format 4x5       one format (9x16 | 4x5)
 *   node marketing/ad/wordlist/renderWordlistAd.mjs --mux-only         MP4 from the frames already rendered
 *   node marketing/ad/wordlist/renderWordlistAd.mjs --stills 1,4.2,7   PNG stills at those seconds, in stills/
 *   node marketing/ad/wordlist/renderWordlistAd.mjs --silent           captions and sound effects only
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const DEV_SERVER = process.env.AD_SERVER ?? 'http://localhost:5183';
const AD_DIR = resolve('marketing', 'ad', 'wordlist');
const STILLS_DIR = join(AD_DIR, 'stills');
const FPS = 30;
const DURATION_S = 15;
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const SFX_VOLUME = 0.4;
const TYPING_VOLUME = 0.22;
const FORMATS = {
  '9x16': { width: 1080, height: 1920, query: '' },
  '4x5': { width: 1080, height: 1350, query: '?fmt=45' },
};

/**
 * Chosen take per phrase (wordlistVoBatch.ts, niqqud text, 2026-11-17): file, where the speech starts
 * inside the clip (seconds, measured with silencedetect), and when it plays. Every phrase is its own
 * clip, so nothing is cut mid-sentence. All 15 takes play in order in vo/takes-compare-niqqud.mp3.
 */
const NARRATION = [
  { file: 'wn-1-2.mp3', speechStart: 0.37, at: 0.2 },
  // Lines 2 and 3 as one sentence, over the typing and into the games (owner, 2026-11-18)
  { file: 'wn-6-2.mp3', speechStart: 0.42, at: 2.35 },
  { file: 'wn-4-1.mp3', speechStart: 0.45, at: 12.3 },
  // The tagline take of the first ad (marketing/ad/vo/v2-5-tag-1.mp3), copied (owner, 2026-11-18)
  { file: 'ad1-tag-1.mp3', speechStart: 0.41, at: 13.2 },
];

/** The app's own sounds (public/sfx), on the beats of wordlistTimeline.js (window.adTimes). */
function soundEffects({ taps, checkAt, typeFrom, typeTo }) {
  const meta = JSON.parse(readFileSync(join(AD_DIR, 'shots', 'meta.json'), 'utf8'));
  // A soft key sound as each word of the list starts
  const lineLengths = meta.words.map(({ en, he }) => `${en} - ${he}`.length + 1);
  const total = lineLengths.reduce((sum, length) => sum + length, 0) - 1;
  let typed = 0;
  const typing = lineLengths.map((length) => {
    const at = typeFrom + ((typeTo - typeFrom) * typed) / total;
    typed += length;
    return { name: 'tap', at, volume: TYPING_VOLUME };
  });
  const [saveTap, matchTap, ...rest] = taps;
  const resultTap = rest[rest.length - 1];
  const letterTaps = rest.slice(0, -2);
  return [
    ...typing,
    { name: 'tap', at: saveTap },
    { name: 'correct', at: matchTap },
    ...letterTaps.map((at) => ({ name: 'tap', at })),
    { name: 'correct', at: checkAt },
    { name: 'celebrate', at: 10.15 },
    { name: 'tap', at: resultTap },
    { name: 'coins', at: 10.95 },
    { name: 'star', at: 11.25 },
    { name: 'celebrate', at: 12.2 },
  ];
}

const isNeutral = process.argv.includes('--neutral');
const AD_HTML = isNeutral ? 'wordlistAd-neutral.html' : 'wordlistAd.html';
const SUFFIX = isNeutral ? '-neutral' : '';

async function openAd(format) {
  const { width, height, query } = FORMATS[format];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error('pageerror:', error.message));
  await page.goto(`${DEV_SERVER}/marketing/ad/wordlist/${AD_HTML}${query}`, { waitUntil: 'networkidle', timeout: 180_000 });
  await page.evaluate(async () => {
    await window.adReady;
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode()));
  });
  // Both mascot poses are decoded before a frame swaps them
  await page.evaluate(async () => {
    for (const pose of ['think', 'cheer']) {
      const img = new Image();
      img.src = `/art/neon-pop/companion-${pose}.webp`;
      await img.decode();
    }
  });
  return { browser, page };
}

async function renderAt(format, times, dir, nameOf) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { browser, page } = await openAd(format);
  for (const [index, t] of times.entries()) {
    await page.evaluate(async (seconds) => {
      window.seek(seconds);
      // The mascot's pose is an image swap: wait until the new pose is decoded
      await Promise.all([...document.images].filter((img) => img.src).map((img) => img.decode().catch(() => undefined)));
      // Two painted frames before the screenshot, so a heavy frame is never caught half drawn
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, t);
    await page.screenshot({ path: join(dir, nameOf(t, index)) });
    if (index % 60 === 0) console.log(`${format}: frame ${index}/${times.length}`);
  }
  const adTimes = await page.evaluate(() => window.adTimes);
  await browser.close();
  return adTimes;
}

async function readAdTimes(format) {
  const { browser, page } = await openAd(format);
  const adTimes = await page.evaluate(() => window.adTimes);
  await browser.close();
  return adTimes;
}

function mux(format, framesDir, adTimes, isSilent) {
  const narration = isSilent ? [] : NARRATION;
  const effects = soundEffects(adTimes);
  const output = join(AD_DIR, `englishvibe-ad-wordlist-15s${SUFFIX}-${format}${isSilent ? '-no-voice' : ''}.mp4`);
  const inputs = [
    ...narration.flatMap(({ file }) => ['-i', join(AD_DIR, 'vo', file)]),
    ...effects.flatMap(({ name }) => ['-i', `${DEV_SERVER}/sfx/${name}.ogg`]),
  ];
  const voice = narration.map(({ speechStart, speechEnd, at }, i) => {
    const ms = Math.round(at * 1000);
    const trim = speechEnd ? `start=${speechStart}:end=${speechEnd}` : `start=${speechStart}`;
    // The fades come after asetpts, which restarts the piece's timestamps at 0
    return `[${i + 1}:a]atrim=${trim},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.03,afade=t=out:st=${(speechEnd ?? 99) - speechStart - 0.05}:d=0.05,aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`;
  });
  const sounds = effects.map(({ at, volume }, i) => {
    const ms = Math.round(at * 1000);
    return `[${narration.length + 1 + i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${volume ?? SFX_VOLUME},adelay=${ms}|${ms}[f${i}]`;
  });
  const labels = [...narration.map((_, i) => `[v${i}]`), ...effects.map((_, i) => `[f${i}]`)].join('');
  const mix = `${labels}amix=inputs=${narration.length + effects.length}:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,apad,atrim=end=${DURATION_S}[aout]`;
  execFileSync(FFMPEG, [
    '-y', '-v', 'warning', '-framerate', String(FPS), '-i', join(framesDir, '%04d.png'), ...inputs,
    '-filter_complex', [...voice, ...sounds, mix].join(';'),
    '-map', '0:v', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(DURATION_S), '-movflags', '+faststart',
    output,
  ], { stdio: 'inherit' });
  console.log(`Wrote ${output}`);
}

const argOf = (flag) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : undefined);
const formats = argOf('--format') ? [argOf('--format')] : Object.keys(FORMATS);
const isSilent = process.argv.includes('--silent');
for (const format of formats) {
  if (!FORMATS[format]) throw new Error(`Unknown format ${format}: use 9x16 or 4x5.`);
  const framesDir = join(AD_DIR, `frames${SUFFIX}-${format}`);
  if (process.argv.includes('--stills')) {
    const times = argOf('--stills').split(',').map(Number);
    await renderAt(format, times, join(STILLS_DIR, `${isNeutral ? 'neutral-' : ''}${format}`), (t) => `t${t.toFixed(2)}.png`);
  } else if (process.argv.includes('--mux-only')) {
    mux(format, framesDir, await readAdTimes(format), isSilent);
  } else {
    const times = Array.from({ length: FPS * DURATION_S }, (_, frame) => frame / FPS);
    const adTimes = await renderAt(format, times, framesDir, (_, index) => `${String(index).padStart(4, '0')}.png`);
    mux(format, framesDir, adTimes, isSilent);
  }
}
