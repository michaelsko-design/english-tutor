import React from 'react';
import { Bell } from 'lucide-react';
import type { LearnerProfile } from '../../types/learner';
import type { ThemeDefinition } from '../../themes/themeRegistry';
import type { ReminderAskFlow } from '../../hooks/useReminderAskFlow';
import { REMINDER_ASK_COPY as copy } from '../../data/reminderAskCopy';
import { HebrewAudioContext, playsHebrewAloud } from '../../data/hebrewAudio';
import { HebrewSpeakButton } from '../drills/HebrewSpeakButton';
import { IosInstallGuide } from '../push/IosInstallGuide';
import { Button } from '../ui/Button';

interface ReminderAskBodyProps {
  flow: ReminderAskFlow;
  profile: LearnerProfile;
  theme: ThemeDefinition;
  titleId: string;
  /** Inside the first-win celebration: a smaller title and benefit line, so it all fits a phone */
  isInline?: boolean;
}

/**
 * The daily-reminder ask itself: the title (read aloud for grades 1–2), one line on why it helps, and
 * the buttons for where the ask stands. Shown in the full-screen ask (ReminderAskScreen) and inside
 * the first-win celebration. Renders nothing while checking or when there is nothing to ask.
 */
export const ReminderAskBody: React.FC<ReminderAskBodyProps> = ({ flow, profile, theme, titleId, isInline = false }) => {
  const { view, isBusy, errorHe, enable, finish } = flow;
  if (view === 'checking' || view === 'unavailable') return null;

  return (
    <>
      <div className="flex items-center justify-center gap-1.5">
        <h2 id={titleId} className={`${isInline ? 'text-lg' : 'text-xl'} font-extrabold flex items-center gap-1.5`}>
          <Bell className="w-5 h-5" aria-hidden="true" />
          {view === 'done' ? copy.doneHe : copy.titleHe}
        </h2>
        {view !== 'done' && (
          <HebrewAudioContext.Provider value={playsHebrewAloud(profile)}>
            <HebrewSpeakButton text={copy.spokenHe} label="הקשבה" />
          </HebrewAudioContext.Provider>
        )}
      </div>

      {(view === 'ask' || view === 'install') && (
        <p className={isInline ? `text-sm font-bold ${theme.mutedTextClass}` : 'text-base font-bold'}>{copy.benefitHe}</p>
      )}

      {view === 'ask' && (
        <>
          {errorHe && (
            <p role="alert" className="text-xs font-bold text-red-600 dark:text-red-400">
              {errorHe}
            </p>
          )}
          <div className="space-y-1">
            <Button theme={theme} size="lg" className="w-full" onClick={() => void enable()} disabled={isBusy}>
              {isBusy ? copy.allowHe : copy.yesHe}
            </Button>
            {/* A small link, but readable and with a full-size tap area (no hidden way out) */}
            <button
              type="button"
              onClick={() => finish(true)}
              disabled={isBusy}
              className="mx-auto block min-h-11 px-4 text-sm font-bold underline underline-offset-4 decoration-current/40 hover:decoration-current disabled:opacity-50"
            >
              {copy.notNowHe}
            </button>
          </div>
        </>
      )}

      {view === 'install' && (
        <>
          <IosInstallGuide theme={theme} title={copy.installTitleHe} />
          <Button theme={theme} size="lg" className="w-full" onClick={() => finish(false)}>
            הבנתי
          </Button>
        </>
      )}

      {view === 'blocked' && (
        <>
          <p role="alert" className="text-xs sm:text-sm font-bold">
            {copy.blockedHe}
          </p>
          <Button theme={theme} size="lg" className="w-full" onClick={() => finish(false)}>
            הבנתי
          </Button>
        </>
      )}

      {view === 'done' && (
        <Button theme={theme} size="lg" className="w-full" onClick={() => finish(false)}>
          ממשיכים
        </Button>
      )}
    </>
  );
};
