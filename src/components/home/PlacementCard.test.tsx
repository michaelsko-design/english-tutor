import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProfile, TEST_THEME } from '../../test/fixtures';
import { readPlacementOffer } from '../../data/placementOffer';
import { PlacementCard } from './PlacementCard';

beforeEach(() => window.localStorage.clear());

const card = () => screen.queryByRole('region', { name: 'בדיקת רמה' });

function setup(firstMissions = 1) {
  const onStart = vi.fn();
  const element = (visit: number, missionsCompleted: number, isHomeInFront: boolean) => (
    <PlacementCard
      key={visit}
      profile={makeProfile({ stats: { ...makeProfile({}).stats, missionsCompleted } })}
      accountKey="kid-1"
      theme={TEST_THEME}
      isHomeInFront={isHomeInFront}
      onStart={onStart}
    />
  );
  const { rerender } = render(element(0, firstMissions, true));
  return {
    onStart,
    user: userEvent.setup(),
    visit: (visit: number, missions: number, isHomeInFront = true) => rerender(element(visit, missions, isHomeInFront)),
  };
}

describe('PlacementCard', () => {
  it('shows nothing before the first finished mission', () => {
    setup(0);
    expect(card()).not.toBeInTheDocument();
  });

  it('starts the test', async () => {
    const { user, onStart } = setup();
    await user.click(screen.getByRole('button', { name: 'בודקים!' }));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(card()).not.toBeInTheDocument();
  });

  it('"not now" closes it until three more missions are done', async () => {
    const { user, onStart, visit } = setup();
    await user.click(screen.getByRole('button', { name: 'לא עכשיו' }));
    expect(onStart).not.toHaveBeenCalled();
    expect(card()).not.toBeInTheDocument();
    visit(1, 3);
    expect(card()).not.toBeInTheDocument();
    visit(2, 4);
    expect(card()).toBeInTheDocument();
  });

  it('an ignored card stays for the visit and leaves its place on the next one', () => {
    const { visit } = setup();
    visit(0, 1);
    expect(card()).toBeInTheDocument();
    expect(readPlacementOffer('kid-1')).toEqual({ count: 1, missionsAtLast: 1 });
    visit(1, 2);
    expect(card()).not.toBeInTheDocument();
  });

  it('is not counted while something covers the home screen', () => {
    const { visit } = setup(0);
    visit(1, 1, false);
    expect(readPlacementOffer('kid-1')).toBeNull();
    visit(1, 1, true);
    expect(readPlacementOffer('kid-1')?.count).toBe(1);
  });
});
