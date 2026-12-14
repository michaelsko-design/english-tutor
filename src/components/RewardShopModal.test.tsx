import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { getRewardShopItems, RewardShopItem } from '../data/rewardShop';
import { LearnerGender } from '../types/learner';
import { TEST_THEME } from '../test/fixtures';
import { RewardShopModal } from './RewardShopModal';

function renderShop(props: { diamonds?: number; unlockedRewardIds?: string[]; gender?: LearnerGender } = {}) {
  const handlers = {
    onBuyReward: vi.fn(),
    onOpenMysteryBox: vi.fn<(box: RewardShopItem) => RewardShopItem | null>(() => null),
    onEquipAvatar: vi.fn(),
    onClose: vi.fn(),
  };
  render(
    <RewardShopModal
      diamonds={props.diamonds ?? 0}
      unlockedRewardIds={props.unlockedRewardIds ?? []}
      equippedAvatarEmoji=""
      streakShieldsLeft={0}
      gender={props.gender ?? 'girl'}
      learnerName="נועה"
      theme={TEST_THEME}
      {...handlers}
    />
  );
  return handlers;
}

const paidAvatar = (gender: LearnerGender = 'girl'): RewardShopItem => {
  const item = getRewardShopItems(gender).find((i) => i.category === 'avatar' && i.costDiamonds > 0);
  if (!item) throw new Error('the shop has no paid avatar');
  return item;
};

/** The item's card: the closest ancestor of its title that holds a button */
function cardOf(item: RewardShopItem): HTMLElement {
  let node: HTMLElement | null = screen.getByRole('heading', { name: item.titleHe });
  while (node && !within(node).queryByRole('button')) node = node.parentElement;
  if (!node) throw new Error(`no card for ${item.id}`);
  return node;
}

