import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MissionNode } from '../data/curriculum';
import { CURRICULUM_BY_GRADE } from '../test/curriculum';
import { getExercisesForMission } from '../data/missionExercises';
import { GradeId, ProficiencyTier } from '../types/learner';
import { TIER_FIXTURE_MISSION } from '../data/testing/tierFixture';
import { answerCorrectly, answerWrongly } from '../test/drillAnswers';
import { TEST_THEME } from '../test/fixtures';
import { MissionRunner } from './MissionRunner';
import type { VictoryNextStep } from '../data/victoryNextStep';
import { getMissionMissedWords } from '../data/missedWords';

const firstMission = (gradeId: GradeId): MissionNode => CURRICULUM_BY_GRADE[gradeId].units[0].missions[0];

function renderRunner(
  mission: MissionNode,
  tier: ProficiencyTier = 'challenger',
  getNextStep?: (starsEarned: number) => VictoryNextStep,
  getSurpriseDiamonds?: (isFullReward: boolean) => number
) {
  const handlers = { onCompleteMission: vi.fn(), onClose: vi.fn(), onChangeTier: vi.fn() };
  render(
    <MissionRunner
      mission={mission}
      tier={tier}
      gender="girl"
      learnerName="נועה"
      theme={TEST_THEME}
      onSpeakEnglish={() => {}}
      isTierChosen
      // A replay: no mini-lesson first
      previousStars={1}
      startXp={0}
      startLevel={1}
      getNextStep={getNextStep}
      getSurpriseDiamonds={getSurpriseDiamonds}
      {...handlers}
    />
  );
  return handlers;
}

async function playToVictory(user: ReturnType<typeof userEvent.setup>, mission: MissionNode) {
  for (const step of getExercisesForMission(mission, 'challenger', 'girl', 0)) {
    await answerCorrectly(user, step);
    await user.click(screen.getByRole('button', { name: /לשלב הבא|סיום משימה/ }));
  }
}

