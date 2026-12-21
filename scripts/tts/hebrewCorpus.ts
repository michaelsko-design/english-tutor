/**
 * The Hebrew the young grades hear (Feature 47): every instruction, hint, explanation and Hebrew
 * option of the grade 1–2 missions, lessons and exam banks, for both genders and every tier, built
 * with the app's own generators so the clip keys match the screen.
 */
import { getExercisesForMission, type MissionExerciseStep } from '../../src/data/missionExercises';
// Every content pack is voiced before it ships, so the corpus reads the curriculum as if all had shipped
import {
  ALL_EXAM_BANKS_WITH_PACKS as ALL_EXAM_BANKS,
  ALL_LESSON_PACKS_WITH_PACKS as ALL_LESSON_PACKS,
  CURRICULUM_WITH_ALL_PACKS as CURRICULUM_BY_GRADE,
} from '../../src/data/curriculum/packs/all';
import { buildBossRecap } from '../../src/data/miniLessons';
import { buildBankSteps } from '../../src/data/examBank';
import { HEBREW_AUDIO_GRADES } from '../../src/data/hebrewAudio';
import { getReadGateCopy, gradeIdToNumber, NON_READER_RESULT_HE } from '../../src/data/placementTest';
import { isHebrewSpeakable } from '../../src/services/tts/ttsText';
import type { ExamSkill, LearnerGender, ProficiencyTier } from '../../src/types/learner';
import {
  getSentenceOrderWrongHe,
  getVoiceSkippedHe,
  getWordBuildWrongHe,
  getWordBuiltHe,
} from '../../src/data/missionFeedbackHe';
import { getHebrewCopy, inflectHebrew } from '../../src/utils/hebrewGender';
import { BLEND_WORDS } from '../../src/data/blendingWords';
import { getSpeechErrorTextHe, type SpeechErrorKind } from '../../src/hooks/useSpeechRecognition';
import { CONTENT_PACKS, PACK_UNIT_COUNT } from '../../src/data/curriculum/packs/registry';
import { getNewPackCopy } from '../../src/data/contentPacks';
import { PARENT_INFO_SPOKEN_HE } from '../../src/data/proAsk';
import { PRO_WEEK_ENDED_SPOKEN_HE, PRO_WEEK_ON_SPOKEN_HE } from '../../src/data/proWeek';
import { STREAK_REWARD_SPOKEN_HE } from '../../src/data/streakReward';
import { APP_SHARE_CARD_SPOKEN_HE } from '../../src/data/appShare';
import { COMEBACK_SPOKEN_HE } from '../../src/data/comeback';
import { TOMORROW_CHEST_SPOKEN_HE, WELCOME_BACK_SPOKEN_HE } from '../../src/data/welcomeBack';
import { REMINDER_ASK_COPY } from '../../src/data/reminderAskCopy';
import { MIC_SPOKEN_LINES_HE } from '../../src/data/micPrompt';
import { PLACEMENT_OFFER_SPOKEN_HE } from '../../src/data/placementOffer';
import { QUEST_CARRY_OVER_SPOKEN_HE } from '../../src/data/questCarryOver';
import { POINTER_HINT_SPOKEN_HE } from '../../src/data/pointerHints';
import { PARENT_CALLOUT_SPOKEN_HE } from '../../src/data/parentCallout';
import { CorpusBuilder } from './corpusBuilder';
import { addDeckHebrew } from './deckCorpus';
import { addQuickReviewHebrew } from './quickReviewCorpus';
import { ALL_WORD_DECKS } from '../../src/data/wordDecks/all';

const TIERS: ProficiencyTier[] = ['explorer', 'challenger', 'master'];
const GENDERS: LearnerGender[] = ['girl', 'boy'];
const EXAM_SKILLS: ExamSkill[] = ['vocabulary', 'grammar', 'sentences', 'unseen'];
const HEBREW_LETTER = /[\u05d0-\u05ea]/;

function addHebrew(corpus: CorpusBuilder, text: string | undefined): void {
  if (text && HEBREW_LETTER.test(text)) corpus.add(text);
}

/** The Hebrew a step shows: instruction, hint, card, explanations and Hebrew options. */
export function getStepHebrew(step: MissionExerciseStep): string[] {
  return [
    step.promptHe,
    step.hintHe,
    step.hintAfterWrongHe,
    step.cardTextHe,
    step.targetSentenceHe,
    step.speakTargetHe,
    // The sentence-builder hint's word translations are read aloud as the learner reveals them
    ...(step.hintWords ?? []).map((gloss) => gloss.translationHe),
    ...(step.options ?? []).flatMap((option) => [option.textEn, option.explanationHe]),
  ].filter((text): text is string => Boolean(text) && HEBREW_LETTER.test(text as string));
}