describe('RewardShopModal', () => {
  it('opens as a labeled modal dialog with focus inside it', () => {
    renderShop();

    const dialog = screen.getByRole('dialog', { name: 'חנות הפרסים' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('buys an item the learner can afford', async () => {
    const item = paidAvatar();
    const { onBuyReward } = renderShop({ diamonds: item.costDiamonds });

    await userEvent.click(within(cardOf(item)).getByRole('button'));

    expect(onBuyReward).toHaveBeenCalledWith(item);
    expect(screen.getByText(new RegExp(`תתחדשי נועה! פתחת את "${item.titleHe}"`))).toBeInTheDocument();
  });

  it.each([
    ['girl', 'השלימי משימה'],
    ['boy', 'השלם משימה'],
  ] as const)('tells a %s how many diamonds are missing instead of buying', async (gender, nudge) => {
    const item = paidAvatar(gender);
    const { onBuyReward } = renderShop({ diamonds: item.costDiamonds - 10, gender });

    await userEvent.click(within(cardOf(item)).getByRole('button'));

    expect(onBuyReward).not.toHaveBeenCalled();
    expect(screen.getByText(new RegExp(`חסרים לך עוד 10 .* ${nudge}`))).toBeInTheDocument();
  });

  it('equips an avatar the learner already owns', async () => {
    const item = paidAvatar();
    const { onBuyReward, onEquipAvatar } = renderShop({ unlockedRewardIds: [item.id] });

    await userEvent.click(within(cardOf(item)).getByRole('button', { name: 'בחרי כאווטאר ראשי' }));

    expect(onEquipAvatar).toHaveBeenCalledWith(item.emoji);
    expect(onBuyReward).not.toHaveBeenCalled();
  });

  it('filters the items by category', async () => {
    const items = getRewardShopItems('girl');
    const avatar = items.find((i) => i.category === 'avatar')!;
    const sticker = items.find((i) => i.category === 'sticker')!;
    renderShop();

    await userEvent.click(screen.getByRole('button', { name: /אלבום מדבקות/ }));

    expect(screen.getByRole('heading', { name: sticker.titleHe })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: avatar.titleHe })).not.toBeInTheDocument();
  });

  it('opens a mystery box and reveals the item that was won', async () => {
    const items = getRewardShopItems('girl');
    const box = items.find((i) => i.id === 'mystery-bronze')!;
    const prize = items.find((i) => i.id === 'avatar-tiger')!;
    const handlers = renderShop({ diamonds: box.costDiamonds });
    handlers.onOpenMysteryBox.mockReturnValue(prize);

    await userEvent.click(within(cardOf(box)).getByRole('button'));

    expect(handlers.onOpenMysteryBox).toHaveBeenCalledWith(box);
    expect(handlers.onBuyReward).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(prize.titleHe);
  });

  it('does not open a mystery box the learner cannot afford', async () => {
    const box = getRewardShopItems('girl').find((i) => i.id === 'mystery-gold')!;
    const handlers = renderShop({ diamonds: 10 });

    await userEvent.click(within(cardOf(box)).getByRole('button'));

    expect(handlers.onOpenMysteryBox).not.toHaveBeenCalled();
  });

  it('keeps a mystery box on sale after buying it (boxes are never owned)', () => {
    const box = getRewardShopItems('girl').find((i) => i.id === 'mystery-bronze')!;
    renderShop({ diamonds: 500, unlockedRewardIds: [box.id] });

    expect(within(cardOf(box)).getByRole('button')).toHaveTextContent('פתיחת קופסה');
  });

  it('explains an empty seasonal tab instead of showing nothing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 6)); // November: no season is open
    try {
      renderShop();
      await userEvent.click(screen.getByRole('button', { name: /עונתי/ }));
      expect(screen.getByText(/אין עכשיו פריטים עונתיים/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the next goal the learner cannot afford yet', () => {
    renderShop({ diamonds: 0 });

    expect(screen.getByText(/המטרה הבאה/)).toBeInTheDocument();
  });

  it('shows how close the next goal is as a progress bar', () => {
    renderShop({ diamonds: 0 });

    const goalBar = screen.getAllByRole('progressbar', { name: /^התקדמות אל/ })[0];
    expect(goalBar).toHaveAttribute('aria-valuenow', '0');
    expect(Number(goalBar.getAttribute('aria-valuemax'))).toBeGreaterThan(0);
  });

  it('keeps a locked item readable, with its progress and the diamonds still missing', () => {
    const item = paidAvatar();
    renderShop({ diamonds: item.costDiamonds - 5 });

    const card = within(cardOf(item));
    expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(item.costDiamonds - 5));
    expect(card.getByRole('button')).toHaveTextContent('חסרים עוד 5');
  });

  it('marks the chosen category tab as pressed', async () => {
    renderShop();

    const stickers = screen.getByRole('button', { name: 'אלבום מדבקות' });
    await userEvent.click(stickers);

    expect(stickers).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'הכל' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('does not put the mystery boxes first: the cheapest item for sale leads the shelf', () => {
    renderShop({ diamonds: 0 });

    const titles = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    const firstBox = titles.findIndex((title) => title?.includes('קופסת הפתעה'));
    expect(firstBox).toBeGreaterThan(0);
  });

  it('closes on Escape and on the close button', async () => {
    const { onClose } = renderShop();

    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'סגירה' }));

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('shows a mobile-visible hint explaining how to earn diamonds', () => {
    renderShop({ diamonds: 0 });

    const mobileHint = screen.getByText('מרוויחים יהלומים ממשימות ואתגרים יומיים');
    expect(mobileHint).toBeInTheDocument();
    expect(mobileHint).not.toHaveClass('hidden');
  });

  it.each([
    ['girl', /השלימי משימה או אתגר יומי כדי להרוויח עוד/],
    ['boy', /השלם משימה או אתגר יומי כדי להרוויח עוד/],
  ] as const)('shows a gendered earn-diamonds nudge on the goal card for a %s', (gender, nudge) => {
    renderShop({ diamonds: 0, gender });

    expect(screen.getByText(nudge)).toBeInTheDocument();
  });

  it.each([
    ['girl', /השלימי משימות, סיימי אתגרים יומיים ושחקי במשחקי מילים כדי להרוויח עוד/],
    ['boy', /השלם משימות, סיים אתגרים יומיים ושחק במשחקי מילים כדי להרוויח עוד/],
  ] as const)('explains how to earn diamonds when tapping the balance pill for a %s', async (gender, expected) => {
    renderShop({ diamonds: 22, gender });

    await userEvent.click(screen.getByRole('button', { name: /יש לך 22 יהלומים/ }));

    expect(screen.getByText(expected)).toBeInTheDocument();
  });
});
