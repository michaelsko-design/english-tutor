import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveTheme } from '../themes/themeRegistry';
import { PARENT_CALLOUT_SPOKEN_HE, PARENT_CALLOUT_TITLE_HE } from '../data/parentCallout';
import { EMPTY_LEARNER_BASICS, LearnerBasicsForm } from './LearnerBasicsForm';

const speakHebrew = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock('../services/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/tts')>()),
  speakHebrew,
}));

const theme = resolveTheme('cozy-studio');

function setup() {
  render(<LearnerBasicsForm theme={theme} initial={EMPTY_LEARNER_BASICS} submitLabel="המשך" onSubmit={vi.fn()} />);
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

describe('LearnerBasicsForm: "call a parent" above the consent box (onboarding audit step 8)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    speakHebrew.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('tells a child to call a parent before any grade is picked, right above the box', () => {
    setup();
    const callout = screen.getByText(PARENT_CALLOUT_TITLE_HE.replace(' ✋', ''), { exact: false });
    const box = screen.getByRole('checkbox');
    expect(callout.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('leaves the box itself and its parent wording unchanged', () => {
    setup();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByText(/אני הורה או אפוטרופוס\/ית/)).toBeInTheDocument();
  });

  it('is gone from grade 8, where the learner agrees', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'כיתה ח׳' }));
    expect(screen.queryByText('קוראים להורה', { exact: false })).not.toBeInTheDocument();
  });

  it('reads itself aloud once grade 1 is picked, with a 🔊 to hear it again', async () => {
    const user = setup();
    expect(screen.queryByRole('button', { name: 'הקשבה להורה' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'כיתה א׳' }));
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(speakHebrew).toHaveBeenCalledWith(PARENT_CALLOUT_SPOKEN_HE);
    expect(screen.getByRole('button', { name: 'הקשבה להורה' })).toBeInTheDocument();
  });

  it('stays silent for grade 3', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'כיתה ג׳' }));
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(speakHebrew).not.toHaveBeenCalled();
    expect(screen.getByText('קוראים להורה', { exact: false })).toBeInTheDocument();
  });
});