/** One unit of a grade, to build the corpus of that unit alone (the review page's order); null: everything. */
export interface UnitScope {
  gradeId: (typeof HEBREW_AUDIO_GRADES)[number];
  unitNumber: number;
}

const isInScope = (scope: UnitScope | null, gradeId: string, unitNumber: number): boolean =>
  !scope || (scope.gradeId === gradeId && scope.unitNumber === unitNumber);

function addMissions(corpus: CorpusBuilder, scope: UnitScope | null = null): void {
  for (const gradeId of HEBREW_AUDIO_GRADES) {
    for (const unit of CURRICULUM_BY_GRADE[gradeId].units) {
      if (!isInScope(scope, gradeId, unit.unitNumber)) continue;
      for (const mission of unit.missions) {
        // The mission intro reads its title and story as it opens
        for (const gender of GENDERS) {
          addHebrew(corpus, inflectHebrew(mission.titleHe, gender));
          addHebrew(corpus, inflectHebrew(mission.storyHookHe, gender));
        }
        for (const tier of TIERS) {
          for (const gender of GENDERS) {
            // Each replay salt drills other vocabulary words, with their own Hebrew
            for (let salt = 0; salt < mission.vocabulary.length; salt++) {
              getExercisesForMission(mission, tier, gender, salt).forEach((step) =>
                getStepHebrew(step).forEach((text) => corpus.add(text)),
              );
            }
          }
        }
      }
    }
  }
}

/** The unit a lesson belongs to, from its mission id (g1-u3-m2 → 3). */
const unitOfLessonId = (lessonId: string): number => Number(/-u(\d+)-/.exec(lessonId)?.[1] ?? 0);

function addLessons(corpus: CorpusBuilder, scope: UnitScope | null = null): void {
  for (const gradeId of HEBREW_AUDIO_GRADES) {
    const pack = ALL_LESSON_PACKS[gradeIdToNumber(gradeId)] ?? {};
    // The Boss recap is built at run time; its fixed intro is read aloud, the rest comes from the lessons
    if (!scope) {
      const bossRecap = buildBossRecap(Object.values(pack).slice(0, 1));
      addHebrew(corpus, bossRecap?.titleHe);
      addHebrew(corpus, bossRecap?.ideaHe);
    }
    for (const [lessonId, lesson] of Object.entries(pack)) {
      if (!isInScope(scope, gradeId, unitOfLessonId(lessonId))) continue;
      [lesson.titleHe, lesson.ideaHe, lesson.tipHe, lesson.quickTry?.promptHe, lesson.quickTry?.explainHe].forEach(
        (text) => addHebrew(corpus, text),
      );
      [lesson.quickTry?.correct, lesson.quickTry?.wrong].forEach((text) => addHebrew(corpus, text));
      lesson.examples.forEach((example) => addHebrew(corpus, example.he));
    }
  }
}

function addExamBanks(corpus: CorpusBuilder, scope: UnitScope | null = null): void {
  for (const gradeId of HEBREW_AUDIO_GRADES) {
    const bank = ALL_EXAM_BANKS[gradeIdToNumber(gradeId)] ?? {};
    for (const [unitNumber, unitBank] of Object.entries(bank)) {
      if (!isInScope(scope, gradeId, Number(unitNumber))) continue;
      for (const tier of TIERS) {
        for (const gender of GENDERS) {
          for (const skill of EXAM_SKILLS) {
            for (const pool of ['practice', 'mock'] as const) {
              buildBankSteps(unitBank, {
                gradeId,
                unitNumber: Number(unitNumber),
                skill,
                pool,
                tier,
                gender,
                salt: 0,
                badgeLabelHe: '',
              }).forEach((step) => getStepHebrew(step).forEach((text) => corpus.add(text)));
            }
          }
        }
      }
    }
  }
}

const SPEECH_ERRORS: SpeechErrorKind[] = ['unsupported', 'not-allowed', 'no-speech'];

