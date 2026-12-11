import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HebrewAudioContext } from '../../data/hebrewAudio';
import { QUEST_CARRY_OVER_SPOKEN_HE } from '../../data/questCarryOver';
import { TEST_THEME } from '../../test/fixtures';
import { inflectHebrew } from '../../utils/hebrewGender';
import { QuestCarryOverToast } from './QuestCarryOverToast';

describe('QuestCarryOverToast', () => {
  it('shows nothing when nothing was carried over', () => {
    render(<QuestCarryOverToast diamonds={0} theme={TEST_THEME} onClose={() => undefined} />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it("says how many of yesterday's diamonds were added, and closes", async () => {
    const onClose = vi.fn();
    render(<QuestCarryOverToast diamonds={35} theme={TEST_THEME} onClose={onClose} />);

    expect(screen.getByRole('status')).toHaveTextContent('+35');
    expect(screen.getByRole('status')).toHaveTextContent(QUEST_CARRY_OVER_SPOKEN_HE);
    await userEvent.setup().click(screen.getByRole('button', { name: 'סגירה' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('offers the read-aloud for grades 1–2', () => {
    render(
      <HebrewAudioContext.Provider value>
        <QuestCarryOverToast diamonds={20} theme={TEST_THEME} onClose={() => undefined} />
      </HebrewAudioContext.Provider>
    );
    expect(screen.getByRole('button', { name: 'הקשבה' })).toBeInTheDocument();
  });

  it('speaks the same line to a girl and a boy', () => {
    expect(inflectHebrew(QUEST_CARRY_OVER_SPOKEN_HE, 'boy')).toBe(QUEST_CARRY_OVER_SPOKEN_HE);
  });
});
