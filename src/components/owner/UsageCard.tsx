import React from 'react';
import type { OwnerStats } from '../../services/ownerStatsService';

const CARD_CLASS =
  'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90';
const MUTED = 'text-xs text-slate-500 dark:text-slate-400';

type Usage = NonNullable<OwnerStats['usage']>;

const FUNNEL_STEPS: Array<{ key: keyof Usage['funnel']; label: string }> = [
  { key: 'sessions', label: 'Opened the app' },
  { key: 'onboardingViewed', label: 'Saw the onboarding form' },
  { key: 'onboarded', label: 'Finished onboarding' },
  { key: 'greeted', label: 'Opened the welcome chest' },
  { key: 'firstLesson', label: 'Finished the first letters lesson (old flow, until 30 Nov 2026; grades 1-3 now play a first mission)' },
  { key: 'toured', label: 'Finished the app tour (opened later from the ? button)' },
  { key: 'tourSkipped', label: 'Left the app tour early' },
  { key: 'reminderOn', label: 'Turned on the daily reminder' },
  { key: 'welcomeBack', label: 'Came back and claimed the day-2 gift' },
  { key: 'comebackStarted', label: 'Back after a broken streak: started from the comeback card' },
  { key: 'weekOne', label: 'Saw the first-week summary (day 7+)' },
  { key: 'placed', label: 'Took the placement test' },
  { key: 'firstMission', label: 'Finished a mission' },
  { key: 'threeStars', label: 'Earned 3 stars' },
];

const PRE_AUTH_LABELS: Record<string, string> = {
  landing_parents_view: "Opened the parents' page (/parents/, from 2026-12-21)",
  landing_kids_view: "Opened the kids' page (/kids/, from 2026-12-21)",
  gate_view: 'Saw the sign-in screen',
  signup_started: 'Chose "new here"',
  signup_basics_done: 'Answered name, gender and grade',
  consent_ticked: "Terms consent ticked (parent under 13, learner from 13; every age since 2026-11-19)",
  signup_done: 'Account created',
  signup_name_taken: 'Username was taken',
  signup_error: 'Sign-up failed',
  parent_link_open: 'A parent opened an invite link',
  parent_pro_link_open: 'A parent opened a Pro ask link',
  parent_pro_signin_done: 'A parent signed in from a Pro ask link',
  pro_plans_view: 'A parent saw the Pro plans',
  pro_checkout_submit: 'A parent pressed pay',
  pro_trial_start: 'A parent started a free Pro week',
  google_whose_mine: 'New Google sign-in: "mine, I\'m the learner"',
  google_whose_parent: 'New Google sign-in: "a parent\'s" (sent to the parent area)',
  parent_signup_view: 'A parent saw the parent sign-up',
  parent_signup_done: 'A parent opened a parent account (sign-up)',
  parent_child_created: "A parent opened their child's account",
  parent_handover_here: 'A parent started the child on the same phone',
  parent_handover_share: "A parent sent the sign-in to the child's phone",
};

const FEATURE_LABELS: Record<string, string> = {
  feature_exam_prep: 'Exam prep',
  feature_word_lists: 'Word lists',
  feature_friends: 'Friends',
  feature_progress_report: 'Progress report',
  feature_room: 'Room',
  feature_shop: 'Reward shop',
  feature_settings: 'Settings',
};

const GROWTH_LABELS: Record<string, string> = {
  reminder_opt_in_firstwin: 'Reminder on: first-win screen (until 2026-12)',
  reminder_opt_in_card: 'Reminder on: home card (until 2026-12)',
  reminder_opt_in_settings: 'Reminder on: settings',
  reminder_opt_in_reask: 'Reminder on: old second ask (until 2026-11)',
  reminder_opt_in_ask2: 'Reminder on: full-screen ask 2 (until 2026-12)',
  reminder_opt_in_ask3: 'Reminder on: full-screen ask 3 (until 2026-12)',
  reminder_opt_in_installed: 'Reminder on: first open of the iPhone app (until 2026-12)',
  reminder_opt_in_login: 'Reminder on: ask at sign-up / login',
  reminder_enable_failed: 'Turning the reminder on failed (not a block)',
  reminder_ask_shown: 'Full-screen reminder ask shown',
  reminder_ask_declined: 'Said "not now" to the reminder',
  reminder_permission_denied: 'Browser blocked notifications',
  show_off_shared: 'Shared the first win with a parent',
  placement_shared: 'Shared the placement level with a parent',
  pro_ask_resent: 'Resent an unanswered Pro ask',
  app_share_menu: 'Shared the app: avatar menu',
  app_share_settings: 'Shared the app: settings',
  app_share_card: 'Shared the app: streak card',
  app_share_card_declined: 'Said "not now" to the share card',
  app_share_hud: 'Shared the app: top bar',
};

