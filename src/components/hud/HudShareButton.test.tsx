import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_THEME } from '../../test/fixtures';
import { HudShareButton } from './HudShareButton';

const analytics = vi.hoisted(() => ({ trackEvent: vi.fn() }));
vi.mock('../../services/analytics', () => analytics);

const BUTTON_NAME = 'שיתוף האפליקציה עם חברים';

const setShare = (share: ((data: ShareData) => Promise<void>) | undefined) => {
  Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true });
};

const renderButton = () => render(<HudShareButton gender="girl" theme={TEST_THEME} className="" />);

describe('HudShareButton', () => {
  afterEach(() => {
    cleanup();
    setShare(undefined);
    analytics.trackEvent.mockClear();
  });

  it('opens the device share sheet with the girl message and the in-app link', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setShare(share);
    renderButton();
    await userEvent.click(screen.getByRole('button', { name: BUTTON_NAME }));
    expect(share).toHaveBeenCalledTimes(1);
    const { text } = share.mock.calls[0][0] as ShareData;
    expect(text).toContain('אני לומדת אנגלית');
    expect(text).toMatch(/\/\?src=kid-share$/);
    expect(analytics.trackEvent).toHaveBeenCalledWith('app_share_hud');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows WhatsApp and copy when the device has no share sheet', async () => {
    renderButton();
    await userEvent.click(screen.getByRole('button', { name: BUTTON_NAME }));
    const dialog = screen.getByRole('dialog', { name: BUTTON_NAME });
    expect(dialog).toHaveTextContent('יש לכם חברים שרוצים ללמוד אנגלית?');
    expect(dialog).not.toHaveTextContent(/Pro|פרו|₪/);
    expect(screen.getByRole('button', { name: 'העתקת קישור' })).toBeInTheDocument();
    expect(analytics.trackEvent).not.toHaveBeenCalled();
  });

  it('does nothing more when the learner closes the share sheet', async () => {
    setShare(vi.fn().mockRejectedValue(new DOMException('cancelled', 'AbortError')));
    renderButton();
    await userEvent.click(screen.getByRole('button', { name: BUTTON_NAME }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('falls back to WhatsApp and copy when the share sheet fails', async () => {
    setShare(vi.fn().mockRejectedValue(new DOMException('blocked', 'NotAllowedError')));
    renderButton();
    await userEvent.click(screen.getByRole('button', { name: BUTTON_NAME }));
    expect(screen.getByRole('dialog', { name: BUTTON_NAME })).toBeInTheDocument();
  });
});
