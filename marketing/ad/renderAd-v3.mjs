/**
 * Renders marketing/ad/ad-v3.html frame by frame (window.seek) through the dev server (the art and
 * sounds come from /art and /sfx), then muxes the narration and the app's sound effects into
 * englishvibe-ad-20s-he-v3.mp4. Needs `npm run dev` on :5173 and ffmpeg on PATH (or FFMPEG=<path>).
 *   node marketing/ad/renderAd-v3.mjs                 frames + MP4
 *   node marketing/ad/renderAd-v3.mjs --mux-only      MP4 from the frames already rendered
 *   node marketing/ad/renderAd-v3.mjs --stills 2.2,5  PNG stills at those seconds, in marketing/ad/stills-v3
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const DEV_SERVER = 'http://localhost:5173';
const AD_DIR = resolve('marketing', 'ad');
const FRAMES_DIR = join(AD_DIR, 'frames-v3');
const STILLS_DIR = join(AD_DIR, 'stills-v3');
const OUTPUT = join(AD_DIR, 'englishvibe-ad-20s-he-v3.mp4');
const FPS = 30;
const DURATION_S = 20;
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const SFX_VOLUME = 0.4;

/**
 * Chosen take per line: file, the speech inside the clip (seconds; speechEnd optional), and when it
 * plays in the ad. The last line is two pieces: the name from an English-spelled take, and the
 * tagline rendered on its own, so the English name gives it no accent.
 */
const NARRATION = [
  { file: 'v2-1-1.mp3', speechStart: 0.43, at: 0.3 },
  { file: 'v2-2-3.mp3', speechStart: 0.52, at: 3.1 },
  { file: 'v2-3-2.mp3', speechStart: 0.46, at: 7.75 },
  { file: 'v2-4-3.mp3', speechStart: 0.45, at: 12.9 },
  { file: 'v2-5-name-1.mp3', speechStart: 0.43, speechEnd: 1.22, at: 16.95 },
  { file: 'v2-5-tag-1.mp3', speechStart: 0.45, at: 18.05 },
];
/** The app's own sounds (public/sfx), on the beats of adTimeline-v3.js. */
const SFX = [
  { name: 'correct', at: 1.9 },
  { name: 'tap', at: 3.5 },
  { name: 'tap', at: 3.7 },
  { name: 'tap', at: 3.9 },
  { name: 'tap', at: 4.1 },
  { name: 'correct', at: 4.12 },
  { name: 'celebrate', at: 4.82 },
  { name: 'coins', at: 5.0 },
  { name: 'star', at: 5.7 },
  { name: 'star', at: 7.05 },
  { name: 'star', at: 7.65 },
  { name: 'correct', at: 8.25 },
  { name: 'star', at: 10.28 },
  { name: 'star', at: 10.6 },
  { name: 'star', at: 10.92 },
  { name: 'star', at: 11.24 },
  { name: 'correct', at: 13.3 },
  { name: 'coins', at: 15.7 },
];

async function openAd() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error('pageerror:', error.message));
  await page.goto(`${DEV_SERVER}/marketing/ad/ad-v3.html`, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode()));
  });
  return { browser, page };
}

async function renderAt(times, dir, nameOf) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { browser, page } = await openAd();
  for (const [index, t] of times.entries()) {
    await page.evaluate((seconds) => window.seek(seconds), t);
    await page.screenshot({ path: join(dir, nameOf(t, index)) });
    if (index % 60 === 0) console.log(`frame ${index}/${times.length}`);
  }
  await browser.close();
}

function mux() {
  const inputs = [
    ...NARRATION.flatMap(({ file }) => ['-i', join(AD_DIR, 'vo', file)]),
    ...SFX.flatMap(({ name }) => ['-i', `${DEV_SERVER}/sfx/${name}.ogg`]),
  ];
  const voice = NARRATION.map(({ speechStart, speechEnd, at }, i) => {
    const ms = Math.round(at * 1000);
    const trim = speechEnd ? `start=${speechStart}:end=${speechEnd}` : `start=${speechStart}`;
    // The fade comes after asetpts, which restarts the piece's timestamps at 0
    return `[${i + 1}:a]atrim=${trim},asetpts=PTS-STARTPTS,afade=t=out:st=${(speechEnd ?? 99) - speechStart - 0.04}:d=0.04,aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`;
  });
  const effects = SFX.map(({ at }, i) => {
    const ms = Math.round(at * 1000);
    return `[${NARRATION.length + 1 + i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${SFX_VOLUME},adelay=${ms}|${ms}[f${i}]`;
  });
  const labels = [...NARRATION.map((_, i) => `[v${i}]`), ...SFX.map((_, i) => `[f${i}]`)].join('');
  const mix = `${labels}amix=inputs=${NARRATION.length + SFX.length}:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,apad,atrim=end=${DURATION_S}[aout]`;
  execFileSync(FFMPEG, [
    '-y', '-v', 'warning', '-framerate', String(FPS), '-i', join(FRAMES_DIR, '%04d.png'), ...inputs,
    '-filter_complex', [...voice, ...effects, mix].join(';'),
    '-map', '0:v', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(DURATION_S), '-movflags', '+faststart',
    OUTPUT,
  ], { stdio: 'inherit' });
  console.log(`Wrote ${OUTPUT}`);
}

const stillsArg = process.argv[process.argv.indexOf('--stills') + 1];
if (process.argv.includes('--stills')) {
  await renderAt(stillsArg.split(',').map(Number), STILLS_DIR, (t) => `t${t.toFixed(2)}.png`);
} else {
  if (!process.argv.includes('--mux-only')) {
    const times = Array.from({ length: FPS * DURATION_S }, (_, frame) => frame / FPS);
    await renderAt(times, FRAMES_DIR, (_, index) => `${String(index).padStart(4, '0')}.png`);
  }
  mux();
}
