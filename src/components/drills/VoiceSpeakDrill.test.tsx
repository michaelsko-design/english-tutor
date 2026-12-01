import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TEST_THEME } from '../../test/fixtures';
import { VoiceSpeakDrill } from './VoiceSpeakDrill';
import { HebrewAudioContext } from '../../data/hebrewAudio';

function renderDrill(props: Partial<React.ComponentProps<typeof VoiceSpeakDrill>> = {}) {
  render(
    <VoiceSpeakDrill
      targetEn="My brother feeds the fish."
      targetHe="אחי מאכיל את הדגים."
      speechEval={null}
      isListening={false}
      isCompleted={false}
      gender="girl"
      theme={TEST_THEME}
      onSpeakEnglish={vi.fn()}
      onStartListening={vi.fn()}
      onSkip={vi.fn()}
      {...props}
    />
  );
}

describe('VoiceSpeakDrill say-it-from-memory (Master)', () => {
  it('shows the sentence normally', () => {
    renderDrill();
    expect(screen.getByRole('button', { name: 'brother' })).toBeInTheDocument();
    expect(screen.queryByTestId('hidden-sentence')).not.toBeInTheDocument();
  });

  it('hides the sentence and its translation until the learner asks to see it', async () => {
    renderDrill({ hideText: true });
    expect(screen.getByTestId('hidden-sentence')).toBeInTheDocument();
    expect(screen.queryByText('brother')).not.toBeInTheDocument();
    expect(screen.queryByText('אחי מאכיל את הדגים.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /slow|איטי/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /הצגת המשפט/ }));
    expect(screen.getByRole('button', { name: 'brother' })).toBeInTheDocument();
    expect(screen.queryByTestId('hidden-sentence')).not.toBeInTheDocument();
  });

  it('shows the sentence once an attempt was scored or the step is done', () => {
    renderDrill({ hideText: true, isCompleted: true });
    expect(screen.queryByTestId('hidden-sentence')).not.toBeInTheDocument();
  });
});

describe('VoiceSpeakDrill Hebrew line', () => {
  const renderForYoungGrade = (props: Partial<React.ComponentProps<typeof VoiceSpeakDrill>>) =>
    render(
      <HebrewAudioContext.Provider value>
        <VoiceSpeakDrill
          targetEn="My brother feeds the fish."
          targetHe="אחי מאכיל את הדגים."
          speechEval={null}
          isListening={false}
          isCompleted={false}
          gender="girl"
          theme={TEST_THEME}
          onSpeakEnglish={vi.fn()}
          onStartListening={vi.fn()}
          onSkip={vi.fn()}
          {...props}
        />
      </HebrewAudioContext.Provider>
    );

  it('reads the translation aloud where it has a clip', () => {
    renderForYoungGrade({ canHearTargetHe: true });
    expect(screen.getByRole('button', { name: 'הקשבה לתרגום' })).toBeInTheDocument();
  });

  it('has no 🔊 for a line without a clip (the room)', () => {
    renderForYoungGrade({});
    expect(screen.queryByRole('button', { name: 'הקשבה לתרגום' })).not.toBeInTheDocument();
  });
});

describe('VoiceSpeakDrill mic intro and kind refusal (onboarding step 5)', () => {
  it('before the browser asks: a friendly card whose button opens the mic', async () => {
    const onStartListening = vi.fn();
    renderDrill({ micState: 'intro', onStartListening });
    expect(screen.getByText(/עכשיו נדבר באנגלית/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'לחצי ודברי' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /בואו נדבר/ }));
    expect(onStartListening).toHaveBeenCalledTimes(1);
  });

  it('a refused mic: a kind line, a big skip button and a quiet retry, no quiet-place link', async () => {
    const onSkipBlocked = vi.fn();
    const onStartListening = vi.fn();
    renderDrill({ micState: 'blocked', onSkipBlocked, onStartListening });
    expect(screen.getByText(/המיקרופון כבוי, וזה בסדר/)).toBeInTheDocument();
    expect(screen.queryByText(/מקום שקט/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /נדבר בפעם הבאה/ }));
    expect(onSkipBlocked).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: /לנסות שוב/ }));
    expect(onStartListening).toHaveBeenCalledTimes(1);
  });

  it('keeps the plain mic when the browser already said yes', () => {
    renderDrill({ micState: 'ready' });
    expect(screen.getByRole('button', { name: 'לחצי ודברי' })).toBeInTheDocument();
    expect(screen.queryByText(/עכשיו נדבר באנגלית/)).not.toBeInTheDocument();
  });
});
