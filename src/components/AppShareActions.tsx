import React from 'react';
import { APP_SHARE_TITLE_HE, AppSharePlace, buildAppShareMessageHe, buildAppShareUrl } from '../data/appShare';
import { trackEvent } from '../services/analytics';
import type { AnalyticsEvent } from '../services/analytics/events';
import type { ThemeDefinition } from '../themes/themeRegistry';
import type { LearnerGender } from '../types/learner';
import { ShareTextActions } from './ShareTextActions';

const PLACE_EVENTS: Record<AppSharePlace, AnalyticsEvent> = {
  menu: 'app_share_menu',
  settings: 'app_share_settings',
  card: 'app_share_card',
  hud: 'app_share_hud',
};

interface AppShareActionsProps {
  gender: LearnerGender;
  place: AppSharePlace;
  theme: ThemeDefinition;
  /** Called after the share (or WhatsApp link) was tapped, e.g. to close a one-time card */
  onShared?: () => void;
}

/** "Share the app" buttons: the share sheet or WhatsApp, and copying the link (data/appShare.ts). */
export const AppShareActions: React.FC<AppShareActionsProps> = ({ gender, place, theme, onShared }) => {
  const url = buildAppShareUrl(window.location.origin);

  const handleShare = () => {
    trackEvent(PLACE_EVENTS[place]);
    onShared?.();
  };

  return (
    <ShareTextActions
      text={buildAppShareMessageHe(gender, url)}
      shareTitle={APP_SHARE_TITLE_HE}
      shareLabel="שליחה לחברים"
      copyText={url}
      copyLabel="העתקת קישור"
      copiedLabel="הקישור הועתק ✓"
      copyFailedLabel="לא הצלחנו להעתיק את הקישור."
      theme={theme}
      onShare={handleShare}
    />
  );
};
