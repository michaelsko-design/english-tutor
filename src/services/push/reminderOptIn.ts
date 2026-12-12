import { trackEvent } from '../analytics';
import type { ReminderResult } from './pushSubscription';

/** Where the daily reminder was offered, for the owner dashboard's growth counters */
export type ReminderAskSource = 'login' | 'settings' | 'firstwin' | 'card' | 'reask' | 'ask2' | 'ask3' | 'installed';

/**
 * The full-screen ask's source: since 2026-12-12 only the ask at sign-up and every login
 * (hooks/useLoginReminderAsk.ts). 'firstwin', 'card', 'reask', 'ask2', 'ask3' and 'installed' are the
 * older asks, kept so their counters still read on the owner dashboard.
 */
export type ReminderAskScreenSource = 'login';

const OPT_IN_EVENTS = {
  login: 'reminder_opt_in_login',
  firstwin: 'reminder_opt_in_firstwin',
  card: 'reminder_opt_in_card',
  settings: 'reminder_opt_in_settings',
  reask: 'reminder_opt_in_reask',
  ask2: 'reminder_opt_in_ask2',
  ask3: 'reminder_opt_in_ask3',
  installed: 'reminder_opt_in_installed',
} as const;

/**
 * Counts the outcome of one "turn the reminder on" tap. A success counts the total
 * (`reminder_opt_in`, which the usage funnel reads) and the place it happened; a browser that
 * refused permission is counted on its own, so the dashboard can tell a block from a bug.
 */
export function trackReminderResult(source: ReminderAskSource, result: ReminderResult): void {
  if (result.ok) {
    trackEvent('reminder_opt_in');
    trackEvent(OPT_IN_EVENTS[source]);
    return;
  }
  // A refusal is counted on its own; any other failure too, so a bug is not mistaken for a "no"
  trackEvent(result.reason === 'denied' ? 'reminder_permission_denied' : 'reminder_enable_failed');
}

export const trackReminderDeclined = (): void => trackEvent('reminder_ask_declined');

/** The full-screen ask came up (the base the opt-ins per source are read against) */
export const trackReminderAskShown = (): void => trackEvent('reminder_ask_shown');
