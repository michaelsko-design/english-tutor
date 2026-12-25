import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getExercisesForMission } from '../data/missionExercises';
import { CURRICULUM_BY_GRADE } from '../test/curriculum';
import { answerCorrectly } from '../test/drillAnswers';
import { TEST_THEME } from '../test/fixtures';
import type { ProficiencyTier } from '../types/learner';
import { setArtLoaderForTests } from '../utils/artStatus';
import { MissionRunner } from './MissionRunner';

vi.mock('../services/analytics', () => ({ trackEvent: vi.fn() }));

/** Challenger reads about Dana's parrot (the one drawn), Explorer about Ben's hamster */
const MISSION = CURRICULUM_BY_GRADE['grade-5'].units.flatMap((unit) => unit.missions).find((m) => m.id === 'g5-u1-m2')!;
const PICTURE = '/art/stories/g5-u1-m2.webp';

/** Every picture file "exists"; returns the ones asked for */
function recordLoadedArt(): string[] {
  const requested: string[] = [];
  setArtLoaderForTests((src, onDone) => {
    requested.push(src);
    onDone(true);
  });
  return requested;
}

/** Plays the mission up to its story step */
async function openStoryStep(tier: ProficiencyTier): Promise<void> {
  const user = userEvent.setup();
  render(
    <MissionRunner
      mission={MISSION}
      tier={tier}
      gender="girl"
      learnerName="נועה"
      theme={TEST_THEME}
      onSpeakEnglish={() => {}}
      isTierChosen
      previousStars={1}
      startXp={0}
      startLevel={1}
      onCompleteMission={vi.fn()}
      onLeaveVictory={vi.fn()}
      onClose={vi.fn()}
      onChangeTier={vi.fn()}
    />
  );
  const steps = getExercisesForMission(MISSION, tier, 'girl', 0);
  const storyIdx = steps.findIndex((step) => step.type === 'story-unseen');
  for (const step of steps.slice(0, storyIdx)) {
    await answerCorrectly(user, step);
    await user.click(screen.getByRole('button', { name: /לשלב הבא/ }));
  }
  expect(screen.getByRole('button', { name: /קראתי, לשאלה/ })).toBeInTheDocument();
}

const findPicture = () => document.querySelector(`img[src="${PICTURE}"]`);

describe('the story step picture', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    // The per-attempt shuffle salt: 0 makes the steps match getExercisesForMission(..., 0)
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    setArtLoaderForTests(null);
    vi.restoreAllMocks();
  });

  it('is loaded ahead and shown on Challenger, whose story it was drawn for', async () => {
    const requested = recordLoadedArt();
    await openStoryStep('challenger');
    expect(requested).toContain(PICTURE);
    expect(findPicture()).toBeInTheDocument();
  });

  it.each(['explorer', 'master'] as const)('is neither loaded nor shown on %s, which has its own story', async (tier) => {
    const requested = recordLoadedArt();
    await openStoryStep(tier);
    expect(requested).not.toContain(PICTURE);
    expect(findPicture()).toBeNull();
  });
});