const ONBOARDING_LABELS: Record<string, string> = {
  first_mission_start: 'Started their first mission',
  first_mission_abandon: 'Left their first mission unfinished',
  first_win_shown: 'Saw the first-win screen',
  show_off_skipped: 'Skipped showing the first win to a parent',
  mini_lesson_skipped: 'Skipped a mini-lesson',
  voice_step_skipped: 'Skipped a voice step',
  mic_denied: 'Refused the microphone',
  day0_chest_shown: "Saw tomorrow's chest (day-0 goal met)",
};

const percent =(share: number | null): string => (share === null ? '–' : `${Math.round(share * 100)}%`);

const OS_LABELS: Record<string, string> = { ios: 'iOS', android: 'Android', windows: 'Windows', mac: 'Mac', linux: 'Linux', other: 'Other OS' };
const BROWSER_LABELS: Record<string, string> = { safari: 'Safari', chrome: 'Chrome', firefox: 'Firefox', edge: 'Edge', samsung: 'Samsung Internet', other: 'Other browser' };

/** `ios-safari-phone-pwa` -> "iPhone/iOS Safari phone (app)" style label, from fixed words only */
export function deviceLabel(device: string): string {
  const [os = 'other', browser = 'other', form = 'desktop', pwa] = device.split('-');
  return `${OS_LABELS[os] ?? os} ${BROWSER_LABELS[browser] ?? browser} ${form}${pwa ? ' (installed)' : ''}`;
}

const deviceList = (devices: readonly string[] | undefined): string => (devices && devices.length > 0 ? devices.map(deviceLabel).join(', ') : '–');

