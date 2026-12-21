import { chromium } from '@playwright/test';
import { assertEmulatorEnvironment, resetEmulators, setAccessOpen } from './support/emulator';

/** Refuses to run outside the emulators, then starts from empty Auth and Firestore. */
export default async function globalSetup(): Promise<void> {
  assertEmulatorEnvironment();
  await resetEmulators();
  // Access is open for every spec but early-testers.spec.ts, which closes it and reopens it itself
  await setAccessOpen(true);
  await warmDevServer();
}

/**
 * The dev server compiles on demand: open the page once in a browser, so its modules (every pack in
 * the packs mode) are compiled before the first spec, whose first load could otherwise time out.
 * DOMContentLoaded waits for the module scripts, so the whole import graph; the full `load` event
 * is not awaited (one slow image or font can hold it back). It only opens the sign-in screen; no
 * account is made. A failed warm-up only warns: the specs' own first load retries once.
 */
async function warmDevServer(): Promise<void> {
  const baseUrl = process.env.E2E_BASE_URL ?? 'http://localhost:5175';
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const response = await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: WARMUP_TIMEOUT_MS });
    if (!response?.ok()) console.warn(`dev server warm-up: ${baseUrl} answered ${response?.status()}`);
  } catch (error) {
    console.warn(`dev server warm-up did not finish: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
  }
}

const WARMUP_TIMEOUT_MS = 180_000;
