import React, { useState } from 'react';
import { Share2 } from 'lucide-react';
import { APP_SHARE_CARD_BODY_HE, APP_SHARE_MENU_LABEL_HE, APP_SHARE_TITLE_HE, buildAppShareMessageHe, buildAppShareUrl } from '../../data/appShare';
import { trackEvent } from '../../services/analytics';
import type { ThemeDefinition } from '../../themes/themeRegistry';
import type { LearnerGender } from '../../types/learner';
import { AppShareActions } from '../AppShareActions';
import { ExamModalShell } from '../examPrep/ExamModalShell';

interface HudShareButtonProps {
  gender: LearnerGender;
  theme: ThemeDefinition;
  className: string;
}

/**
 * The top bar's small "share the app" button (data/appShare.ts). One tap opens the device's share sheet; where
 * there is none (most desktops) or it fails, a small sheet offers WhatsApp and copying the link instead.
 */
export const HudShareButton: React.FC<HudShareButtonProps> = ({ gender, theme, className }) => {
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const handleClick = async () => {
    if (typeof navigator.share !== 'function') {
      setIsSheetOpen(true);
      return;
    }
    trackEvent('app_share_hud');
    try {
      await navigator.share({ title: APP_SHARE_TITLE_HE, text: buildAppShareMessageHe(gender, buildAppShareUrl(window.location.origin)) });
    } catch (error) {
      // Closing the share sheet is not an error; anything else falls back to the sheet with WhatsApp and copy
      if ((error as DOMException)?.name !== 'AbortError') setIsSheetOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={className}
        aria-label={APP_SHARE_MENU_LABEL_HE}
        title={APP_SHARE_MENU_LABEL_HE}
      >
        <Share2 className="w-4 h-4" aria-hidden="true" />
      </button>
      {isSheetOpen && (
        <ExamModalShell
          theme={theme}
          labelHe={APP_SHARE_MENU_LABEL_HE}
          onClose={() => setIsSheetOpen(false)}
          maxWidthClass="max-w-sm"
          header={<h2 className="font-extrabold text-base">📣 {APP_SHARE_MENU_LABEL_HE}</h2>}
        >
          <div className="p-3.5 space-y-2">
            <p className={`text-sm font-bold ${theme.mutedTextClass}`}>{APP_SHARE_CARD_BODY_HE}</p>
            <AppShareActions gender={gender} place="hud" theme={theme} />
          </div>
        </ExamModalShell>
      )}
    </>
  );
};