/** Funnel, return rate, tier mix and client errors, from the anonymous first-party counters */
export const UsageCard: React.FC<{ usage: OwnerStats['usage'] }> = ({ usage }) => {
  if (!usage || !usage.hasData) {
    return (
      <section className={CARD_CLASS}>
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Usage &amp; errors</h2>
        <p className={`mt-2 ${MUTED}`}>Collecting data: numbers appear after learners open the updated app.</p>
      </section>
    );
  }
  const { funnel, retention, missionsByTier, errors, windowDays } = usage;
  const features = usage.features ?? [];
  const growth = usage.growth ?? [];
  const onboarding = usage.onboarding ?? [];
  const top = Math.max(1, funnel.sessions);
  const tierTotal = missionsByTier.explorer + missionsByTier.challenger + missionsByTier.master;

  return (
    <section className={CARD_CLASS}>
      <h2 className="text-sm font-bold text-slate-900 dark:text-white">Usage &amp; errors</h2>
      <p className={MUTED}>Last {windowDays} days, distinct learners. Counters started with this release.</p>

      <ul className="mt-4 space-y-2">
        {FUNNEL_STEPS.map(({ key, label }) => (
          <li key={key}>
            <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300">
              <span>{label}</span>
              <span className="font-bold tabular-nums">
                {funnel[key]} ({Math.round((funnel[key] / top) * 100)}%)
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800">
              <div className="h-2 rounded-full bg-teal-500" style={{ width: `${Math.round((funnel[key] / top) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>

      {usage.preAuth && usage.preAuth.some(({ count }) => count > 0) && (
        <>
          <h3 className="mt-4 text-xs font-bold text-slate-900 dark:text-white">Before the account exists</h3>
          <p className={MUTED}>Page loads that reached each step, not distinct people. Each step counts once per page load.</p>
          <ul className="mt-1 space-y-0.5 text-xs text-slate-700 dark:text-slate-300">
            {usage.preAuth.map(({ event, count }) => (
              <li key={event} className="flex justify-between">
                <span>{PRE_AUTH_LABELS[event] ?? event}</span>
                <span className="font-bold tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <div className={MUTED}>Back after 1 day</div>
          <div className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">{percent(retention.day1)}</div>
        </div>
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <div className={MUTED}>Back after 7 days</div>
          <div className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">{percent(retention.day7)}</div>
        </div>
      </div>

      <p className={`mt-4 ${MUTED}`}>
        Missions by tier: Explorer {missionsByTier.explorer}, Challenger {missionsByTier.challenger}, Master{' '}
        {missionsByTier.master} ({tierTotal} total)
      </p>

      {usage.struggle && (
        <p className={`mt-4 ${MUTED}`}>
          Struggle signals: {usage.struggle.missionStarts} missions started, {usage.struggle.missionAbandons} abandoned,{' '}
          {usage.struggle.hintsUsed} hints opened, {usage.struggle.ttsErrors} read-aloud failures
        </p>
      )}

      {usage.stuckMissions && usage.stuckMissions.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-bold text-slate-900 dark:text-white">Where learners get stuck</h3>
          <div className="overflow-x-auto">
            <table className="mt-1 w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className={MUTED}>
                <tr>
                  <th className="pr-2 font-medium">Mission</th>
                  <th className="pr-2 font-medium">Started</th>
                  <th className="pr-2 font-medium">Left unfinished</th>
                  <th className="pr-2 font-medium">Rate</th>
                  <th className="pr-2 font-medium">Learners</th>
                  <th className="font-medium">Tier (E / C / M)</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {usage.stuckMissions.map((mission) => (
                  <tr key={mission.missionId}>
                    <td className="pr-2 font-bold" dir="ltr">{mission.missionId}</td>
                    <td className="pr-2">{mission.starts}</td>
                    <td className="pr-2">{mission.abandons}</td>
                    <td className="pr-2">{mission.starts > 0 ? `${Math.round((mission.abandons / mission.starts) * 100)}%` : '–'}</td>
                    <td className="pr-2">{mission.learners}</td>
                    <td dir="ltr">{mission.tiers.explorer} / {mission.tiers.challenger} / {mission.tiers.master}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {usage.devices && usage.devices.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-bold text-slate-900 dark:text-white">Devices (learners)</h3>
          <ul className="mt-1 space-y-1">
            {usage.devices.map(({ device, learners }) => (
              <li key={device} className="flex justify-between text-xs text-slate-700 dark:text-slate-300">
                <span dir="ltr">{deviceLabel(device)}</span>
                <span className="font-bold tabular-nums">{learners}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {usage.testers && usage.testers.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-bold text-slate-900 dark:text-white">Early testers</h3>
          <div className="overflow-x-auto">
            <table className="mt-1 w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className={MUTED}>
                <tr>
                  <th className="pr-2 font-medium">Tester</th>
                  <th className="pr-2 font-medium">Days</th>
                  <th className="pr-2 font-medium">Last seen</th>
                  <th className="pr-2 font-medium">Missions</th>
                  <th className="pr-2 font-medium">Abandoned</th>
                  <th className="pr-2 font-medium">Hints</th>
                  <th className="pr-2 font-medium">Audio errors</th>
                  <th className="font-medium">Device</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {usage.testers.map((tester) => (
                  <tr key={`${tester.cohort}|${tester.label}`}>
                    <td className="pr-2 font-bold" dir="ltr">{tester.label}</td>
                    <td className="pr-2">{tester.daysActive}</td>
                    <td className="pr-2">{tester.lastSeen ?? 'never'}</td>
                    <td className="pr-2">{tester.missions}</td>
                    <td className="pr-2">{tester.missionAbandons}</td>
                    <td className="pr-2">{tester.hintsUsed}</td>
                    <td className="pr-2">{tester.ttsErrors}</td>
                    <td dir="ltr">{deviceList(tester.devices)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h3 className="mt-4 text-xs font-bold text-slate-900 dark:text-white">Features opened (learners)</h3>
      {features.length === 0 ? (
        <p className={MUTED}>No feature opens yet.</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {features.map(({ key, learners }) => (
            <li key={key} className="flex justify-between text-xs text-slate-700 dark:text-slate-300">
              <span>{FEATURE_LABELS[key] ?? key}</span>
              <span className="font-bold tabular-nums">{learners}</span>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-4 text-xs font-bold text-slate-900 dark:text-white">Growth asks (learners)</h3>
      {growth.length === 0 ? (
        <p className={MUTED}>No growth asks yet.</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {growth.map(({ key, learners }) => (
            <li key={key} className="flex justify-between text-xs text-slate-700 dark:text-slate-300">
              <span>{GROWTH_LABELS[key] ?? key}</span>
              <span className="font-bold tabular-nums">{learners}</span>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-4 text-xs font-bold text-slate-900 dark:text-white">Onboarding drop-off (learners)</h3>
      {onboarding.length === 0 ? (
        <p className={MUTED}>No onboarding steps yet.</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {onboarding.map(({ key, learners }) => (
            <li key={key} className="flex justify-between text-xs text-slate-700 dark:text-slate-300">
              <span>{ONBOARDING_LABELS[key] ?? key}</span>
              <span className="font-bold tabular-nums">{learners}</span>
            </li>
          ))}
        </ul>
      )}

      {usage.feedback && usage.feedback.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-bold text-slate-900 dark:text-white">Tester notes</h3>
          <ul className="mt-1 space-y-2">
            {usage.feedback.map((note, index) => (
              <li key={`${note.day}|${note.tester}|${index}`} className="text-xs text-slate-700 dark:text-slate-300">
                <span className={MUTED} dir="ltr">
                  {note.day} · {note.tester} · {note.kind} · grade {note.gradeId} · {note.appVersion}
                </span>
                <p className="break-words" dir="auto">{note.text}</p>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt-4 text-xs font-bold text-slate-900 dark:text-white">Errors</h3>
      {errors.length === 0 ? (
        <p className={MUTED}>No client errors reported.</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {errors.map((error) => (
            <li key={`${error.source}|${error.message}`} className="flex justify-between gap-3 text-xs text-slate-700 dark:text-slate-300">
              <span className="min-w-0 break-words" dir="ltr">
                [{error.source}] {error.message}
                {error.devices && error.devices.length > 0 && <span className={`ms-1 ${MUTED}`}>({deviceList(error.devices)})</span>}
              </span>
              <span className="shrink-0 font-bold tabular-nums">
                ×{error.count} · {error.days}d
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
