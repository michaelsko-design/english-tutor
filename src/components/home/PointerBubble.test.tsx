import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TEST_THEME } from '../../test/fixtures';
import { HebrewAudioContext } from '../../data/hebrewAudio';
import { PointerBubble } from './PointerBubble';


const theme = TEST_THEME;

describe('PointerBubble', () => {
  it('shows the line with an arrow toward what it points at', () => {
    render(<PointerBubble textHe="לוחצים כאן ומשחקים!" side="above" theme={theme} onClose={vi.fn()} />);
    const bubble = screen.getByRole('status');
    expect(bubble).toHaveTextContent('לוחצים כאן ומשחקים!');
    expect(bubble).toHaveAttribute('data-points', 'down');
  });

  it('points up when it sits below its target', () => {
    render(<PointerBubble textHe="יש לכם יהלומים! כאן החנות" side="below" theme={theme} onClose={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveAttribute('data-points', 'up');
  });

  it('closes with its own button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<PointerBubble textHe="לוחצים כאן ומשחקים!" side="above" theme={theme} onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'סגירת הרמז' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('offers the 🔊 replay only to learners who hear Hebrew (grades 1–2)', () => {
    const { rerender } = render(
      <HebrewAudioContext.Provider value={false}>
        <PointerBubble textHe="לוחצים כאן ומשחקים!" side="above" theme={theme} onClose={vi.fn()} />
      </HebrewAudioContext.Provider>
    );
    expect(screen.queryByRole('button', { name: 'הקשבה' })).toBeNull();
    rerender(
      <HebrewAudioContext.Provider value>
        <PointerBubble textHe="לוחצים כאן ומשחקים!" side="above" theme={theme} onClose={vi.fn()} />
      </HebrewAudioContext.Provider>
    );
    expect(screen.getByRole('button', { name: 'הקשבה' })).toBeInTheDocument();
  });
});
