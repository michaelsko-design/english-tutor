import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProfile, TEST_THEME } from '../../test/fixtures';
import type { CustomWordList } from '../../types/learner';
import { WordListsDiscoveryCard } from './WordListsDiscoveryCard';

const ACTIVE_LIST: CustomWordList = {
  id: 'list-1',
  title: 'הכתבה',
  createdAt: '2026-12-16T10:00:00.000Z',
  items: [{ id: 'w1', textEn: 'apple', kind: 'word' }],
};

beforeEach(() => {
  localStorage.clear();
});

describe('WordListsDiscoveryCard', () => {
  it('stays hidden before Mission 1 is completed', () => {
    render(
      <WordListsDiscoveryCard
        profile={makeProfile({ customWordLists: [] })}
        uid="u1"
        missionsCompletedCount={0}
        theme={TEST_THEME}
        onOpenImport={vi.fn()}
      />
    );
    expect(screen.queryByRole('region', { name: 'תרגול מילים להכתבה' })).not.toBeInTheDocument();
  });

  it('stays hidden when the learner already has an active word list', () => {
    render(
      <WordListsDiscoveryCard
        profile={makeProfile({ customWordLists: [ACTIVE_LIST] })}
        uid="u1"
        missionsCompletedCount={1}
        theme={TEST_THEME}
        onOpenImport={vi.fn()}
      />
    );
    expect(screen.queryByRole('region', { name: 'תרגול מילים להכתבה' })).not.toBeInTheDocument();
  });

  it('shows after Mission 1, opens importer on CTA click, and remembers dismissal', async () => {
    const user = userEvent.setup();
    const onOpenImport = vi.fn();
    render(
      <WordListsDiscoveryCard
        profile={makeProfile({ customWordLists: [] })}
        uid="u1"
        missionsCompletedCount={1}
        theme={TEST_THEME}
        onOpenImport={onOpenImport}
      />
    );

    expect(screen.getByText(/אפשר להדביק כאן את רשימת המילים מהמורה/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'תרגול מילים להכתבה' }));

    expect(onOpenImport).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('english_tutor_word_lists_discovery_dismissed_u1')).toBe('1');
    expect(screen.queryByRole('region', { name: 'תרגול מילים להכתבה' })).not.toBeInTheDocument();
  });

  it('dismisses when clicking "אחר כך"', async () => {
    const user = userEvent.setup();
    render(
      <WordListsDiscoveryCard
        profile={makeProfile({ customWordLists: [] })}
        uid="u1"
        missionsCompletedCount={2}
        theme={TEST_THEME}
        onOpenImport={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'אחר כך' }));
    expect(localStorage.getItem('english_tutor_word_lists_discovery_dismissed_u1')).toBe('1');
    expect(screen.queryByRole('region', { name: 'תרגול מילים להכתבה' })).not.toBeInTheDocument();
  });
});
