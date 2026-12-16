import { describe, expect, it, vi } from 'vitest';
import type { FirestoreAdmin, PlainDocument } from './firestoreAdmin.js';
import {
  buildParentWeeklyEmail,
  runParentWeeklyEmails,
  signUnsubscribeToken,
  summarizeChildWeek,
  verifyUnsubscribeToken,
} from './parentWeeklyEmail.js';

describe('unsubscribe tokens', () => {
  const secret = 'test-secret-32-chars-minimum-1234';

  it('signs and verifies a parent uid', () => {
    const token = signUnsubscribeToken('parent_123', secret);
    expect(verifyUnsubscribeToken(token, secret)).toBe('parent_123');
  });

  it('rejects tampered or empty tokens', () => {
    const token = signUnsubscribeToken('parent_123', secret);
    expect(verifyUnsubscribeToken(`${token}x`, secret)).toBeNull();
    expect(verifyUnsubscribeToken('parent_999.' + token.split('.')[1], secret)).toBeNull();
    expect(verifyUnsubscribeToken('', secret)).toBeNull();
    expect(verifyUnsubscribeToken(token, 'wrong-secret')).toBeNull();
  });
});

describe('summarizeChildWeek', () => {
  it('returns never_logged_in when snapshot is null', () => {
    expect(summarizeChildWeek('נועה', null, '2026-12-16')).toEqual({
      childName: 'נועה',
      kind: 'never_logged_in',
    });
  });

  it('returns quiet when no activity occurred in the last 7 days', () => {
    const fields = {
      activityLog: [{ dateStr: '2026-12-01', sessions: 3, activeSeconds: 300 }],
    };
    expect(summarizeChildWeek('נועה', fields, '2026-12-16')).toEqual({
      childName: 'נועה',
      kind: 'quiet',
    });
  });

  it('aggregates active days, sessions, gender, and minutes within the 7-day window', () => {
    const fields = {
      gender: 'girl',
      activityLog: [
        { dateStr: '2026-12-09', sessions: 5, activeSeconds: 600 }, // outside 7-day window (10..16)
        { dateStr: '2026-12-10', sessions: 2, activeSeconds: 180 },
        { dateStr: '2026-12-15', sessions: 3, activeSeconds: 240 },
      ],
    };
    expect(summarizeChildWeek('נועה', fields, '2026-12-16')).toEqual({
      childName: 'נועה',
      kind: 'active',
      gender: 'girl',
      activeDays: 2,
      missionsCount: 5,
      activeMinutes: 7,
    });
  });
});

describe('buildParentWeeklyEmail', () => {
  it('renders all 3 variants cleanly with gender inflection, unsubscribe link, and zero Pro/pricing pitches', () => {
    const built = buildParentWeeklyEmail({
      children: [
        { childName: 'נועה', kind: 'active', gender: 'girl', activeDays: 3, missionsCount: 6, activeMinutes: 14 },
        { childName: 'דניאל', kind: 'quiet' },
        { childName: 'איתי', kind: 'never_logged_in' },
      ],
      appOrigin: 'https://englishvibe.co.il',
      unsubscribeUrl: 'https://englishvibe.co.il/api/streak-reminder?unsubscribe=tok',
    });

    expect(built.subject).toBe('השבוע של נועה, דניאל ואיתי באנגלית 🌟');
    expect(built.html).toContain('dir="rtl"');
    expect(built.html).toContain('תרגלה');
    expect(built.html).toContain('ב-3 ימים');
    expect(built.html).toContain('היה שבוע רגוע ב-EnglishVibe');
    expect(built.html).toContain('ניסיון ראשון קצר');
    expect(built.html).toContain('https://englishvibe.co.il/?open=word-lists');
    expect(built.html).toContain('https://englishvibe.co.il/api/streak-reminder?unsubscribe=tok');
    expect(built.text).toContain('https://englishvibe.co.il/api/streak-reminder?unsubscribe=tok');

    // No Pro or pricing pitch anywhere
    for (const forbidden of ['Pro', '₪', 'מנוי', 'תשלום', 'כסף']) {
      expect(built.html).not.toContain(forbidden);
      expect(built.text).not.toContain(forbidden);
    }
  });

  it('omits minutes when activeMinutes < 2 and uses ביום אחד for 1 day', () => {
    const built = buildParentWeeklyEmail({
      children: [{ childName: 'Maya', kind: 'active', gender: 'girl', activeDays: 1, missionsCount: 6, activeMinutes: 0 }],
      appOrigin: 'https://englishvibe.co.il',
      unsubscribeUrl: 'https://englishvibe.co.il/api/streak-reminder?unsubscribe=tok',
    });
    expect(built.subject).toBe('השבוע של Maya באנגלית 🌟');
    expect(built.html).toContain('ב-7 הימים האחרונים Maya תרגלה <strong>ביום אחד</strong> (6 משימות)');
    expect(built.html).not.toContain('דקות');
  });

  it('formats 2 English names and 4 Hebrew names in the subject', () => {
    const twoEn = buildParentWeeklyEmail({
      children: [
        { childName: 'Maya', kind: 'active', gender: 'girl', activeDays: 1, missionsCount: 6, activeMinutes: 0 },
        { childName: 'Eden', kind: 'never_logged_in' },
      ],
      appOrigin: 'https://englishvibe.co.il',
      unsubscribeUrl: 'https://englishvibe.co.il/api/streak-reminder?unsubscribe=tok',
    });
    expect(twoEn.subject).toBe('השבוע של Maya ו-Eden באנגלית 🌟');

    const fourHe = buildParentWeeklyEmail({
      children: [
        { childName: 'נועה', kind: 'quiet' },
        { childName: 'דניאל', kind: 'quiet' },
        { childName: 'איתי', kind: 'quiet' },
        { childName: 'תמר', kind: 'quiet' },
      ],
      appOrigin: 'https://englishvibe.co.il',
      unsubscribeUrl: 'https://englishvibe.co.il/api/streak-reminder?unsubscribe=tok',
    });
    expect(fourHe.subject).toBe('השבוע של נועה, דניאל, איתי ותמר באנגלית 🌟');
  });
});

