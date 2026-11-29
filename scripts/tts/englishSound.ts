/**
 * The English clips' new sound (owner's listening test "G", 2026-11-28): Azure Ava rendered at 48 kHz,
 * then mastered with ffmpeg (high-pass, gentle compressor) and encoded 44.1 kHz mono. It is rendered
 * into its own audio version (v2) while the app still plays v1, and goes live in one release once every
 * clip is ready (docs/architecture.md, "English clip sound").
 *
 * Azure's raw output is kept in `.tts-raw/` (gitignored), so a change to the mastering below is
 * applied again with `npm run tts:render -- --remaster`, which costs no Azure characters.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { SynthesizeOptions } from '../../api/_lib/azureTts';
import { TTS_AUDIO_VERSION } from '../../src/services/tts/ttsText';
import { TTS_PUBLIC_DIR } from './clipManifest';

export const ENGLISH_SOUND = {
  /** The audio version the new sound is rendered into; the app plays it once TTS_AUDIO_VERSION matches. */
  version: 2,
  voice: 'female',
  azure: { voiceName: 'en-US-AvaNeural', outputFormat: 'audio-48khz-192kbitrate-mono-mp3' } satisfies SynthesizeOptions,
  masterFilter: 'highpass=f=85,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=2',
  sampleRate: 44_100,
  /** The owner heard no difference from 128k (listening test "H", 2026-11-28); half the size. */
  bitrate: '64k',
} as const;

export const RAW_DIR = join(process.cwd(), '.tts-raw', `en-v${ENGLISH_SOUND.version}`);
export const NEXT_CLIP_DIR = join(TTS_PUBLIC_DIR, `v${ENGLISH_SOUND.version}`, ENGLISH_SOUND.voice);

/** True once the app plays the new sound (TTS_AUDIO_VERSION bumped at the switch). */
export const isEnglishSoundLive = (audioVersion: number = TTS_AUDIO_VERSION): boolean => audioVersion === ENGLISH_SOUND.version;

/** The ffmpeg arguments that turn one raw Azure clip into the shipped clip. */
export function buildMasterArgs(input: string, output: string): string[] {
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', input,
    '-af', ENGLISH_SOUND.masterFilter,
    '-ar', String(ENGLISH_SOUND.sampleRate),
    '-ac', '1',
    '-b:a', ENGLISH_SOUND.bitrate,
    output,
  ];
}

/** Fails before any Azure call when ffmpeg is missing, so no character is spent on a clip that can't be mastered. */
export function assertFfmpeg(): void {
  const result = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (result.error || result.status !== 0) throw new Error('ffmpeg is not on PATH; install it (winget install ffmpeg) before rendering.');
}

export function masterClip(input: string, output: string): void {
  const result = spawnSync('ffmpeg', buildMasterArgs(input, output), { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`ffmpeg failed on ${input}: ${result.stderr.trim().slice(0, 300)}`);
}

export function listMp3Keys(dir: string): Set<string> {
  if (!existsSync(dir)) return new Set();
  return new Set(readdirSync(dir).filter((name) => name.endsWith('.mp3')).map((name) => name.slice(0, -'.mp3'.length)));
}
