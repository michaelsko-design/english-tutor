import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_THEME } from '../../test/fixtures';
import { isAppShareCardDone, markAppShareCardDone } from '../../data/appShare';
import { AppShareCard } from './AppShareCard';

const analytics = vi.hoisted(() => ({ trackEvent: vi.fn() }));
vi.mock('../../services/analytics', () => analytics);

const renderCard = (currentStreak = 3) =>
  render(<AppShareCard accountKey="u1" currentStreak={currentStreak} gender="girl" theme={TEST_THEME} readsHebrewAloud={false} />);

describe('AppShareCard', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    analytics.trackEvent.mockClear();
  });

  it('waits for a streak of three days', () => {
    renderCard(2);
    expect(screen.queryByRole('region', { name: 'שיתוף האפליקציה' })).not.toBeInTheDocument();
  });

  it('offers the share with the tagged link, and no Pro or reward', () => {
    renderCard();
    const card = screen.getByRole('region', { name: 'שיתוף האפליקציה' });
    expect(card).toHaveTextContent('יש לכם חברים שרוצים ללמוד אנגלית?');
    expect(card).not.toHaveTextContent(/Pro|פרו|₪|יהלומים/);
    // jsdom has no share sheet, so the WhatsApp link carries the message
    const link = screen.getByRole('link', { name: 'שליחה בוואטסאפ' });
    expect(decodeURIComponent(link.getAttribute('href') ?? '')).toContain('/home/?src=kid-share');
  });

  it('closes for good on "not now" and counts it', async () => {
    const user = userEvent.setup();
    renderCard();
    await user.click(screen.getByRole('button', { name: 'לא עכשיו' }));
    expect(screen.queryByRole('region', { name: 'שיתוף האפליקציה' })).not.toBeInTheDocument();
    expect(isAppShareCardDone('u1')).toBe(true);
    expect(analytics.trackEvent).toHaveBeenCalledWith('app_share_card_declined');
  });

  it('thanks after a share, counts it and is done', async () => {
    const user = userEvent.setup();
    renderCard();
    const link = screen.getByRole('link', { name: 'שליחה בוואטסאפ' });
    link.addEventListener('click', (event) => event.preventDefault());
    await user.click(link);
    expect(screen.getByText('תודה ששיתפתם! 💙')).toBeInTheDocument();
    expect(analytics.trackEvent).toHaveBeenCalledWith('app_share_card');
    expect(isAppShareCardDone('u1')).toBe(true);
    // The share buttons stay mounted while the share opens; the card closes with its own button
    expect(screen.getByRole('link', { name: 'שליחה בוואטסאפ' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'לא עכשיו' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'סגירה' }));
    expect(screen.queryByRole('region', { name: 'שיתוף האפליקציה' })).not.toBeInTheDocument();
  });

  it('stays hidden once done on this device', () => {
    markAppShareCardDone('u1');
    renderCard(10);
    expect(screen.queryByRole('region', { name: 'שיתוף האפליקציה' })).not.toBeInTheDocument();
  });
});