/** The runners' fixed feedback lines (text with the learner's name goes to the online voice). */
function addFixedFeedback(corpus: CorpusBuilder): void {
  for (const gender of GENDERS) {
    corpus.add(getSentenceOrderWrongHe(gender));
    corpus.add(getVoiceSkippedHe(gender));
    corpus.add(getWordBuildWrongHe(gender));
    SPEECH_ERRORS.forEach((kind) => corpus.add(getSpeechErrorTextHe(kind, gender)));
    Object.values(getReadGateCopy(gender)).forEach((text) => corpus.add(text));
    corpus.add(getHebrewCopy(gender, '').stickersLockedTitle);
    corpus.add(getHebrewCopy(gender, '').stickersLockedBody);
  }
  corpus.add(NON_READER_RESULT_HE);
  // The home card of a newly released content pack (one unit in every grade)
  // A pack's access is set when it ships, so both the free and the Pro card are voiced
  for (const pack of Object.values(CONTENT_PACKS)) {
    GENDERS.forEach((gender) => {
      corpus.add(getNewPackCopy(pack, PACK_UNIT_COUNT, gender).spokenHe);
      corpus.add(getNewPackCopy(pack, PACK_UNIT_COUNT, gender, true).spokenHe);
    });
  }
  // The parents' info at a Pro part, and the Pro week's home lines
  [PARENT_INFO_SPOKEN_HE, PRO_WEEK_ON_SPOKEN_HE, PRO_WEEK_ENDED_SPOKEN_HE, STREAK_REWARD_SPOKEN_HE, COMEBACK_SPOKEN_HE, REMINDER_ASK_COPY.spokenHe, APP_SHARE_CARD_SPOKEN_HE, TOMORROW_CHEST_SPOKEN_HE, WELCOME_BACK_SPOKEN_HE].forEach((line) =>
    corpus.add(line)
  );
  // The voice step's mic intro and kind refusal (onboarding audit step 5)
  MIC_SPOKEN_LINES_HE.forEach((line) => corpus.add(line));
  // The one-time pointers on Play, the shop and the room (onboarding audit step 7)
  POINTER_HINT_SPOKEN_HE.forEach((line) => corpus.add(line));
  // The home card that offers the placement test
  corpus.add(PLACEMENT_OFFER_SPOKEN_HE);
  // Yesterday's uncollected daily-quest diamonds, added on the next day
  corpus.add(QUEST_CARRY_OVER_SPOKEN_HE);
  // "Call a parent" above the sign-up consent box (onboarding audit step 8)
  corpus.add(PARENT_CALLOUT_SPOKEN_HE);
  BLEND_WORDS.forEach((word) => corpus.add(getWordBuiltHe(word.word)));
}

/** The Ministry word decks of grades 1–2 (released or not): their titles and their sessions' Hebrew */
function addWordDecks(corpus: CorpusBuilder): void {
  for (const gradeId of HEBREW_AUDIO_GRADES) {
    addDeckHebrew(corpus, ALL_WORD_DECKS[gradeIdToNumber(gradeId)] ?? []);
  }
}

/** Hebrew clips exist for grades 1–2 only (Feature 47): refuse to build for any other grade. */
function assertYoungGradesOnly(): void {
  const grades = HEBREW_AUDIO_GRADES.map((gradeId) => gradeIdToNumber(gradeId));
  if (grades.some((grade) => grade > 2)) {
    throw new Error('HEBREW_AUDIO_GRADES must hold only grades 1–2: no Hebrew clips for later grades');
  }
}

export function buildHebrewCorpus(isSplittingLines = true): CorpusBuilder {
  assertYoungGradesOnly();
  const corpus = new CorpusBuilder(isHebrewSpeakable, true, isSplittingLines);
  addFixedFeedback(corpus);
  addMissions(corpus);
  addLessons(corpus);
  addExamBanks(corpus);
  addWordDecks(corpus);
  addQuickReviewHebrew(corpus);
  return corpus;
}

/** The lines of one unit alone: its missions, lessons and exam bank. */
export function buildUnitHebrewCorpus(scope: UnitScope): CorpusBuilder {
  const corpus = new CorpusBuilder(isHebrewSpeakable, true);
  addMissions(corpus, scope);
  addLessons(corpus, scope);
  addExamBanks(corpus, scope);
  return corpus;
}

/** The lines every learner meets whatever the unit: feedback, read-gate, pack and Pro cards, word decks. */
export function buildGeneralHebrewCorpus(): CorpusBuilder {
  const corpus = new CorpusBuilder(isHebrewSpeakable, true);
  addFixedFeedback(corpus);
  addWordDecks(corpus);
  addQuickReviewHebrew(corpus);
  for (const gradeId of HEBREW_AUDIO_GRADES) {
    const bossRecap = buildBossRecap(Object.values(ALL_LESSON_PACKS[gradeIdToNumber(gradeId)] ?? {}).slice(0, 1));
    addHebrew(corpus, bossRecap?.titleHe);
    addHebrew(corpus, bossRecap?.ideaHe);
  }
  return corpus;
}
