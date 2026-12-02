import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeProfile, TEST_THEME } from '../../test/fixtures';
import { isHomeTipDismissed } from '../../data/homeTips';
import { HomeTipCard } from './HomeTipCard';

beforeEach(() => window.localStorage.clear());

function setup(stats: Record<string, number> = { missionsCompleted: 1, streakDays: 1, diamonds: 0 }, uid: string | null = 'kid-1') {
  const base = makeProfile({});
  const profile = makeProfile({ stats: { ...base.stats, ...stats } });
  const card = (visit: number) => (
    <HomeTipCard key={visit} profile={profile} uid={uid} theme={TEST_THEME} />
  );
  const { rerender } = render(card(0));
  return { user: userEvent.setup(), nextVisit: () => rerender(card(1)) };
}

describe('HomeTipCard', () => {
  it('shows the first useful tip', () => {
    setup();
    expect(screen.getByRole('region', { name: 'טיפ' })).toBeInTheDocument();
    expect(screen.getByText(/עד 3 כוכבים/)).toBeInTheDocument();
  });

  it('shows nothing before the learner has done anything', () => {
    setup({ missionsCompleted: 0, streakDays: 0, diamonds: 0 });
    expect(screen.queryByRole('region', { name: 'טיפ' })).not.toBeInTheDocument();
  });

  it('closes the tip for good, and the next one waits for the next visit', async () => {
    const { user, nextVisit } = setup();
    await user.click(screen.getByRole('button', { name: 'הבנתי' }));
    expect(isHomeTipDismissed('kid-1', 'stars')).toBe(true);
    expect(screen.queryByRole('region', { name: 'טיפ' })).not.toBeInTheDocument();

    nextVisit();
    expect(screen.getByText(/הרצף גדל/)).toBeInTheDocument();
  });

  it('shows nothing without a signed-in learner to remember the tip for', () => {
    setup({ missionsCompleted: 1, streakDays: 1, diamonds: 0 }, null);
    expect(screen.queryByRole('region', { name: 'טיפ' })).not.toBeInTheDocument();
  });
});
