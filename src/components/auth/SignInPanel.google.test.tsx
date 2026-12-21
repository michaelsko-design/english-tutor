import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { resolveTheme } from '../../themes/themeRegistry';
import { SignInPanel } from './SignInPanel';

const theme = resolveTheme('cozy-studio');

function setup() {
  const onGoogle = vi.fn();
  render(
    <SignInPanel
      theme={theme}
      isBusy={false}
      showParentLink={false}
      isUsernameTaken={false}
      messages={null}
      onGoogle={onGoogle}
      onSubmitCredentials={vi.fn()}
      onClearMessages={vi.fn()}
    />
  );
  return { onGoogle, user: userEvent.setup() };
}

const googleLink = () => screen.getByRole('button', { name: /יש לך חשבון Google משלך/ });

describe('SignInPanel: Google is only for a learner’s own account', () => {
  it('leads with a username and keeps Google behind a small link', () => {
    setup();

    expect(screen.getByLabelText(/שם משתמש/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /כניסה עם Google/ })).not.toBeInTheDocument();
    expect(googleLink()).toHaveAttribute('aria-expanded', 'false');
  });

  it('puts the link right under the sign-in button, above "new here?"', () => {
    setup();

    const enter = screen.getByRole('button', { name: /^כניסה$/ });
    const newHere = screen.getByRole('button', { name: /חדש\/ה כאן/ });
    expect(enter.compareDocumentPosition(googleLink()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(googleLink().compareDocumentPosition(newHere) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { name: /כבר רשום\? היכנס עם שם המשתמש והקוד הסודי שלך/ })).toBeInTheDocument();
  });

  it('opens the Google button with a note that a parent’s account goes to the parent area', async () => {
    const { onGoogle, user } = setup();

    await user.click(googleLink());

    expect(googleLink()).toHaveAttribute('aria-expanded', 'true');
    const googleButton = screen.getByRole('button', { name: /כניסה עם Google/ });
    // The note is the button's description, so a screen reader hears it with the button
    expect(googleButton).toHaveAccessibleDescription(/רק חשבון Google של הלומד או הלומדת עצמם/);
    expect(googleButton).toHaveAccessibleDescription(/לאזור ההורים/);
    await user.click(googleButton);
    expect(onGoogle).toHaveBeenCalledTimes(1);
  });

  it('keeps the link out of the way while a new learner signs up', async () => {
    const { user } = setup();

    await user.click(screen.getByRole('button', { name: /חדש\/ה כאן/ }));

    expect(screen.queryByRole('button', { name: /יש לך חשבון Google משלך/ })).not.toBeInTheDocument();
  });

  it('pre-fills the username from ?u= in the URL when opening the sign-in screen', () => {
    window.history.replaceState(null, '', '/?u=noa42');
    setup();
    expect(screen.getByLabelText(/שם משתמש/)).toHaveValue('noa42');
    window.history.replaceState(null, '', '/');
  });

  it('drops spaces and control characters from a pre-filled username', () => {
    window.history.replaceState(null, '', '/?u=%20noa%0A4%002%7F%C2%85');
    setup();
    expect(screen.getByLabelText(/שם משתמש/)).toHaveValue('noa42');
    window.history.replaceState(null, '', '/');
  });
});
