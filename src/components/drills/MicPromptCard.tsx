import React, { useEffect } from 'react';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { useAutoSpeakHebrew } from '../../hooks/useAutoSpeakHebrew';
import {
  MIC_BLOCKED_HE,
  MIC_BLOCKED_PARENT_HE,
  MIC_BLOCKED_RETRY_HE,
  MIC_BLOCKED_SKIP_HE,
  MIC_INTRO_BUTTON_HE,
  MIC_INTRO_HE,
} from '../../data/micPrompt';

interface MicPromptCardProps {
  kind: 'intro' | 'blocked';
  theme: ThemeDefinition;
  /** Opens the mic (the browser asks now, or asks again) */
  onStartListening: () => void;
  /** A refused mic: move on without speaking */
  onSkipBlocked: () => void;
  /** The refusal card appeared (a refusal now, or the site already blocks the mic) */
  onBlockedShown?: () => void;
}

const CARD_CLASS = 'w-full max-w-md rounded-3xl border-2 border-current/15 p-4 sm:p-5 text-center space-y-3';
const BIG_BUTTON_CLASS = 'min-h-14 w-full px-5 rounded-2xl text-base md:text-lg font-extrabold';

/**
 * In place of the voice step's mic button (onboarding audit step 5): the friendly card before the
 * browser's mic question, or the kind card after a refusal. Grades 1–2 hear the intro with the step's
 * opening (MissionRunner) and the refusal line when it appears.
 */
export const MicPromptCard: React.FC<MicPromptCardProps> = ({ kind, theme, onStartListening, onSkipBlocked, onBlockedShown }) => {
  const isBlocked = kind === 'blocked';
  useAutoSpeakHebrew(MIC_BLOCKED_HE, isBlocked);
  useEffect(() => {
    if (isBlocked) onBlockedShown?.();
    // Once each time the refusal card appears, not on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBlocked]);

  if (!isBlocked) {
    return (
      <div className={`${CARD_CLASS} ${theme.cardBgClass}`} role="status">
        <p className="text-base md:text-lg font-extrabold leading-snug">{MIC_INTRO_HE}</p>
        <button type="button" onClick={onStartListening} className={`${BIG_BUTTON_CLASS} ${theme.primaryBtnClass}`}>
          {MIC_INTRO_BUTTON_HE}
        </button>
      </div>
    );
  }

  return (
    <div className={`${CARD_CLASS} ${theme.cardBgClass}`} role="status">
      <p className="text-base md:text-lg font-extrabold leading-snug">{MIC_BLOCKED_HE}</p>
      <button type="button" onClick={onSkipBlocked} className={`${BIG_BUTTON_CLASS} ${theme.primaryBtnClass}`}>
        {MIC_BLOCKED_SKIP_HE}
      </button>
      <button type="button" onClick={onStartListening} className={`min-h-11 px-4 rounded-xl text-sm font-bold ${theme.secondaryBtnClass}`}>
        {MIC_BLOCKED_RETRY_HE}
      </button>
      <p className={`text-xs ${theme.mutedTextClass}`}>{MIC_BLOCKED_PARENT_HE}</p>
    </div>
  );
};
