/** Shared by the social-post captures: sharp phone screenshots, demo data and a scripted microphone. */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import { EMULATOR_PROJECT_ID } from '../../../e2e/support/emulator';

const SHOTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots');
const JPEG_QUALITY = 92;
const SETTLE_MS = 700;

export interface Box { x: number; y: number; width: number; height: number }

export async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`no bounding box: ${locator}`);
  return box;
}

/** One capture run: its screenshots, and meta.json with sizes and tap positions (CSS px). */
export class ShotFolder {
  private readonly dir: string;
  readonly meta: Record<string, unknown> = {};
  private readonly sheets: Record<string, Box> = {};

  constructor(name: string) {
    this.dir = join(SHOTS_DIR, name);
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
  }

  async take(page: Page, name: string, settleMs = SETTLE_MS): Promise<void> {
    await page.waitForTimeout(settleMs);
    const sheet = page.getByRole('dialog').last();
    // A full-screen dialog (a mission) can have no box of its own
    const box = (await sheet.isVisible()) ? await sheet.boundingBox() : null;
    if (box) this.sheets[name] = box;
    await page.screenshot({ path: join(this.dir, `${name}.jpg`), type: 'jpeg', quality: JPEG_QUALITY });
  }

  save(): void {
    writeFileSync(join(this.dir, 'meta.json'), JSON.stringify({ ...this.meta, sheets: this.sheets }, null, 2));
  }
}

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

function toFirestoreValue(value: Json): Record<string, unknown> {
  if (value === null) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return { integerValue: String(value) };
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toFirestoreValue(v)])) } };
}

/** Writes demo progress into a learner's profile in the emulator, by field path ("stats.xp"). */
export async function seedLearner(uid: string, fields: Record<string, Json>): Promise<void> {
  const mask = Object.keys(fields).map((path) => `updateMask.fieldPaths=${encodeURIComponent(path)}`).join('&');
  const nested: Record<string, Json> = {};
  for (const [path, value] of Object.entries(fields)) {
    const [head, tail] = path.split('.');
    nested[head] = tail ? { ...((nested[head] as Record<string, Json>) ?? {}), [tail]: value } : value;
  }
  const url = `http://127.0.0.1:8080/v1/projects/${EMULATOR_PROJECT_ID}/databases/(default)/documents/learners/${uid}?${mask}`;
  const body = JSON.stringify({ fields: Object.fromEntries(Object.entries(nested).map(([k, v]) => [k, toFirestoreValue(v)])) });
  const response = await fetch(url, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body });
  if (!response.ok) throw new Error(`seeding failed: ${response.status} ${await response.text()}`);
}

/**
 * Replaces the browser's speech recognition, so a capture needs no voice: the test says what was
 * "heard" (`hear`). The app's own scoring and feedback run unchanged.
 */
export async function scriptMicrophone(page: Page): Promise<void> {
  await page.addInitScript(() => {
    class ScriptedRecognition {
      onaudiostart: (() => void) | null = null;
      start() {
        (window as unknown as Record<string, unknown>).demoMic = this;
        setTimeout(() => this.onaudiostart?.(), 60);
      }
      abort() {}
    }
    for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) {
      Object.defineProperty(window, name, { value: ScriptedRecognition, configurable: true, writable: true });
    }
  });
}

export async function hear(page: Page, transcript: string): Promise<void> {
  await page.evaluate((text) => {
    interface DemoMic {
      onresult?: (event: { results: { transcript: string }[][] }) => void;
      onend?: () => void;
    }
    const mic = (window as unknown as { demoMic: DemoMic }).demoMic;
    mic.onresult?.({ results: [[{ transcript: text }]] });
    mic.onend?.();
  }, transcript);
}
