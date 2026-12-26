/**
 * Renders Ad 1 "the game" (marketing/ad/game/ad.html) frame by frame (window.seek) and muxes the
 * narration and the app's sound effects into the four MP4s next to this file. Copied from
 * marketing/ad/renderAd.mjs; unlike it, this one needs no dev server: it serves the scene file and
 * public/art, public/sfx and the icon itself, on a free local port. Needs ffmpeg on PATH (or
 * FFMPEG=<path>) and a network connection for the Rubik font. Run from the repository root.
 *   node marketing/ad/game/renderAd.mjs                          all four videos
 *   node marketing/ad/game/renderAd.mjs --cut 10 --format 45     one video
 *   node marketing/ad/game/renderAd.mjs --mux-only               MP4s from the frames already rendered
 *   node marketing/ad/game/renderAd.mjs --stills 2.2,5 [--cut 10] [--format 45] [--out <dir>]
 */
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';

const GAME_DIR = resolve('marketing', 'ad', 'game');
const VO_DIR = resolve('marketing', 'ad', 'vo');
const PUBLIC_DIR = resolve('public');
const SFX_DIR = join(PUBLIC_DIR, 'sfx');
const WORK_DIR = process.env.AD_WORK_DIR ?? join(tmpdir(), 'englishvibe-ad-game');
const FPS = 30;
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const SFX_VOLUME = 0.4;
const FORMATS = { 916: { width: 1080, height: 1920, name: '9x16' }, 45: { width: 1080, height: 1350, name: '4x5' } };
/** The scene file under /game/, and the only parts of public/ the ad uses. */
const ROUTES = [
  { prefix: '/game/', dir: GAME_DIR },
  { prefix: '/art/', dir: join(PUBLIC_DIR, 'art') },
  { prefix: '/sfx/', dir: SFX_DIR },
];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.ogg': 'audio/ogg' };

/**
 * Per cut: the length, the chosen narration takes (the same ones marketing/ad/renderAd.mjs uses for
 * v2: file, the speech inside the clip in seconds, and when it plays) and the app's own sounds on the
 * beats of adTimeline.js. The 10-second cut plays the end card 9.75 s earlier and the streak 0.5 s earlier.
 */
const CUTS = {
  20: {
    durationS: 20,
    narration: [
      { file: 'v2-1-1.mp3', speechStart: 0.43, at: 0.3 },
      { file: 'v2-2-3.mp3', speechStart: 0.52, at: 3.1 },
      { file: 'v2-3-2.mp3', speechStart: 0.46, at: 7.75 },
      { file: 'v2-4-3.mp3', speechStart: 0.45, at: 12.9 },
      { file: 'v2-5-name-1.mp3', speechStart: 0.43, speechEnd: 1.22, at: 16.95 },
      { file: 'v2-5-tag-1.mp3', speechStart: 0.45, at: 18.05 },
    ],
    sfx: [
      { name: 'correct', at: 1.9 },
      { name: 'tap', at: 3.8 },
      { name: 'tap', at: 4.05 },
      { name: 'tap', at: 4.3 },
      { name: 'tap', at: 4.55 },
      { name: 'correct', at: 4.62 },
      { name: 'celebrate', at: 5.4 },
      { name: 'coins', at: 5.6 },
      { name: 'star', at: 6.95 },
      { name: 'star', at: 8.25 },
      { name: 'star', at: 8.85 },
      { name: 'star', at: 9.45 },
      { name: 'correct', at: 13.3 },
      { name: 'coins', at: 15.7 },
    ],
  },
  10: {
    durationS: 10,
    narration: [
      { file: 'v2-1-1.mp3', speechStart: 0.43, at: 0.3 },
      { file: 'v2-2-3.mp3', speechStart: 0.52, speechEnd: 4.57, at: 3.1 },
      { file: 'v2-5-name-1.mp3', speechStart: 0.43, speechEnd: 1.22, at: 7.2 },
      { file: 'v2-5-tag-1.mp3', speechStart: 0.45, at: 8.3 },
    ],
    sfx: [
      { name: 'correct', at: 1.9 },
      { name: 'tap', at: 3.8 },
      { name: 'tap', at: 4.05 },
      { name: 'tap', at: 4.3 },
      { name: 'tap', at: 4.55 },
      { name: 'correct', at: 4.62 },
      { name: 'celebrate', at: 5.4 },
      { name: 'coins', at: 5.6 },
      { name: 'star', at: 6.45 },
    ],
  },
};

const argOf = (flag) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : undefined);
const outputOf = (cut, format) => join(GAME_DIR, `englishvibe-ad-game-${cut}s-${FORMATS[format].name}.mp4`);
const framesDirOf = (cut, format) => join(WORK_DIR, `frames-${cut}s-${FORMATS[format].name}`);