describe('runParentWeeklyEmails', () => {
  it('sends to eligible parents, skips opt-outs, username parents, test users, and recent sends', async () => {
    const commit = vi.fn().mockResolvedValue(undefined);
    const admin = {
      listDocuments: vi.fn(async (collection: string): Promise<PlainDocument[]> => {
        if (collection === 'parents') {
          return [
            { id: 'p_active', fields: {} },
            { id: 'p_optout', fields: {} },
            { id: 'p_recent', fields: {} },
            { id: 'p_username', fields: {} },
            { id: 'p_tester', fields: {} },
          ];
        }
        if (collection === 'parentLinks') {
          return [
            { id: 'l1', fields: { parentUid: 'p_active', childUid: 'c1', childName: 'נועה' } },
            { id: 'l2', fields: { parentUid: 'p_optout', childUid: 'c2', childName: 'דן' } },
            { id: 'l3', fields: { parentUid: 'p_recent', childUid: 'c3', childName: 'יעל' } },
            { id: 'l4', fields: { parentUid: 'p_username', childUid: 'c4', childName: 'תמר' } },
            { id: 'l5', fields: { parentUid: 'p_tester', childUid: 'c5', childName: 'בדיקה' } },
          ];
        }
        if (collection === 'testUsers') return [{ id: 'p_tester', fields: {} }];
        if (collection === 'parentEmailState') {
          return [
            { id: 'p_optout', fields: { optedOut: true } },
            { id: 'p_recent', fields: { optedOut: false, lastSentDateStr: '2026-12-14' } },
          ];
        }
        return [];
      }),
      listFieldsOf: vi.fn(async () => [
        { id: 'c1', fields: { activityLog: [{ dateStr: '2026-12-15', sessions: 2, activeSeconds: 180 }] } },
      ]),
      commit,
    } as unknown as FirestoreAdmin;

    const sendEmail = vi.fn().mockResolvedValue({ ok: true, id: 'em_1' });
    const result = await runParentWeeklyEmails({
      admin,
      lookupAuthEmails: vi.fn(async () =>
        new Map<string, string | null>([
          ['p_active', 'mom@gmail.com'],
          ['p_username', 'parent1@peachnote.tutor.local'],
        ])
      ),
      appOrigin: 'https://englishvibe.co.il',
      unsubscribeSecret: 'secret-123',
      nowMs: Date.parse('2026-12-16T14:00:00Z'),
      sendEmail,
    });

    expect(result).toEqual({
      sent: 1,
      skippedOptOut: 1,
      skippedNoEmail: 1,
      skippedAlreadySent: 1,
      failed: 0,
    });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe('mom@gmail.com');
    expect(commit).toHaveBeenCalledWith([
      {
        collection: 'parentEmailState',
        id: 'p_active',
        fields: expect.objectContaining({ optedOut: false, lastSentDateStr: '2026-12-16' }),
        mergeFields: ['optedOut', 'lastSentDateStr', 'lastSentAt'],
      },
    ]);
  });

  it('sends only to onlyUid (bypassing testUsers and 5-day dedupe) when specified', async () => {
    const commit = vi.fn().mockResolvedValue(undefined);
    const admin = {
      listDocuments: vi.fn(async (collection: string): Promise<PlainDocument[]> => {
        if (collection === 'parents') return [{ id: 'p_tester', fields: {} }, { id: 'p_other', fields: {} }];
        if (collection === 'parentLinks') {
          return [
            { id: 'l1', fields: { parentUid: 'p_tester', childUid: 'c1', childName: 'Maya' } },
            { id: 'l2', fields: { parentUid: 'p_other', childUid: 'c2', childName: 'Other' } },
          ];
        }
        if (collection === 'testUsers') return [{ id: 'p_tester', fields: {} }];
        if (collection === 'parentEmailState') return [{ id: 'p_tester', fields: { optedOut: false, lastSentDateStr: '2026-12-16' } }];
        return [];
      }),
      listFieldsOf: vi.fn(async () => [{ id: 'c1', fields: { gender: 'girl', activityLog: [{ dateStr: '2026-12-15', sessions: 6, activeSeconds: 0 }] } }]),
      commit,
    } as unknown as FirestoreAdmin;

    const sendEmail = vi.fn().mockResolvedValue({ ok: true, id: 'em_test' });
    const res = await runParentWeeklyEmails({
      admin,
      lookupAuthEmails: vi.fn(async () => new Map([['p_tester', 'michaelsko@gmail.com']])),
      appOrigin: 'https://englishvibe.co.il',
      unsubscribeSecret: 'secret-123',
      nowMs: Date.parse('2026-12-16T14:00:00Z'),
      sendEmail,
      onlyUid: 'p_tester',
    });

    expect(res).toEqual({ sent: 1, skippedOptOut: 0, skippedNoEmail: 0, skippedAlreadySent: 0, failed: 0 });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe('michaelsko@gmail.com');
  });
});
