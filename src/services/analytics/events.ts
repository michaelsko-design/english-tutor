/**
 * Product analytics events: a fixed allow-list of anonymous counters. Nothing here carries learner
 * text, names or free-form values; an event outside the list is dropped before it is stored.
 */

import type { MarketingSource } from '../../config/marketingSources';

export const ANALYTICS_EVENTS = [
  'session_start',
  'onboarding_view',
  'onboarding_done',
  'greeting_done',
  'first_lesson_done',
  'reminder_opt_in',
  'welcome_back_claimed',
  // The comeback card's button (a learner back after a broken streak, data/comeback.ts)
  'comeback_started',
  'week_one_seen',
  'tour_done',
  'tour_skipped',
  'placement_done',
  'mission_finish',
  'mission_finish_tier_explorer',
  'mission_finish_tier_challenger',
  'mission_finish_tier_master',
  'mission_three_stars',
  'mission_start',
  'mission_abandon',
  'hint_used',
  'tts_error',
  'feature_exam_prep',
  'feature_word_lists',
  'feature_friends',
  'feature_progress_report',
  'feature_room',
  'feature_shop',
  'feature_settings',
  // The conversion funnel: a locked Pro stop was opened, and "ask a parent" was sent
  'pro_wall_view',
  'pro_ask_sent',
  // Growth asks: where the daily reminder was turned on, a decline, a browser that refused it, and the
  // "show a parent" shares (first win, placement result, a resent Pro ask)
  'reminder_opt_in_firstwin',
  'reminder_opt_in_card',
  'reminder_opt_in_settings',
  'reminder_opt_in_reask',
  'reminder_opt_in_ask2',
  'reminder_opt_in_ask3',
  'reminder_opt_in_installed',
  'reminder_opt_in_login',
  'reminder_enable_failed',
  'reminder_ask_shown',
  'reminder_ask_declined',
  'reminder_permission_denied',
  'show_off_shared',
  'placement_shared',
  'pro_ask_resent',
  // "Share the app" taps by place (data/appShare.ts), and "not now" on its one-time home card
  'app_share_menu',
  'app_share_settings',
  'app_share_card',
  'app_share_card_declined',
  'app_share_hud',
  // Onboarding drop-off: the first mission started and left, the first-win screen, "maybe later" on the
  // show-off step, and the skips a new learner can take (the mini-lesson, the voice step, a refused mic)
  'first_mission_start',
  'first_mission_abandon',
  'first_win_shown',
  'show_off_skipped',
  'mini_lesson_skipped',
  'voice_step_skipped',
  'mic_denied',
  // Day 0's daily goal met: the victory screen showed the chest that opens tomorrow (data/welcomeBack.ts)
  'day0_chest_shown',
] as const;

/** The onboarding drop-off counters, in the order the owner dashboard lists them */
export const ONBOARDING_EVENTS = [
  'first_mission_start',
  'first_mission_abandon',
  'first_win_shown',
  'show_off_skipped',
  'mini_lesson_skipped',
  'voice_step_skipped',
  'mic_denied',
  'day0_chest_shown',
] as const satisfies readonly (typeof ANALYTICS_EVENTS)[number][];

export type OnboardingEvent = (typeof ONBOARDING_EVENTS)[number];

/** The growth-ask counters, in the order the owner dashboard lists them */
export const GROWTH_EVENTS = [
  'reminder_opt_in_firstwin',
  'reminder_opt_in_card',
  'reminder_opt_in_settings',
  'reminder_opt_in_reask',
  'reminder_opt_in_ask2',
  'reminder_opt_in_ask3',
  'reminder_opt_in_installed',
  'reminder_opt_in_login',
  'reminder_enable_failed',
  'reminder_ask_shown',
  'reminder_ask_declined',
  'reminder_permission_denied',
  'show_off_shared',
  'placement_shared',
  'pro_ask_resent',
  'app_share_menu',
  'app_share_settings',
  'app_share_card',
  'app_share_card_declined',
  'app_share_hud',
] as const satisfies readonly (typeof ANALYTICS_EVENTS)[number][];

export type GrowthEvent = (typeof GROWTH_EVENTS)[number];

