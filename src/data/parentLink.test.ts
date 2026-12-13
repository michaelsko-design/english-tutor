import { describe, expect, it } from 'vitest';
import { buildWeeklyReport } from './progressReport';
import {
  PARENT_CODE_ALPHABET,
  PARENT_CODE_LENGTH,
  buildParentMessageHe,
  buildParentUrl,
  buildChildGlance,
  buildReportSnapshot,
  generateParentCode,
  getInviteExpiry,
  isInviteExpired,
  isParentCode,
  isParentRoute,
  isParentSignupRoute,
  maskParentEmail,
  normalizeParentCode,
  parentLinkId,
  parseParentParam,
  snapshotContentKey,
  snapshotToProfile,
} from './parentLink';
import { makeProfile } from '../test/fixtures';

const NOW = new Date('2026-03-04T10:00:00.000Z');

describe('parent code', () => {
  it('has the right length and only alphabet letters', () => {
    const code = generateParentCode();
    expect(code).toHaveLength(PARENT_CODE_LENGTH);
    expect([...code].every((ch) => PARENT_CODE_ALPHABET.includes(ch))).toBe(true);
    expect(isParentCode(code)).toBe(true);
  });

  it('skips random bytes that would favor some letters', () => {
    const limit = 256 - (256 % PARENT_CODE_ALPHABET.length);
    const bytes = [limit, 255, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
    const code = generateParentCode(() => Uint8Array.from(bytes));
    expect(code).toBe([0, 1, 2, 3, 4, 5, 6, 7].map((i) => PARENT_CODE_ALPHABET[i]).join(''));
  });

  it('normalizes pasted codes', () => {
    expect(normalizeParentCode(' abcd-2345 ')).toBe('ABCD2345');
    expect(isParentCode('ABCD2345')).toBe(true);
    expect(isParentCode('ABCD234')).toBe(false);
    expect(isParentCode('ABCD234O')).toBe(false);
  });

  it('reads the code from the link, and tells the portal route apart', () => {
    expect(parseParentParam('?parent=abcd2345')).toBe('ABCD2345');
    expect(parseParentParam('?parent=bad')).toBeNull();
    expect(parseParentParam('?parent')).toBeNull();
    expect(parseParentParam('?invite=ABCD23')).toBeNull();
    expect(isParentRoute('?parent')).toBe(true);
    expect(isParentRoute('?parent=ABCD2345')).toBe(true);
    expect(isParentRoute('?invite=ABCD23')).toBe(false);
    expect(isParentSignupRoute('?parent&signup=1&src=wa-parents')).toBe(true);
    expect(isParentSignupRoute('?parent')).toBe(false);
    expect(isParentSignupRoute('?signup=1')).toBe(false);
    expect(buildParentUrl('https://app.example/', 'ABCD2345')).toBe('https://app.example/?parent=ABCD2345');
  });

  it('expires after seven days (a forwarded code still works)', () => {
    const expiresAtMs = getInviteExpiry(NOW);
    expect(new Date(expiresAtMs).toISOString()).toBe('2026-03-11T10:00:00.000Z');
    expect(isInviteExpired({ expiresAtMs }, new Date('2026-03-11T09:59:59.000Z'))).toBe(false);
    expect(isInviteExpired({ expiresAtMs }, new Date('2026-03-11T10:00:00.000Z'))).toBe(true);
  });

  it('hides most of the parent email', () => {
    expect(maskParentEmail('maya.cohen@gmail.com')).toBe('m***@gmail.com');
    expect(maskParentEmail(null)).toBe('');
    // A parent username account (2026-12-12) has no real email to show
    expect(maskParentEmail('dana.levi@peachnote.tutor.local')).toBe('d***');
    expect(maskParentEmail('no-at-sign')).toBe('');
  });

  it('writes the message in the sender\'s gender and falls back without a name', () => {
    expect(buildParentMessageHe('נועה', 'girl', 'ABCD2345', 'u')).toContain('נועה מבקשת');
    expect(buildParentMessageHe('דני', 'boy', 'ABCD2345', 'u')).toContain('דני מבקש ');
    expect(buildParentMessageHe(' ', 'girl', 'ABCD2345', 'u')).toContain('הילדה שלך מבקשת');
  });

  it('builds the link id from both uids', () => {
    expect(parentLinkId('p1', 'c1')).toBe('p1_c1');
  });
});

describe('report snapshot', () => {
  const profile = makeProfile({
    name: 'נועה',
    gender: 'girl',
    age: 9,
    schoolName: 'בית ספר',
    missionProgress: { 'g1-u1-m1': 3 },
    activityLog: [
      { dateStr: '2026-03-03', sessions: 2, voiceWords: 1, threeStarSessions: 1, xpEarned: 50, starsGained: 3, missionStars: { 'g1-u1-m1': 3 }, firstCompletedIds: ['g1-u1-m1'] },
    ],
  } as never);

  it('keeps only what the report reads', () => {
    const snapshot = buildReportSnapshot(profile, NOW);
    expect(Object.keys(snapshot).sort()).toEqual(
      ['activityLog', 'gender', 'gradeId', 'isShabbatObserver', 'missionProgress', 'name', 'preferredTier', 'stats', 'updatedAt']
    );
    expect(Object.keys(snapshot.stats).every((key) => !['diamonds', 'xp'].includes(key))).toBe(true);
    expect(JSON.stringify(snapshot)).not.toContain('בית ספר');
    expect(snapshot.updatedAt).toBe(NOW.toISOString());
  });

  it('has no undefined values, which Firestore rejects', () => {
    const snapshot = buildReportSnapshot(makeProfile({ stats: { ...makeProfile().stats, streakLastDateStr: undefined } }), NOW);
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('gives the same weekly report as the full profile', () => {
    const fromSnapshot = snapshotToProfile(buildReportSnapshot(profile, NOW));
    expect(buildWeeklyReport(fromSnapshot, '2026-03-01', '2026-03-04')).toEqual(
      buildWeeklyReport(profile, '2026-03-01', '2026-03-04')
    );
  });

  it('carries only the mastered deck words, and the report counts them the same', () => {
    const withDecks = {
      ...profile,
      deckWordMastery: {
        apple: { wordEn: 'apple', translationHe: 'תפוח', firstTryDays: ['2026-03-02', '2026-03-03'], masteredOn: '2026-03-03' },
        bread: { wordEn: 'bread', translationHe: 'לחם', firstTryDays: ['2026-03-03'] },
      },
    };
    const snapshot = buildReportSnapshot(withDecks, NOW);
    expect(Object.keys(snapshot.deckWordMastery ?? {})).toEqual(['apple']);
    expect(buildWeeklyReport(snapshotToProfile(snapshot), '2026-03-01', '2026-03-04')).toEqual(
      buildWeeklyReport(withDecks, '2026-03-01', '2026-03-04')
    );
  });

  it('carries only the exam day and the list count, and leaves them out when there are none', () => {
    expect('exam' in buildReportSnapshot(profile, NOW)).toBe(false);
    const withExam = {
      ...profile,
      examPrep: {
        id: 'p1', createdAt: '2026-03-01T00:00:00.000Z', gradeId: profile.gradeId, examDateStr: '2026-03-20',
        unitNumbers: [1], skills: ['vocabulary' as const], days: [],
      },
    };
    expect(buildReportSnapshot(withExam, NOW).exam).toEqual({ examDateStr: '2026-03-20', listCount: 0 });
  });

  it('ignores the publish time when comparing content', () => {
    const first = buildReportSnapshot(profile, NOW);
    const later = buildReportSnapshot(profile, new Date('2026-03-05T10:00:00.000Z'));
    expect(snapshotContentKey(first)).toBe(snapshotContentKey(later));
    const changed = buildReportSnapshot({ ...profile, missionProgress: {} }, NOW);
    expect(snapshotContentKey(changed)).not.toBe(snapshotContentKey(first));
  });
});

describe('child glance', () => {
  const snapshot = (overrides: object = {}) =>
    ({
      name: 'נועה', gender: 'girl', gradeId: 'grade-7', preferredTier: 'explorer', isShabbatObserver: true,
      stats: { level: 3, streakDays: 5, streakLastDateStr: '2026-03-04' }, missionProgress: {},
      activityLog: [
        { dateStr: '2026-02-27', sessions: 1 },
        { dateStr: '2026-03-02', sessions: 2 },
        { dateStr: '2026-03-03', sessions: 0 },
        { dateStr: '2026-03-04', sessions: 1 },
      ],
      updatedAt: '2026-03-04T10:00:00.000Z', ...overrides,
    }) as never;

  it('counts the practice days, active minutes and new words of this week (starting Sunday)', () => {
    // 2026-03-04 is a Wednesday: the week started on 03-01
    expect(buildChildGlance(snapshot(), '2026-03-04')).toEqual({
      level: 3,
      streakDays: 5,
      activeDaysThisWeek: 2,
      newWordsThisWeek: 0,
      activeMinutesThisWeek: 0,
      daysSinceActive: 0,
      exam: null,
    });
    const withTimeAndWords = snapshot({
      deckWordMastery: {
        apple: { wordEn: 'apple', translationHe: 'תפוח', firstTryDays: ['2026-03-02'], masteredOn: '2026-03-02' },
        book: { wordEn: 'book', translationHe: 'ספר', firstTryDays: ['2026-03-03'], masteredOn: '2026-03-03' },
      },
      activityLog: [
        { dateStr: '2026-02-27', sessions: 1, activeSeconds: 600 },
        { dateStr: '2026-03-02', sessions: 2, activeSeconds: 420 },
        { dateStr: '2026-03-04', sessions: 0, voiceWords: 3, activeSeconds: 180 },
      ],
    });
    expect(buildChildGlance(withTimeAndWords, '2026-03-04')).toMatchObject({
      activeDaysThisWeek: 2,
      newWordsThisWeek: 2,
      activeMinutesThisWeek: 10,
    });
    expect(buildChildGlance(snapshot(), '2026-03-06').daysSinceActive).toBe(2);
  });

  it('carries a coming exam from the snapshot, and drops one that has passed', () => {
    const withExam = snapshot({ exam: { examDateStr: '2026-03-10', listCount: 1 } });
    expect(buildChildGlance(withExam, '2026-03-04').exam).toEqual({ examDateStr: '2026-03-10', listCount: 1 });
    expect(buildChildGlance(withExam, '2026-03-11').exam).toEqual({ listCount: 1 });
  });

  it('ends the streak when the last streak day is more than two days back', () => {
    expect(buildChildGlance(snapshot(), '2026-03-06').streakDays).toBe(5);
    expect(buildChildGlance(snapshot(), '2026-03-07').streakDays).toBe(0);
  });

  it('has no last practice day for an empty log', () => {
    expect(buildChildGlance(snapshot({ activityLog: [] }), '2026-03-04').daysSinceActive).toBeNull();
  });
});
