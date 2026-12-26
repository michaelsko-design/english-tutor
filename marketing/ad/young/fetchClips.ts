/**
 * Downloads the app's own read-aloud clips this ad plays (grade 1, mission g1-u11-m1, step 1), into
 * marketing/ad/young/clips/. The clip keys come from the app's own code, so they are the files a
 * grade 1 learner hears. Run from the project root (VITE_TTS_CLIP_BASE_URL in .env.local):
 *   npx vite-node marketing/ad/young/fetchClips.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { buildLetterExercises } from '../../../src/data/letterExercises';
import { grade1Curriculum } from '../../../src/data/curriculum/elementary/grade1';
import { getClipRevisionQuery } from '../../../src/services/tts/clipRevisions';
import { voiceForListener } from '../../../src/services/tts/hebrewListener';
import {
  getAudioVersion, getClipKey, getClipText, HEBREW_VOICE, splitHebrewOpener, toSpeakableText, type ClipVoice,
} from '../../../src/services/tts/ttsText';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), 'clips');
const MISSION_ID = 'g1-u11-m1';
const GENDER = 'girl';
const ENGLISH_VOICE: ClipVoice = 'female';

interface ClipJob { name: string; voice: ClipVoice; text: string }

function findMission() {
  const missions = JSON.stringify(grade1Curriculum).includes(MISSION_ID)
    ? (grade1Curriculum as unknown as { units: { missions: { id: string }[] }[] }).units.flatMap((unit) => unit.missions)
    : [];
  const mission = missions.find((candidate) => candidate.id === MISSION_ID);
  if (!mission) throw new Error(`Mission ${MISSION_ID} not found`);
  return mission as Parameters<typeof buildLetterExercises>[0];
}

function clipJobs(): ClipJob[] {
  const [listenStep] = buildLetterExercises(findMission(), 'explorer', GENDER);
  const correct = listenStep.options?.find((option) => option.isCorrect);
  if (!correct?.speakEn || !correct.explanationHe) throw new Error('The listen step has no correct option');
  const feedback = splitHebrewOpener(toSpeakableText(correct.explanationHe));
  console.log(`Step: ${listenStep.badgeLabelHe} | ${listenStep.promptHe} | options ${listenStep.options?.map((o) => o.textEn).join(', ')}`);
  console.log(`Feedback: ${correct.explanationHe}`);
  const hebrew = (text: string) => voiceForListener(getClipText(toSpeakableText(text)), GENDER);
  return [
    { name: 'instruction-he', voice: HEBREW_VOICE, text: voiceForListener(toSpeakableText(listenStep.promptHe), GENDER) },
    { name: 'letter-en', voice: ENGLISH_VOICE, text: correct.speakEn },
    ...(feedback
      ? [
          { name: 'feedback-opener-he', voice: HEBREW_VOICE, text: hebrew(feedback.opener) },
          { name: 'feedback-rest-he', voice: HEBREW_VOICE, text: hebrew(feedback.rest) },
        ]
      : []),
  ];
}

async function main(): Promise<void> {
  const base = (loadEnv('development', process.cwd(), 'VITE_').VITE_TTS_CLIP_BASE_URL ?? '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('Set VITE_TTS_CLIP_BASE_URL in .env.local (run from the project root).');
  mkdirSync(OUT_DIR, { recursive: true });
  for (const { name, voice, text } of clipJobs()) {
    const key = getClipKey(text, 'normal');
    const path = `/tts/v${getAudioVersion(voice)}/${voice}/${key}.mp3${getClipRevisionQuery(voice, key)}`;
    const response = await fetch(`${base}${path}`);
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !type.startsWith('audio/')) {
      console.error(`MISSING ${name}: "${text}" -> ${path} (${response.status} ${type})`);
      continue;
    }
    writeFileSync(join(OUT_DIR, `${name}.mp3`), Buffer.from(await response.arrayBuffer()));
    console.log(`Wrote ${name}.mp3: "${text}" <- ${path}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
