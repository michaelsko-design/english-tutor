import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_THEME } from '../../test/fixtures';
import { DEFAULT_PROFILE } from '../../data/defaultProfile';
import { ComebackCard } from './ComebackCard';

const analytics = vi.hoisted(() => ({ trackEvent: vi.fn() }));
vi.mock('../../services/analytics', () => analytics);

// Last practice Thursday 2026-10-15 after a 5-day streak; back on Monday 10-19
const PROFILE = {
  ...DEFAULT_PROFILE,
  isShabbatObserver: false,
  stats: { ...DEFAULT_PROFILE.stats, streakDays: 5, streakLastDateStr: '2026-10-15' },
};
const TODAY = '2026-10-19';

describe('ComebackCard', () => {
  afterEach(() => window.localStorage.clear());

  it('names the best streak and starts the review when one waits', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    render(<ComebackCard profile={PROFILE} accountKey="u1" theme={TEST_THEME} todayStr={TODAY} hasQuickReview onStart={onStart} />);

    expect(screen.getByRole('region', { name: 'מתחילים רצף חדש' })).toHaveTextContent('השיא שלכם: 5 ימים ברצף');
    await user.click(screen.getByRole('button', { name: 'חזרה של דקה' }));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(analytics.trackEvent).toHaveBeenCalledWith('comeback_started');
  });

  it('offers the mission when no review waits', () => {
    render(<ComebackCard profile={PROFILE} accountKey="u1" theme={TEST_THEME} todayStr={TODAY} hasQuickReview={false} onStart={() => {}} />);
    expect(screen.getByRole('button', { name: 'למשימה' })).toBeInTheDocument();
  });

  it('stays closed for this absence once closed, and comes back after the next one', async () => {
    const user = userEvent.setup();
    render(<ComebackCard profile={PROFILE} accountKey="u1" theme={TEST_THEME} todayStr={TODAY} hasQuickReview onStart={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'סגירה' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    cleanup();

    render(<ComebackCard profile={PROFILE} accountKey="u1" theme={TEST_THEME} todayStr={TODAY} hasQuickReview onStart={() => {}} />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    cleanup();

    const later = { ...PROFILE, stats: { ...PROFILE.stats, streakDays: 4, streakLastDateStr: '2026-11-02' } };
    render(<ComebackCard profile={later} accountKey="u1" theme={TEST_THEME} todayStr="2026-11-06" hasQuickReview onStart={() => {}} />);
    expect(screen.getByRole('region', { name: 'מתחילים רצף חדש' })).toBeInTheDocument();
  });

  it('shows nothing while the streak is alive', () => {
    const { container } = render(
      <ComebackCard profile={PROFILE} accountKey="u1" theme={TEST_THEME} todayStr="2026-10-16" hasQuickReview onStart={() => {}} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