/** The "feature opened" counters, in the order the owner dashboard lists them */
export const FEATURE_EVENTS = [
  'feature_exam_prep',
  'feature_word_lists',
  'feature_friends',
  'feature_progress_report',
  'feature_room',
  'feature_shop',
  'feature_settings',
] as const satisfies readonly (typeof ANALYTICS_EVENTS)[number][];

export type FeatureEvent = (typeof FEATURE_EVENTS)[number];

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

const EVENT_SET: ReadonlySet<string> = new Set(ANALYTICS_EVENTS);

export function isAnalyticsEvent(name: string): name is AnalyticsEvent {
  return EVENT_SET.has(name);
}

/** Collection names, shared with firestore.rules and the owner API */
export const ANALYTICS_DAILY_COLLECTION = 'analyticsDaily';
export const CLIENT_ERRORS_COLLECTION = 'clientErrors';
/** One document per learner, day, mission and tier: how often it was opened and left unfinished */
export const MISSION_STRUGGLE_COLLECTION = 'missionStruggle';

export const MISSION_TIERS = ['explorer', 'challenger', 'master'] as const;
export type MissionTier = (typeof MISSION_TIERS)[number];

export const isMissionTier = (value: string): value is MissionTier => (MISSION_TIERS as readonly string[]).includes(value);

/** Curriculum ids only (letters, digits, `_`, `.`, `-`); the same shape firestore.rules accepts */
export const MISSION_ID_PATTERN = /^[A-Za-z0-9_.-]{1,60}$/;
export const isMissionId = (value: string): boolean => MISSION_ID_PATTERN.test(value);

/** Largest counter a single day document may hold (matches firestore.rules `isCount`) */
export const MAX_DAILY_COUNT = 1_000_000;

/**
 * The steps before an account exists. They can't be tied to a learner (there is no uid yet), so they
 * are counted by the anonymous funnel counter (a method of the owner-stats function) into one document per day, not per learner.
 */
export const FUNNEL_EVENTS = [
  // A landing page was opened (2026-12-21): the parents' page (/parents/, where the shared /home/ link
  // and /go lead) and the kids' page (/kids/); counted by the page's only script, src/site/keepSourceTag.ts
  'landing_parents_view',
  'landing_kids_view',
  'gate_view',
  'signup_started',
  'signup_basics_done',
  'consent_ticked',
  'signup_done',
  'signup_name_taken',
  'signup_error',
  // A parent opened a parent link (no account yet either); the second one is a link from a Pro ask
  'parent_link_open',
  'parent_pro_link_open',
  // The parent's way to paying (the checkout record and the payment are counted from their documents)
  'parent_pro_signin_done',
  'pro_plans_view',
  'pro_checkout_submit',
  'pro_trial_start',
  // A Google account with no learner profile signed in to the learner app and said whose it is
  'google_whose_mine',
  'google_whose_parent',
  // The parent-first way (2026-12-12): the parent sign-up seen and done, a child's account opened in
  // the parent area, and how it reached the child (started on this phone, or sent to the child's)
  'parent_signup_view',
  'parent_signup_done',
  'parent_child_created',
  'parent_handover_here',
  'parent_handover_share',
] as const;

export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

const FUNNEL_EVENT_SET: ReadonlySet<string> = new Set(FUNNEL_EVENTS);

export const isFunnelEvent = (name: unknown): name is FunnelEvent => typeof name === 'string' && FUNNEL_EVENT_SET.has(name);

/** The pre-account steps that are also counted per source tag (`?src=`) */
export const FUNNEL_SOURCE_EVENTS = ['landing_parents_view', 'landing_kids_view', 'gate_view', 'signup_done'] as const satisfies readonly FunnelEvent[];
export type FunnelSourceEvent = (typeof FUNNEL_SOURCE_EVENTS)[number];

export const isFunnelSourceEvent = (name: unknown): name is FunnelSourceEvent =>
  typeof name === 'string' && (FUNNEL_SOURCE_EVENTS as readonly string[]).includes(name);

/** The `funnelDaily` field that counts a step for one source, e.g. `signup_done__wa_family` (no dashes: a plain field path) */
export const funnelSourceKey = (event: FunnelSourceEvent, src: MarketingSource): string => `${event}__${src.replace(/-/g, '_')}`;

export const FUNNEL_DAILY_COLLECTION = 'funnelDaily';
