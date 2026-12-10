import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveTheme } from '../../themes/themeRegistry';
import { clearSignupDraft, takeSignupDraft } from '../../data/signupDraft';
import { SignInPanel } from './SignInPanel';

const theme = resolveTheme('cozy-studio');

function setup() {
  const onSubmitCredentials = vi.fn();
  render(
    <SignInPanel
      theme={theme}
      isBusy={false}
      showParentLink={false}
      isUsernameTaken={false}
      messages={null}
      onGoogle={vi.fn()}
      onSubmitCredentials={onSubmitCredentials}
      onClearMessages={vi.fn()}
    />
  );
  return { onSubmitCredentials, user: userEvent.setup() };
}

const startNew = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: /חדש\/ה כאן/ }));

describe('SignInPanel: a new learner', () => {
  afterEach(clearSignupDraft);

  it('says who they are first, and the account form comes after', async () => {
    const { user } = setup();
    await startNew(user);

    expect(screen.getByPlaceholderText('למשל: נועה')).toBeInTheDocument();
    expect(screen.queryByLabelText(/שם משתמש/)).not.toBeInTheDocument();
  });

  it('starts with no gender or grade picked, and asks for each before going on', async () => {
    const { user } = setup();
    await startNew(user);
    expect(screen.getByRole('button', { name: /בת/ })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: /בן/ })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('group', { name: 'כיתה' }).querySelector('[aria-pressed="true"]')).toBeNull();

    await user.type(screen.getByPlaceholderText('למשל: נועה'), 'נועה');
    await user.click(screen.getByRole('button', { name: 'המשך' }));
    expect(screen.getByText(/בת או בן/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /בת/ }));
    await user.click(screen.getByRole('button', { name: 'המשך' }));
    expect(screen.getByText(/בחרו כיתה/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/שם משתמש/)).not.toBeInTheDocument();
  });

  it('suggests a username made from the name and keeps the answers for the app', async () => {
    const { user } = setup();
    await startNew(user);
    await user.type(screen.getByPlaceholderText('למשל: נועה'), 'נועה');
    await user.click(screen.getByRole('button', { name: /בת/ }));
    await user.click(screen.getByRole('button', { name: 'כיתה י׳' }));
    // From 13 the learner agrees, with the parents' knowledge; the box is required
    await user.click(screen.getByRole('button', { name: 'המשך' }));
    expect(screen.getByText(/צריך לאשר את תנאי השימוש/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'המשך' }));

    expect((screen.getByLabelText(/שם משתמש/) as HTMLInputElement).value).toMatch(/^noa\d{2}$/);
    expect(takeSignupDraft()).toEqual({ name: 'נועה', gender: 'girl', gradeId: 'grade-10', hasParentConsent: true });
  });

  it('waits for a parent in grades 1-7', async () => {
    const { user } = setup();
    await startNew(user);
    await user.type(screen.getByPlaceholderText('למשל: נועה'), 'דני');
    await user.click(screen.getByRole('button', { name: /בן/ }));
    await user.click(screen.getByRole('button', { name: 'כיתה ב׳' }));
    await user.click(screen.getByRole('button', { name: 'המשך' }));

    expect(screen.getByText(/מתחת לגיל 13/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'תנאי השימוש' })).toHaveAttribute('href', '/terms/');
    expect(screen.queryByLabelText(/שם משתמש/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'המשך' }));
    expect(screen.getByLabelText(/שם משתמש/)).toBeInTheDocument();
    expect(takeSignupDraft()).toMatchObject({ gradeId: 'grade-2', hasParentConsent: true });
  });

  it('offers another suggestion', async () => {
    const { user } = setup();
    await startNew(user);
    await user.type(screen.getByPlaceholderText('למשל: נועה'), 'Dan');
    await user.click(screen.getByRole('button', { name: /בן/ }));
    await user.click(screen.getByRole('button', { name: 'כיתה י׳' }));
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'המשך' }));

    await user.click(screen.getByRole('button', { name: 'שם אחר' }));
    expect((screen.getByLabelText(/שם משתמש/) as HTMLInputElement).value).toMatch(/^dan\d{2}$/);
  });

  it('drops the answers when the learner goes back to sign in instead', async () => {
    const { user } = setup();
    await startNew(user);
    await user.type(screen.getByPlaceholderText('למשל: נועה'), 'נועה');
    await user.click(screen.getByRole('button', { name: /בת/ }));
    await user.click(screen.getByRole('button', { name: 'כיתה י׳' }));
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'המשך' }));
    await user.click(screen.getByRole('button', { name: 'חזרה' }));
    await user.click(screen.getByRole('button', { name: 'חזרה' }));

    // Back on the sign-in form, with no back link of its own
    expect(screen.getByRole('button', { name: /^כניסה$/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'חזרה' })).not.toBeInTheDocument();
    expect(takeSignupDraft()).toBeNull();
  });
});