/** The file a request path maps to, or null when it is outside the served folders. */
function fileOf(urlPath) {
  if (urlPath === '/icon-512.png') return join(PUBLIC_DIR, 'icon-512.png');
  const route = ROUTES.find(({ prefix }) => urlPath.startsWith(prefix));
  if (!route) return null;
  const file = normalize(join(route.dir, decodeURIComponent(urlPath.slice(route.prefix.length))));
  return file.startsWith(route.dir + sep) ? file : null;
}

function startServer() {
  const server = createServer((request, response) => {
    const file = fileOf(new URL(request.url, 'http://localhost').pathname);
    if (!file || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end('Not found');
      return;
    }
    response.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(response);
  });
  return new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => done({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function renderAt({ browser, origin, cut, format, times, dir, nameOf }) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { width, height } = FORMATS[format];
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const problems = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => problems.push(`request failed: ${request.url()}`));
  page.on('response', (response) => { if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`); });
  await page.goto(`${origin}/game/ad.html?cut=${cut}&format=${format}`, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode()));
  });
  const hasFont = await page.evaluate(() => document.fonts.check("900 84px 'Rubik'"));
  if (!hasFont) problems.push('the Rubik font did not load');
  if (problems.length > 0) throw new Error(`The ad page did not load cleanly:\n${problems.join('\n')}`);
  for (const [index, t] of times.entries()) {
    await page.evaluate((seconds) => window.seek(seconds), t);
    await page.screenshot({ path: join(dir, nameOf(t, index)) });
    if (index % 100 === 0) console.log(`${cut}s ${FORMATS[format].name}: frame ${index}/${times.length}`);
  }
  if (problems.length > 0) throw new Error(`The ad page reported problems while rendering:\n${problems.join('\n')}`);
  await page.close();
}

function mux(cut, format) {
  const { durationS, narration, sfx } = CUTS[cut];
  const inputs = [
    ...narration.flatMap(({ file }) => ['-i', join(VO_DIR, file)]),
    ...sfx.flatMap(({ name }) => ['-i', join(SFX_DIR, `${name}.ogg`)]),
  ];
  const voice = narration.map(({ speechStart, speechEnd, at }, i) => {
    const ms = Math.round(at * 1000);
    const trim = speechEnd ? `start=${speechStart}:end=${speechEnd}` : `start=${speechStart}`;
    // The fade comes after asetpts, which restarts the piece's timestamps at 0
    return `[${i + 1}:a]atrim=${trim},asetpts=PTS-STARTPTS,afade=t=out:st=${(speechEnd ?? 99) - speechStart - 0.04}:d=0.04,aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`;
  });
  const effects = sfx.map(({ at }, i) => {
    const ms = Math.round(at * 1000);
    return `[${narration.length + 1 + i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${SFX_VOLUME},adelay=${ms}|${ms}[f${i}]`;
  });
  const labels = [...narration.map((_, i) => `[v${i}]`), ...sfx.map((_, i) => `[f${i}]`)].join('');
  const mix = `${labels}amix=inputs=${narration.length + sfx.length}:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,apad,atrim=end=${durationS}[aout]`;
  const output = outputOf(cut, format);
  execFileSync(FFMPEG, [
    '-y', '-v', 'warning', '-framerate', String(FPS), '-i', join(framesDirOf(cut, format), '%04d.png'), ...inputs,
    '-filter_complex', [...voice, ...effects, mix].join(';'),
    '-map', '0:v', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(durationS), '-movflags', '+faststart',
    output,
  ], { stdio: 'inherit' });
  console.log(`Wrote ${output}`);
}

function chosen(flag, all) {
  const value = argOf(flag);
  if (value === undefined) return all;
  if (!all.includes(value)) throw new Error(`${flag} must be one of ${all.join(', ')}`);
  return [value];
}

const cuts = chosen('--cut', Object.keys(CUTS));
const formats = chosen('--format', Object.keys(FORMATS));
const stills = argOf('--stills');
const isMuxOnly = process.argv.includes('--mux-only');
const variants = cuts.flatMap((cut) => formats.map((format) => ({ cut, format })));

if (!isMuxOnly) {
  const { server, origin } = await startServer();
  const browser = await chromium.launch();
  try {
    for (const { cut, format } of variants) {
      if (stills) {
        const dir = join(argOf('--out') ?? join(WORK_DIR, 'stills'), `${cut}s-${FORMATS[format].name}`);
        await renderAt({ browser, origin, cut, format, times: stills.split(',').map(Number), dir, nameOf: (t) => `t${t.toFixed(2)}.png` });
        console.log(`Stills in ${dir}`);
      } else {
        const times = Array.from({ length: FPS * CUTS[cut].durationS }, (_, frame) => frame / FPS);
        await renderAt({ browser, origin, cut, format, times, dir: framesDirOf(cut, format), nameOf: (_, index) => `${String(index).padStart(4, '0')}.png` });
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
}
if (!stills) variants.forEach(({ cut, format }) => mux(cut, format));
