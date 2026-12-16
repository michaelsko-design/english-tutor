import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { resolveTheme } from '../../themes/themeRegistry';
import { writeAccountRole } from '../../services/accountRole';
import { ChildHandover, buildHandoverMessage, prefersStartOnThisPhone } from './ChildHandover';

vi.mock('firebase/auth', () => ({ signInWithEmailAndPassword: vi.fn() }));
vi.mock('../../services/firebase', () => ({ auth: {} }));
vi.mock('../../services/accountRole', () => ({ writeAccountRole: vi.fn() }));
const funnel = vi.hoisted(() => ({ trackFunnel: vi.fn() }));
vi.mock('../../services/analytics/funnel', () => funnel);

const theme = resolveTheme('cozy-studio');
const CHILD = { childUid: 'child-1', name: 'נועה', username: 'noa42', pin: '4826' };

beforeEach(() => {
  vi.mocked(signInWithEmailAndPassword).mockReset().mockResolvedValue({} as never);
  vi.mocked(writeAccountRole).mockReset();
  funnel.trackFunnel.mockReset();
});

describe('ChildHandover', () => {
  it('shows the username and PIN', () => {
    render(<ChildHandover child={CHILD} theme={theme} onDone={vi.fn()} />);
    expect(screen.getByText('noa42')).toBeInTheDocument();
    expect(screen.getByText('4826')).toBeInTheDocument();
  });

  it('starts the child on this phone: signs in as the child and opens the learner app', async () => {
    const user = userEvent.setup();
    const openLearnerApp = vi.fn();
    render(<ChildHandover child={{ ...CHILD, gradeId: 'grade-2' }} theme={theme} onDone={vi.fn()} openLearnerApp={openLearnerApp} />);
    const startBtn = screen.getByRole('button', { name: 'מתחילים עכשיו בטלפון הזה (5 דקות ניסיון ביחד)' });
    expect(startBtn.className).toContain(theme.primaryBtnClass);
    await user.click(startBtn);

    await waitFor(() => expect(openLearnerApp).toHaveBeenCalled());
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith({}, 'noa42@peachnote.tutor.local', '4826#ev');
    expect(writeAccountRole).toHaveBeenCalledWith('child-1', 'learner');
    expect(funnel.trackFunnel).toHaveBeenCalledWith('parent_handover_here');
  });

  it('leads with sending a quick link for Grade 4+ and keeps start-here secondary', async () => {
    const user = userEvent.setup();
    const openLearnerApp = vi.fn();
    render(<ChildHandover child={{ ...CHILD, gradeId: 'grade-5' }} theme={theme} onDone={vi.fn()} openLearnerApp={openLearnerApp} />);

    expect(screen.getByText(/שולחים לנועה קישור מהיר לטלפון/)).toBeInTheDocument();
    const startBtn = screen.getByRole('button', { name: 'או מתחילים כאן, בטלפון הזה' });
    expect(startBtn.className).toContain(theme.secondaryBtnClass);
    await user.click(startBtn);
    await waitFor(() => expect(openLearnerApp).toHaveBeenCalled());
  });

  it('prefers starting on this phone only for Grades 1–3', () => {
    expect(prefersStartOnThisPhone('grade-1')).toBe(true);
    expect(prefersStartOnThisPhone('grade-3')).toBe(true);
    expect(prefersStartOnThisPhone('grade-4')).toBe(false);
    expect(prefersStartOnThisPhone('grade-9')).toBe(false);
  });

  it('stays here and explains when the child sign-in fails', async () => {
    vi.mocked(signInWithEmailAndPassword).mockRejectedValue({ code: 'auth/network-request-failed' });
    const user = userEvent.setup();
    const openLearnerApp = vi.fn();
    render(<ChildHandover child={CHILD} theme={theme} onDone={vi.fn()} openLearnerApp={openLearnerApp} />);
    await user.click(screen.getByRole('button', { name: 'מתחילים עכשיו בטלפון הזה (5 דקות ניסיון ביחד)' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו להיכנס');
    expect(openLearnerApp).not.toHaveBeenCalled();
  });

  it('goes back to the parent area', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<ChildHandover child={CHILD} theme={theme} onDone={onDone} />);
    await user.click(screen.getByRole('button', { name: /סיום/ }));
    expect(onDone).toHaveBeenCalled();
  });

  it('builds a message with the pre-filled username link and the PIN (never PIN in URL)', () => {
    const message = buildHandoverMessage(CHILD, 'https://app.example');
    expect(message).toContain('https://app.example/?u=noa42');
    expect(message).not.toContain('4826&');
    expect(message).not.toContain('pin=');
    expect(message).toContain('noa42');
    expect(message).toContain('4826');
    expect(message).toContain('פתחתי לך חשבון');
  });

  it('words a resent message as the sign-in details, not a new account', () => {
    const message = buildHandoverMessage(CHILD, 'https://app.example', 'resend');
    expect(message).not.toContain('פתחתי לך חשבון');
    expect(message).toContain('הנה הפרטים לכניסה');
    expect(message).toContain('noa42');
    expect(message).toContain('4826');
  });
});