describe('MissionRunner', () => {
  beforeEach(() => {
    // The per-attempt shuffle salt comes from Math.random: 0 makes it match getExercisesForMission(..., 0)
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(['grade-1', 'grade-3'] as const)('plays a %s mission through to 3 stars', async (gradeId) => {
    const user = userEvent.setup();
    const mission = firstMission(gradeId);
    const steps = getExercisesForMission(mission, 'challenger', 'girl', 0);
    const { onCompleteMission } = renderRunner(mission);

    for (const step of steps) {
      await answerCorrectly(user, step);
      expect(screen.getByRole('alert')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /לשלב הבא|סיום משימה/ }));
    }
    await user.click(await screen.findByRole('button', { name: /איסוף פרסים/ }));

    expect(onCompleteMission).toHaveBeenCalledTimes(1);
    expect(onCompleteMission).toHaveBeenCalledWith(
      expect.objectContaining({ missionId: mission.id, starsEarned: 3, isVoiceSkipped: true, missedWords: [] })
    );
  });

  it("a grade 1–3 learner's very first run: the letter cards, then three steps, to a real win", async () => {
    const user = userEvent.setup();
    const mission = firstMission('grade-1');
    const onCompleteMission = vi.fn();
    render(
      <MissionRunner
        mission={mission}
        tier="explorer"
        gender="girl"
        learnerName="נועה"
        theme={TEST_THEME}
        onSpeakEnglish={() => {}}
        isTierChosen
        isFirstRun
        previousStars={0}
        startXp={0}
        startLevel={1}
        onCompleteMission={onCompleteMission}
        onClose={vi.fn()}
        onChangeTier={vi.fn()}
      />
    );
    // The lesson opens on the letter cards: one card, no idea card first
    expect(await screen.findByRole('img', { name: 'כרטיס 1 מתוך 1' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /יאללה לתרגול/ }));

    const steps = getExercisesForMission(mission, 'explorer', 'girl', 0).slice(0, 3);
    for (const [idx, step] of steps.entries()) {
      await answerCorrectly(user, step);
      const isLast = idx === steps.length - 1;
      await user.click(screen.getByRole('button', { name: isLast ? /סיום משימה/ : /לשלב הבא/ }));
    }
    await user.click(await screen.findByRole('button', { name: /איסוף פרסים/ }));

    expect(onCompleteMission).toHaveBeenCalledWith(
      // Nothing was said aloud, so no voice-word credit
      expect.objectContaining({ missionId: mission.id, starsEarned: 3, isVoiceSkipped: true })
    );
  });

  it('a mission with a missed first try finishes with fewer than 3 stars', async () => {
    const user = userEvent.setup();
    const mission = firstMission('grade-1');
    const steps = getExercisesForMission(mission, 'challenger', 'girl', 0);
    const { onCompleteMission } = renderRunner(mission);

    await answerWrongly(user, steps[0]);
    await user.click(screen.getByRole('button', { name: 'נסי שוב' }));
    for (const [index, step] of steps.entries()) {
      await answerCorrectly(user, step);
      await user.click(screen.getByRole('button', { name: index === steps.length - 1 ? /סיום משימה/ : /לשלב הבא/ }));
    }
    await user.click(await screen.findByRole('button', { name: /איסוף פרסים/ }));

    const [result] = onCompleteMission.mock.calls[0] as [{ starsEarned: number; missedWords: unknown }];
    expect(result.starsEarned).toBeLessThan(3);
    // The words of the missed step wait for the 1-minute review
    expect(result.missedWords).toEqual(getMissionMissedWords(mission.vocabulary, [steps[0]]));
  });

  it('a wrong answer shows the try-again sheet, and the step can be answered again', async () => {
    const user = userEvent.setup();
    const mission = firstMission('grade-1');
    const [step] = getExercisesForMission(mission, 'challenger', 'girl', 0);
    renderRunner(mission);

    await answerWrongly(user, step);
    expect(screen.getByRole('alert')).toHaveTextContent('לא נכון.');
    await user.click(screen.getByRole('button', { name: 'נסי שוב' }));
    await answerCorrectly(user, step);

    expect(screen.getByRole('alert')).toHaveTextContent('נכון!');
    expect(screen.getByRole('button', { name: 'לשלב הבא' })).toBeInTheDocument();
  });

  it('Master: the comma is a chip, and it has to be in the right place', async () => {
    const user = userEvent.setup();
    const tiers = TIER_FIXTURE_MISSION.drillSeed!.tiers!;
    const mission: MissionNode = {
      ...TIER_FIXTURE_MISSION,
      drillSeed: {
        ...TIER_FIXTURE_MISSION.drillSeed!,
        tiers: { ...tiers, master: { ...tiers.master, sentenceEn: 'If it rains, we stay at home.' } },
      },
    };
    const [spell, sentence] = getExercisesForMission(mission, 'master', 'girl', 0);
    renderRunner(mission, 'master');

    await answerCorrectly(user, spell);
    await user.click(screen.getByRole('button', { name: /לשלב הבא/ }));

    // The right words without the comma are not enough
    const bank = () => within(screen.getByLabelText('בנק המילים'));
    for (const word of ['If', 'it', 'rains', 'we', 'stay', 'at', 'home']) {
      await user.click(bank().getByRole('button', { name: new RegExp(`^${word}$`) }));
    }
    await user.click(screen.getByRole('button', { name: /בדיקת משפט/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('לא נכון.');
    await user.click(screen.getByRole('button', { name: 'נסי שוב' }));

    // Cleared and built again with the comma after "rains"
    await user.click(screen.getByRole('button', { name: /איפוס/ }));
    await answerCorrectly(user, sentence);
    expect(screen.getByRole('alert')).toHaveTextContent('נכון!');
  });

  it('Challenger: the Hebrew sentence hint opens itself after the first wrong answer', async () => {
    const user = userEvent.setup();
    const mission = firstMission('grade-3');
    const [step] = getExercisesForMission(mission, 'challenger', 'girl', 0);
    renderRunner(mission);
    expect(step.hintAfterWrongHe).toBeTruthy();
    expect(screen.queryByRole('note', { name: 'רמז' })).not.toBeInTheDocument();

    await answerWrongly(user, step);
    await user.click(screen.getByRole('button', { name: 'נסי שוב' }));

    expect(screen.getByRole('note', { name: 'רמז' })).toHaveTextContent((step.hintAfterWrongHe ?? '').replace('💡 ', ''));
  });

  it('leaves the mission from the exit button and with Escape', async () => {
    const user = userEvent.setup();
    const { onClose, onCompleteMission } = renderRunner(firstMission('grade-1'));

    await user.click(screen.getByRole('button', { name: 'יציאה מהמשימה' }));
    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onCompleteMission).not.toHaveBeenCalled();
  });

  describe('victory next step', () => {
    it('offers the next mission as the main button and hands it over with the result', async () => {
      const user = userEvent.setup();
      const mission = firstMission('grade-1');
      const nextMission = CURRICULUM_BY_GRADE['grade-1'].units[0].missions[1];
      const getNextStep = vi.fn(() => ({ kind: 'next', mission: nextMission, isReplay: false }) as const);
      const { onCompleteMission } = renderRunner(mission, 'challenger', getNextStep);

      await playToVictory(user, mission);
      await user.click(await screen.findByRole('button', { name: /למשימה הבאה/ }));

      expect(getNextStep).toHaveBeenCalledWith(3);
      expect(onCompleteMission).toHaveBeenCalledWith(
        expect.objectContaining({ missionId: mission.id, starsEarned: 3 }),
        nextMission
      );
    });

    it('collecting rewards still goes home without a next mission', async () => {
      const user = userEvent.setup();
      const mission = firstMission('grade-1');
      const nextMission = CURRICULUM_BY_GRADE['grade-1'].units[0].missions[1];
      const { onCompleteMission } = renderRunner(mission, 'challenger', () => ({
        kind: 'next',
        mission: nextMission,
        isReplay: false,
      }));

      await playToVictory(user, mission);
      await user.click(await screen.findByRole('button', { name: /איסוף פרסים/ }));

      expect(onCompleteMission).toHaveBeenCalledWith(expect.objectContaining({ missionId: mission.id }));
    });

    it('after the daily goal it closes the day kindly, with no next-mission button', async () => {
      const user = userEvent.setup();
      const mission = firstMission('grade-1');
      renderRunner(mission, 'challenger', () => ({ kind: 'rest', tomorrow: null }));

      await playToVictory(user, mission);

      expect(await screen.findByText(/סיימת את היעד של היום/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /למשימה הבאה/ })).not.toBeInTheDocument();
    });

    it("after the daily goal it names tomorrow's mission and its story", async () => {
      const user = userEvent.setup();
      const mission = firstMission('grade-1');
      const tomorrow = { ...mission, id: 'tomorrow', unitNumber: 2, missionNumber: 3, titleHe: 'מסיבת האותיות', storyHookHe: 'כל האותיות הגיעו למסיבה!' };
      renderRunner(mission, 'challenger', () => ({ kind: 'rest', tomorrow }));

      await playToVictory(user, mission);

      expect(await screen.findByText(/מחר: משימה 2\.3 · מסיבת האותיות/)).toBeInTheDocument();
      expect(screen.getByText('כל האותיות הגיעו למסיבה!')).toBeInTheDocument();
    });
  });

  it('shows an earned surprise and hands its diamonds over with the result', async () => {
    const user = userEvent.setup();
    const mission = firstMission('grade-1');
    const getSurpriseDiamonds = vi.fn(() => 20);
    const { onCompleteMission } = renderRunner(mission, 'challenger', undefined, getSurpriseDiamonds);

    await playToVictory(user, mission);

    expect(await screen.findByText(/הפתעה! עוד/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /איסוף פרסים/ }));
    expect(onCompleteMission).toHaveBeenCalledWith(expect.objectContaining({ surpriseDiamonds: 20 }));
  });
});
