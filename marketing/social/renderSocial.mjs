/**
 * Renders the social videos (videos.js) and images (images.html) from the captures in shots/. Opened
 * from disk: no dev server, no paid API. From the project root:
 *   node marketing/social/renderSocial.mjs --only v01            every piece whose name starts with v01
 *   node marketing/social/renderSocial.mjs --only v01 --stills 1,8.5 --out <dir>   PNG checks
 *   node marketing/social/renderSocial.mjs --only v01 --sound-only   new sound under the picture already in out/
 * Frames are split between several browsers. Fails when a font or image is missing, or when a text
 * leaves the area that Reels keeps clear.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, existsSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const DIR = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(DIR, 'out');
const SOUND_DIR = join(DIR, '..', 'ad', 'young', 'assets');
const VOICE_DIR = join(DIR, '..', 'ad', 'wordlist', 'vo');
const FPS = 30;
const WORKERS = Number(process.env.WORKERS ?? 4);
const SOUND_VOLUME = 0.45;
const SAFE = { left: 40, right: 1040, top: 269, bottom: 1536 };
const VIDEOS = ['v01-dictation-grade4', 'v02-daily-mission', 'v03-weekly-report', 'v04-closing-gaps', 'v05-exam', 'v08-room'];
const IMAGES = ['p1-weekly-report', 'p2-word-list', 'p3-picture-question', 'p4-my-room', 'p5-level-test', 'p6-certificate', 'p7-home-screen'];

const argOf = (flag) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : undefined);
const LOOK = argOf('--look') ?? 'cream';
const SUFFIX = argOf('--look') ? `-${LOOK}` : '';
const readMeta = (folder) => JSON.parse(readFileSync(join(DIR, 'shots', folder, 'meta.json'), 'utf8'));
const META = { wordlist: readMeta('wordlist'), report: readMeta('report'), 'mission-explorer': readMeta('mission-explorer'), placement: readMeta('placement'), room: readMeta('room'), exam: readMeta('exam') };

async function openPage(browser, file, size, globals) {
  const page = await browser.newPage({ viewport: size });
  page.on('pageerror', (error) => { throw error; });
  await page.addInitScript((values) => Object.assign(window, values), { SHOT_META: META, LOOK, ...globals });
  await page.goto(pathToFileURL(join(DIR, file)).href);
  await page.evaluate(async () => {
    await document.fonts.ready;
    if (![...document.fonts].some((font) => font.status === 'loaded')) throw new Error('font not loaded');
    const broken = [...document.images].filter((img) => img.hasAttribute("src") && img.complete && img.naturalWidth === 0).map((img) => img.src);
    if (broken.length) throw new Error(`images missing: ${broken}`);
  });
  return page;
}

/** The visible texts (.say) that leave `safe` or touch the app card or the cat. */
const textOutside = (page, safe) => page.evaluate((area) => [...document.querySelectorAll('.say')].filter((el) => {
  if (!el.textContent) return false;
  const scene = el.closest('.scene');
  if (scene && Number(scene.style.opacity) < 0.5) return false;
  const range = document.createRange();
  range.selectNodeContents(el);
  const box = range.getBoundingClientRect();
  const covers = [...document.querySelectorAll('.card, .cat')].filter((other) => other.closest('.scene') === scene && !el.closest('.foot'));
  const isCovered = covers.map((other) => other.getBoundingClientRect())
    .some((o) => box.left < o.right && box.right > o.left && box.top < o.bottom && box.bottom > o.top);
  return isCovered || box.left < area.left || box.right > area.right || box.top < area.top || box.bottom > area.bottom;
}).map((el) => el.textContent), safe);

const openVideo = (browser, id) => openPage(browser, 'video.html', { width: 1080, height: 1920 }, { VIDEO_ID: id });

