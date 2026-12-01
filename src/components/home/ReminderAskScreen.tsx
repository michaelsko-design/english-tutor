import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { LearnerProfile } from '../../types/learner';
import type { ThemeDefinition } from '../../themes/themeRegistry';
import type { ReminderAskScreenSource } from '../../services/push/reminderOptIn';
import { useDialog } from '../../hooks/useDialog';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { useReminderAskFlow } from '../../hooks/useReminderAskFlow';
import { Companion } from '../companion/Companion';
import { ReminderAskBody } from './ReminderAskBody';

interface ReminderAskScreenProps {
  profile: LearnerProfile;
  theme: ThemeDefinition;
  source: ReminderAskScreenSource;
  onUpdateProfile: (updated: LearnerProfile) => void;
  onClose: () => void;
}

/**
 * The full-screen ask for the daily reminder: over the home screen after a mission (asks 2 and 3,
 * data/reminderAsk.ts), and on the first open of the iPhone Home Screen app. (Ask 1 is part of the
 * first-win celebration, FirstWinScreen.) For a child: a title, one line on why it helps, and two
 * buttons. The browser's own prompt only comes after "yes", never on its own, and the yes button then
 * says to tap "Allow". Every way out counts as one ask; X, Escape and the backdrop count as "not now".
 * Closes by itself where there is nothing to ask (hooks/useReminderAskFlow.ts).
 */
export const ReminderAskScreen: React.FC<ReminderAskScreenProps> = ({ profile, theme, source, onUpdateProfile, onClose }) => {
  const panelRef = useRef<HTMLElement>(null);
  const isReducedMotion = usePrefersReducedMotion();
  const flow = useReminderAskFlow({ profile, source, onUpdateProfile, onFinished: onClose });
  const { view } = flow;
  const dismiss = () => flow.finish(view === 'ask');

  useDialog(panelRef, { onClose: dismiss });

  useEffect(() => {
    if (view === 'unavailable') onClose();
    // Closes once, when it turns out there is nothing to ask
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  if (view === 'checking' || view === 'unavailable') return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6" role="presentation">
      <div className="absolute inset-0 bg-black/60" onClick={dismiss} aria-hidden="true" />
      <section
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reminder-ask-title"
        className={`relative w-full max-w-md max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl p-5 sm:p-6 space-y-4 text-center outline-none ${
          theme.cardBgClass
        } ${isReducedMotion ? '' : 'animate-sheet-up'}`}
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label="סגירה"
          className="absolute top-2 left-2 min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/10"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
        <div className="flex justify-center">
          <Companion theme={theme} pose={view === 'blocked' ? 'think' : 'cheer'} size={112} />
        </div>
        <ReminderAskBody flow={flow} profile={profile} theme={theme} titleId="reminder-ask-title" />
      </section>
    </div>,
    document.body
  );
};
