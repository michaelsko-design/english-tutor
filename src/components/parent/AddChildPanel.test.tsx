import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveTheme } from '../../themes/themeRegistry';
import { addParentAgreement, createChildForParent, hasParentAgreement } from '../../services/parentChildService';
import { AddChildPanel } from './AddChildPanel';

vi.mock('../../services/parentChildService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/parentChildService')>()),
  createChildForParent: vi.fn(),
  hasParentAgreement: vi.fn(),
  addParentAgreement: vi.fn(),
}));
const funnel = vi.hoisted(() => ({ trackFunnel: vi.fn() }));
vi.mock('../../services/analytics/funnel', () => funnel);

const theme = resolveTheme('cozy-studio');
const LINK = { parentUid: 'parent-1', childUid: 'child-1', childName: 'נועה', childAvatar: '🐱', inviteCode: 'ABCDEFGH', linkedAt: 'x' };

async function fillForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('השם של הילד או הילדה'), 'Noa');
  await user.clear(screen.getByLabelText(/שם משתמש לכניסה/));
  await user.type(screen.getByLabelText(/שם משתמש לכניסה/), 'noa42');
  await user.type(screen.getByLabelText(/קוד סודי לכניסה/), '4826');
}

beforeEach(() => {
  vi.mocked(createChildForParent).mockReset().mockResolvedValue({ ok: true, value: { link: LINK, username: 'noa42' } });
  vi.mocked(hasParentAgreement).mockReset().mockResolvedValue(true);
  vi.mocked(addParentAgreement).mockReset().mockResolvedValue(undefined);
  funnel.trackFunnel.mockReset();
});

describe('AddChildPanel', () => {
  it('suggests a username from the name until the parent edits it', async () => {
    const user = userEvent.setup();
    render(<AddChildPanel parentUid="parent-1" theme={theme} onCreated={vi.fn()} />);
    await user.type(screen.getByLabelText('השם של הילד או הילדה'), 'נועה');
    expect((screen.getByLabelText(/שם משתמש לכניסה/) as HTMLInputElement).value).toMatch(/^noa\d{2}$/);
  });

  it('asks for no guardian tick: the button itself says the parent confirms it (owner, 2026-12-13)', async () => {
    render(<AddChildPanel parentUid="parent-1" theme={theme} onCreated={vi.fn()} />);

    expect(screen.queryByRole('checkbox', { name: /האפוטרופוס/ })).not.toBeInTheDocument();
    expect(screen.getByText(/בלחיצה על ״פתיחת החשבון״ אתם מאשרים שאתם ההורים או האפוטרופוס/)).toBeInTheDocument();
  });

  it('opens the account once the details are filled in, and hands back the sign-in', async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    render(<AddChildPanel parentUid="parent-1" theme={theme} onCreated={onCreated} />);
    const submit = screen.getByRole('button', { name: 'פתיחת החשבון' });
    await user.type(screen.getByLabelText('השם של הילד או הילדה'), 'Noa');
    await user.clear(screen.getByLabelText(/שם משתמש לכניסה/));
    await user.type(screen.getByLabelText(/שם משתמש לכניסה/), 'noa42');
    expect(submit).toBeEnabled();
    await user.type(screen.getByLabelText(/קוד סודי לכניסה/), '4826');
    await user.click(submit);

    await waitFor(() =>
      expect(onCreated).toHaveBeenCalledWith({ childUid: 'child-1', name: 'Noa', username: 'noa42', pin: '4826', gradeId: 'grade-3' })
    );
    expect(createChildForParent).toHaveBeenCalledWith('parent-1', expect.objectContaining({ name: 'Noa', username: 'noa42', pin: '4826', gradeId: 'grade-3' }));
    expect(funnel.trackFunnel).toHaveBeenCalledWith('parent_child_created');
    expect(addParentAgreement).not.toHaveBeenCalled();
  });

  it('asks a parent marked before the agreement was stored to agree first, and saves it', async () => {
    vi.mocked(hasParentAgreement).mockResolvedValue(false);
    const user = userEvent.setup();
    render(<AddChildPanel parentUid="parent-1" theme={theme} onCreated={vi.fn()} />);
    const agreement = await screen.findByRole('checkbox', { name: /תנאי השימוש/ });
    await fillForm(user);
    expect(screen.getByRole('button', { name: 'פתיחת החשבון' })).toBeDisabled();
    await user.click(agreement);
    await user.click(screen.getByRole('button', { name: 'פתיחת החשבון' }));

    await waitFor(() => expect(addParentAgreement).toHaveBeenCalledWith('parent-1', expect.objectContaining({ termsVersion: expect.any(String) })));
    expect(createChildForParent).toHaveBeenCalled();
  });

  it('shows why the account was not opened', async () => {
    vi.mocked(createChildForParent).mockResolvedValue({ ok: false, errorHe: 'שם המשתמש הזה כבר תפוס.' });
    const user = userEvent.setup();
    const onCreated = vi.fn();
    render(<AddChildPanel parentUid="parent-1" theme={theme} onCreated={onCreated} />);
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'פתיחת החשבון' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('כבר תפוס');
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('checks the PIN before sending anything', async () => {
    const user = userEvent.setup();
    render(<AddChildPanel parentUid="parent-1" theme={theme} onCreated={vi.fn()} />);
    await fillForm(user);
    await user.clear(screen.getByLabelText(/קוד סודי לכניסה/));
    await user.type(screen.getByLabelText(/קוד סודי לכניסה/), '12');
    await user.click(screen.getByRole('button', { name: 'פתיחת החשבון' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('4 ספרות');
    expect(createChildForParent).not.toHaveBeenCalled();
  });
});