async function renderFrames(id, frames, dir) {
  const browser = await chromium.launch();
  try {
    const page = await openVideo(browser, id);
    for (const frame of frames) {
      await page.evaluate((t) => window.seek(t), frame / FPS);
      await page.screenshot({ path: join(dir, `${String(frame).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 95 });
    }
  } finally {
    await browser.close();
  }
}

function encode(id, dir, { duration, sounds, narration, filmSound, filmVolume, filmEnd, music }) {
  const voices = narration.map(({ start, end, at, volume = 1 }, i) => `[${sounds.length + 1 + i}:a]atrim=start=${start}${end ? `:end=${end}` : ''},asetpts=PTS-STARTPTS,afade=t=in:d=0.02${end ? `,afade=t=out:st=${end - start - 0.02}:d=0.02` : ''},volume=${volume},aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(at * 1000)}:all=1[v${i}]`);
  const chains = sounds.map(({ at, volume }, i) => `[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${volume ?? SOUND_VOLUME},adelay=${Math.round(at * 1000)}:all=1[s${i}]`);
  const filmInput = 1 + sounds.length + narration.length;
  if (filmSound) chains.push(`[${filmInput}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${filmVolume},afade=t=out:st=${Math.max(3, filmEnd - 0.2)}:d=0.3[f]`);
  const musicInput = filmInput + (filmSound ? 1 : 0);
  // Under the voice the music steps back less than the effects do, and comes up again between the sentences
  if (music) chains.push(`[${musicInput}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${music.volume},apad,atrim=end=${duration}[m]`);
  const bedInputs = `${filmSound ? '[f]' : ''}${sounds.map((_, i) => `[s${i}]`).join('')}`;
  const bed = `${bedInputs}amix=inputs=${sounds.length + (filmSound ? 1 : 0)}:normalize=0,apad,atrim=end=${duration}[bed]`;
  // The effects step back while the narrator speaks
  const mix = narration.length
    ? `${narration.map((_, i) => `[v${i}]`).join('')}amix=inputs=${narration.length}:normalize=0,apad,atrim=end=${duration},asplit=${music ? 3 : 2}[say][key]${music ? '[key2];[m][key2]sidechaincompress=threshold=0.035:ratio=3.2:attack=20:release=260[tune]' : ''};[bed][key]sidechaincompress=threshold=0.03:ratio=5:attack=15:release=220[low];[low][say]${music ? '[tune]' : ''}amix=inputs=${music ? 3 : 2}:normalize=0,`
    : '[bed]';
  const all = `${bed};${mix}loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,apad,atrim=end=${duration}[a]`;
  const outFile = join(OUT_DIR, `${id}${SUFFIX}.mp4`);
  const newFile = join(OUT_DIR, `${id}${SUFFIX}.new.mp4`);
  const args = ['-y', '-v', 'error', ...(dir ? ['-framerate', String(FPS), '-i', join(dir, '%04d.jpg')] : ['-i', outFile]),
    ...sounds.flatMap(({ name }) => ['-i', join(SOUND_DIR, `${name}.ogg`)]),
    ...narration.flatMap(({ file }) => ['-i', file.includes('/') ? join(DIR, file) : join(VOICE_DIR, file)]),
    ...(filmSound ? ['-i', join(DIR, filmSound)] : []),
    ...(music ? ['-i', join(DIR, music.file)] : []),
    '-filter_complex', [...chains, ...voices, all].join(';'), '-map', '0:v', '-map', '[a]',
    ...(dir ? ['-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p'] : ['-c:v', 'copy']),
    '-c:a', 'aac', '-b:a', '160k', '-t', String(duration), '-movflags', '+faststart', newFile];
  return new Promise((done, fail) => spawn('ffmpeg', args, { stdio: 'inherit' }).on('exit', (code) => (code === 0 ? done(renameSync(newFile, outFile)) : fail(new Error(`ffmpeg ${code}`)))));
}

async function renderVideo(id) {
  const browser = await chromium.launch();
  const page = await openVideo(browser, id);
  const info = await page.evaluate(() => window.videoInfo);
  for (const t of info.checkAt) {
    await page.evaluate((seconds) => window.seek(seconds), t);
    const outside = await textOutside(page, SAFE);
    if (outside.length) throw new Error(`${id} at ${t}s, text outside the safe area or covered: ${outside.join(' | ')}`);
  }
  const stills = argOf('--stills');
  if (stills) {
    const out = argOf('--out');
    mkdirSync(out, { recursive: true });
    for (const t of stills.split(',').map(Number)) {
      await page.evaluate((seconds) => window.seek(seconds), t);
      await page.screenshot({ path: join(out, `${id.slice(0, 3)}-${t.toFixed(1).padStart(4, '0')}.png`) });
    }
    await browser.close();
    return;
  }
  await browser.close();
  if (process.argv.includes('--sound-only')) {
    await encode(id, null, info);
    console.log(`wrote out/${id}${SUFFIX}.mp4 (sound only)`);
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), `${id}-`));
  try {
    const total = Math.round(info.duration * FPS);
    const size = Math.ceil(total / WORKERS);
    const chunks = Array.from({ length: WORKERS }, (_, w) => Array.from({ length: Math.min(size, total - w * size) }, (_, i) => w * size + i));
    await Promise.all(chunks.map((frames) => renderFrames(id, frames, dir)));
    await encode(id, dir, info);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(`wrote out/${id}${SUFFIX}.mp4`);
}

async function renderImage(id) {
  const browser = await chromium.launch();
  try {
    const page = await openPage(browser, 'images.html', { width: 1080, height: 1350 }, { IMAGE_ID: id });
    await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
    const outside = await textOutside(page, { left: 40, right: 1040, top: 40, bottom: 1326 });
    if (outside.length) throw new Error(`${id}, text outside the frame or covered: ${outside.join(' | ')}`);
    await page.screenshot({ path: join(OUT_DIR, `${id}${SUFFIX}.png`) });
    console.log(`wrote out/${id}${SUFFIX}.png`);
  } finally {
    await browser.close();
  }
}

mkdirSync(OUT_DIR, { recursive: true });
if (!existsSync(join(SOUND_DIR, 'tap.ogg'))) throw new Error('sounds missing');
execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
const only = argOf('--only') ?? '';
await Promise.all([
  ...VIDEOS.filter((id) => id.startsWith(only)).map(renderVideo),
  ...IMAGES.filter((id) => id.startsWith(only)).map(renderImage),
]);
