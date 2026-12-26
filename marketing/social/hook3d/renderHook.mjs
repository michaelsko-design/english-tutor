/**
 * Renders a 3D opening (`--video v01`, `v02` or `v03`, default v01) to marketing/social/hooks/<video>/0000.jpg ... Free: it runs
 * on this computer's graphics card. First time: `npm install` in this folder. From the project root:
 *   node marketing/social/hook3d/renderHook.mjs                          all frames
 *   node marketing/social/hook3d/renderHook.mjs --at 0,1.2 --out <dir>   test frames
 *   node marketing/social/hook3d/renderHook.mjs --flow                  24 fps clip for Google Flow, blank phone screen
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const DIR = dirname(fileURLToPath(import.meta.url));
const SOCIAL = join(DIR, '..');
/**
 * Each opening's scene, the app screen its phone shows, and how many of its frames make a second of the video in the
 * Flow clip. At 30, Flow gets the shot a little slowed down (its clips are 24 fps) and every frame it returns is used once.
 */
const OPENINGS = { v01: ['scene.js', 'wordlist/type-000.jpg', 24], v02: ['sceneTimer.js', 'mission-explorer/home.jpg', 30], v03: ['sceneReport.js', 'report/home-tile.jpg', 30], v04: ['sceneStairs.js', 'placement/test-intro.jpg', 30], v08: ['sceneRoom.js', 'room/room-0.jpg', 30], v05: ['sceneCalendar.js', 'exam/setup-1.jpg', 30] };
const IS_FOR_FLOW = process.argv.includes('--flow');
const FPS = IS_FOR_FLOW ? 24 : 30;
const SAMPLES = Number(process.env.SAMPLES ?? 32);
const argOf = (flag) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : undefined);

const VIDEO = argOf('--video') ?? 'v01';
const [sceneFile, screenFile, flowFrames] = OPENINGS[VIDEO] ?? (() => { throw new Error(`no opening for ${VIDEO}`); })();
const perSecond = IS_FOR_FLOW ? flowFrames : FPS;

const work = mkdtempSync(join(tmpdir(), 'hook3d-'));
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
try {
  await build({ entryPoints: [join(DIR, sceneFile)], bundle: true, format: 'iife', outfile: join(work, 'scene.js'), logLevel: 'warning' });
  const screen = `data:image/jpeg;base64,${readFileSync(join(SOCIAL, 'shots', screenFile)).toString('base64')}`;
  writeFileSync(join(work, 'index.html'), `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${pathToFileURL(join(SOCIAL, 'brand.css')).href}"><body></body>`);
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error('page:', error.message));
  page.on('console', (message) => { if (message.type() === 'error') console.error('page:', message.text()); });
  await page.goto(pathToFileURL(join(work, 'index.html')).href);
  await page.evaluate(([image, isForFlow]) => { window.SCREEN_IMAGE = image; window.IS_FOR_FLOW = isForFlow; }, [screen, IS_FOR_FLOW]);
  await page.addScriptTag({ path: join(work, 'scene.js') });
  const info = await page.evaluate(() => window.ready);
  const times = argOf('--at')?.split(',').map(Number) ?? Array.from({ length: Math.round(info.duration * perSecond) + 1 }, (_, i) => i / perSecond);
  const out = argOf('--out') ?? join(SOCIAL, 'hooks', IS_FOR_FLOW ? `${VIDEO}-flow` : VIDEO);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const began = Date.now();
  for (const [i, t] of times.entries()) {
    const url = await page.evaluate(([time, samples]) => window.renderFrame(time, samples), [t, SAMPLES]);
    writeFileSync(join(out, argOf('--at') ? `t${t.toFixed(2)}.jpg` : `${String(i).padStart(4, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  const labels = await page.evaluate(() => window.labels?.() ?? []);
  labels.forEach((url, i) => writeFileSync(join(out, `label-${i}.png`), Buffer.from(url.split(',')[1], 'base64')));
  if (!argOf('--at')) {
    const corners = await page.evaluate((all) => all.map((t) => window.screenCorners(t)), times);
    const quads = await page.evaluate((all) => window.quads && all.map((t) => window.quads(t)), times);
    writeFileSync(join(out, 'info.json'), JSON.stringify({ ...info, fps: FPS, frames: times.length, corners, quads }));
    const clip = IS_FOR_FLOW ? join(DIR, 'flow', 'clips', `${VIDEO}_hook.mp4`) : join(SOCIAL, 'hooks', `${VIDEO}-preview.mp4`);
    mkdirSync(dirname(clip), { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', join(out, '%04d.jpg'), '-vf', 'scale=720:1280:flags=lanczos', '-c:v', 'libx264', '-crf', '12', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', clip]);
  }
  console.log(`${times.length} frames in ${((Date.now() - began) / 1000).toFixed(1)} s`);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
