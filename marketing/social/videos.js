/**
 * The storyboards. Times are seconds. A shot is a capture in shots/<folder>: `from` is how far below
 * the sheet's top edge the card starts (CSS px of the app), `pan` scrolls it to another place.
 * `cut` switches at once (the same screen going on); other shots fade in.
 */
/** Sentences of one continuous recording: [from, to] in the file, and when each is heard. Only the pauses between them change. */
const sentences = (file, volume, list) => list.map(([start, end, at]) => ({ file, volume, start, end, at }));

window.VIDEOS = {
  'v01-dictation-grade4': () => {
    const meta = window.SHOT_META.wordlist;
    const step = (kind, word) => meta.steps.find((s) => s.kind === kind && s.word === word);
    // The scenes follow the narration (voice/vo/v1-full-1.mp3)
    const TYPE_FROM = 3.65;
    const TYPE_TO = 5.6;
    const SAVE_AT = 6.2;
    const MATCH_AT = 6.6;
    const MATCH_OK = 7.55;
    const SPELL_AT = 8.4;
    const LETTER_S = 0.21;
    const VOICE_AT = 11;
    const MIC_AT = 11.5;
    const VOICE_OK = 12.5;
    const RESULT_AT = 13.2;
    const END_AT = 15.1;
    const typed = Array.from({ length: meta.typeFrames }, (_, i) => ({
      img: `type-${String(i + 1).padStart(3, '0')}`, at: TYPE_FROM + ((TYPE_TO - TYPE_FROM) * (i + 1)) / meta.typeFrames, from: 0, cut: true,
    }));
    const spell = step('spell', 'school');
    const letterAt = spell.taps.map((_, i) => SPELL_AT + 0.5 + i * LETTER_S);
    const checkAt = letterAt[letterAt.length - 1] + 0.4;
    return {
      folder: 'wordlist', duration: 18.6, isPhone: true,
      // The filmed opening (hook3d/): Flow's take with the real app laid on the phone
      hook: { film: 'hooks/v01-film', frames: 100, until: 3.2, lines: [
        { from: 0, to: 1.4, html: 'הכתבה באנגלית<br><mark>מחר?</mark>' }, { from: 1.45, to: 2.5, html: 'ככה מתרגלים<br><mark>בלי לריב</mark>' }] },
      endAt: END_AT,
      captions: [
        { at: 3.7, html: 'מקלידים את הרשימה<br>מבית הספר' },
        { at: MATCH_AT, html: 'מתרגלים <mark>פירוש</mark>' },
        { at: SPELL_AT, html: 'מתרגלים <mark>איות</mark>' },
        { at: VOICE_AT, html: 'ואומרים <mark>בקול</mark>' },
        { at: RESULT_AT, html: '<mark>5 דקות ביום</mark>' },
      ],
      shots: [
        { img: 'type-000', at: 0, from: 0 },
        ...typed,
        { img: 'type-done', at: TYPE_TO + 0.05, from: 0, cut: true },
        { img: 'match-friend-0', at: MATCH_AT, from: 0 },
        { img: 'match-friend-ok', at: MATCH_OK, from: 0, cut: true },
        { img: 'spell-school-0', at: SPELL_AT, from: 0 },
        ...letterAt.map((at, i) => ({ img: `spell-school-${i + 1}`, at, from: 0, cut: true })),
        { img: 'spell-school-ok', at: checkAt, from: 0, cut: true },
        { img: 'voice-happy-0', at: VOICE_AT, from: 0 },
        { img: 'voice-happy-1', at: MIC_AT, from: 0, cut: true },
        { img: 'voice-happy-ok', at: VOICE_OK, from: 0, cut: true },
        { img: 'result', at: RESULT_AT, from: 0 },
      ],
      taps: [
        { at: SAVE_AT, box: meta.saveBox },
        { at: MATCH_OK, box: step('match', 'friend').tapBox },
        ...letterAt.map((at, i) => ({ at, box: spell.taps[i], quick: true })),
        { at: checkAt, box: spell.checkBox },
        { at: MIC_AT, box: step('voice', 'happy').micBox },
      ],
      rings: [],
      hops: [MATCH_OK, checkAt, VOICE_OK, RESULT_AT],
      confetti: [RESULT_AT + 0.1, END_AT + 0.1],
      // Our own beat (music/makeBeat.py): it drops with the second sentence, and a bar starts with the end card
      music: { file: 'music/v01-beat.wav', volume: 0.36 },
      narration: sentences('voice/vo/v1-full-1.mp3', 1.3, [
        [0.2, 1.55, 0.03], [1.67, 3.34, 1.47], [3.4, 6.58, 3.35], [6.6, 8.2, 6.65], [8.32, 9.96, 8.5],
        [9.97, 11.5, 11.1], [11.6, 12.86, 13.3], [12.91, 13.64, 15.25], [13.71, 15.28, 16]]),
      sounds: [
        ...Array.from({ length: 8 }, (_, i) => ({ name: 'tap', at: TYPE_FROM + (i * (TYPE_TO - TYPE_FROM)) / 8, volume: 0.2 })),
        { name: 'tap', at: SAVE_AT }, { name: 'correct', at: MATCH_OK },
        ...letterAt.map((at) => ({ name: 'tap', at })), { name: 'correct', at: checkAt },
        { name: 'tap', at: MIC_AT }, { name: 'correct', at: VOICE_OK }, { name: 'celebrate', at: RESULT_AT + 0.05 }, { name: 'star', at: END_AT + 0.1 },
      ],
    };
  },

  'v02-daily-mission': () => {
    const meta = window.SHOT_META['mission-explorer'];
    const [word, sentence] = meta.steps;
    // The scenes follow the narration (voice/vo/v2-full-2.mp3)
    const FILM_FRAMES = 95;
    const PLAY_AT = 4.6;
    const WORD_AT = 6.3;
    const WORD_OK = 7.15;
    const SENTENCE_AT = 7.95;
    const WORD_S = 0.25;
    const DIAMONDS_AT = 10.2;
    const PRIZE_AT = 11.75;
    const ROOM_AT = 12.75;
    const END_AT = 14.2;
    const wordAt = sentence.taps.map((_, i) => SENTENCE_AT + 0.35 + i * WORD_S);
    const checkAt = wordAt[wordAt.length - 1] + 0.4;
    return {
      folder: 'mission-explorer', duration: 17.4, isPhone: true,
      // The filmed opening (hook3d/): Flow's take with the "5" and the real app laid on it
      hook: { film: 'hooks/v02-film', volume: 2, frames: FILM_FRAMES, until: FILM_FRAMES / 30, lines: [
        { from: 0, to: 1.44, size: 126, html: '<mark>5 דקות</mark> ביום' }, { from: 1.5, to: 2.25, size: 126, html: 'זה <mark>הכול!</mark>' }] },
      endAt: END_AT,
      captions: [
        { at: 3.5, html: 'כל יום <mark>משימה קצרה</mark>' },
        { at: PLAY_AT + 0.1, html: 'משימות <mark>כמו משחק</mark>' },
        { at: WORD_AT, html: 'מזהים מילה<br><mark>לפי תמונה</mark>' },
        { at: SENTENCE_AT, html: 'בונים <mark>משפט שלם</mark><br>באנגלית' },
        { at: DIAMONDS_AT, html: 'אוספים <mark>יהלומים</mark>' },
        { at: PRIZE_AT, html: 'ומקבלים <mark>פרס!</mark>' },
      ],
      shots: [
        { img: 'home', at: 0, isWhole: true },
        { img: 'intro', at: PLAY_AT, isWhole: true },
        { img: 'step1-0', at: WORD_AT, isWhole: true },
        { img: 'step1-ok', at: WORD_OK, isWhole: true, cut: true },
        { img: 'step2-0', at: SENTENCE_AT, isWhole: true },
        ...wordAt.map((at, i) => ({ img: `step2-${i + 1}`, at, isWhole: true, cut: true })),
        { img: 'step2-ok', at: checkAt, isWhole: true, cut: true },
        { img: 'victory', at: DIAMONDS_AT, isWhole: true },
        { img: 'victory-gift', at: PRIZE_AT, isWhole: true },
        { img: 'room-final', at: ROOM_AT, isWhole: true },
      ],
      taps: [
        { at: PLAY_AT, box: meta.playBox },
        { at: WORD_AT - 0.1, box: meta.startBox },
        { at: WORD_OK, box: word.taps[0] },
        ...wordAt.map((at, i) => ({ at, box: sentence.taps[i], quick: true })),
        { at: checkAt, box: sentence.checkBox },
      ],
      rings: [
        { from: 4.95, to: 5.85, box: { x: 62, y: 286, width: 266, height: 30 } },
        { from: DIAMONDS_AT + 0.25, to: PRIZE_AT - 0.1, box: { x: 139, y: 564, width: 112, height: 124 } },
        { from: PRIZE_AT + 0.2, to: ROOM_AT - 0.05, box: { x: 24, y: 568, width: 342, height: 70 } },
        { from: ROOM_AT + 0.25, to: END_AT - 0.1, box: { x: 234, y: 104, width: 54, height: 64 } },
      ],
      hops: [WORD_OK, checkAt, DIAMONDS_AT, PRIZE_AT + 0.1],
      confetti: [DIAMONDS_AT + 0.1, END_AT + 0.1],
      // Our own beat (music/makeBeat.py): it drops as the phone lands, and a bar starts with the end card
      music: { file: 'music/v02-beat.wav', volume: 0.42 },
      narration: sentences('voice/vo/v2-full-2.mp3', 1.3, [
        [0.23, 1.7, 0.02], [1.82, 2.46, 1.5], [2.54, 6.02, 2.85], [6.06, 9.06, 6.42], [9.08, 10.09, 10.25],
        [10.16, 11.28, 11.8], [11.44, 12.28, 14.3], [12.33, 13.57, 15.15]]),
      sounds: [
        { name: 'tap', at: PLAY_AT }, { name: 'tap', at: WORD_AT - 0.1 }, { name: 'correct', at: WORD_OK },
        ...wordAt.map((at) => ({ name: 'tap', at })), { name: 'correct', at: checkAt },
        { name: 'celebrate', at: DIAMONDS_AT + 0.05 }, { name: 'star', at: PRIZE_AT + 0.1 }, { name: 'star', at: END_AT + 0.1 },
      ],
    };
  },

  'v03-weekly-report': () => {
    const meta = window.SHOT_META.report;
    // The scenes follow the narration (voice/vo/v3-full-1.mp3)
    const FILM_FRAMES = 101;
    const OPEN_AT = 4.75;
    const PROGRESS_AT = 6.8;
    const WORDS_AT = 8.45;
    const SHARE_AT = 10.8;
    const SHARE_TAP_AT = 11.9;
    const END_AT = 13.1;
    return {
      folder: 'report', duration: 16.6, isPhone: true,
      // The filmed opening (hook3d/): Flow's take with the days' letters and the real app laid on it
      hook: { film: 'hooks/v03-film', frames: FILM_FRAMES, until: FILM_FRAMES / 30, lines: [
        { from: 0, to: 1.4, size: 108, html: 'מה הם תרגלו<br><mark>השבוע?</mark>' }, { from: 1.42, to: 2.55, size: 98, html: 'בלי לעמוד <mark>מעל הראש</mark>' }] },
      endAt: END_AT,
      captions: [
        { at: 3.65, html: 'פותחים את<br><mark>הדוח להורים</mark>' },
        { at: OPEN_AT + 0.1, html: 'ורואים <mark>איך היה השבוע</mark>' },
        { at: PROGRESS_AT + 0.1, html: 'כמה הם <mark>התקדמו</mark>' },
        { at: WORDS_AT + 0.05, html: 'אילו <mark>מילים חדשות</mark><br>הם כבר יודעים' },
        { at: SHARE_AT, html: 'ואפשר לשתף<br><mark>גם בוואטסאפ</mark>' },
      ],
      shots: [
        { img: 'home-tile', at: 0, from: 0, isWhole: true },
        // The report scrolls inside the phone, as far as the app lets it (497)
        { img: 'report-phone', at: OPEN_AT, from: 0, scroll: { tall: 'report-tall', top: 79, radius: 24 }, pans: [{ to: 375, at: PROGRESS_AT - 0.1, dur: 0.7 }, { to: 497, at: WORDS_AT, dur: 0.55 }] },
      ],
      taps: [{ at: OPEN_AT - 0.2, box: meta.tileBox }, { at: SHARE_TAP_AT, box: meta.shareBox }],
      rings: [
        { from: 5.05, to: 5.95, box: { x: 38, y: 525, width: 314, height: 70 } },
        { from: 6, to: 6.65, box: { x: 198, y: 604, width: 153, height: 66 } },
        { from: 7.45, to: 8.35, box: { x: 198, y: 966, width: 153, height: 66 } },
        { from: 9.1, to: 10.6, box: { x: 32, y: 1179.5, width: 326, height: 262 } },
      ],
      hops: [6, SHARE_TAP_AT],
      confetti: [END_AT + 0.1],
      // Our own beat (music/makeBeat.py): it drops with the second sentence, and a bar starts with the end card
      music: { file: 'music/v03-beat.wav', volume: 0.52 },
      narration: sentences('voice/vo/v3-full-1.mp3', 1.3, [
        [0.2, 1.45, 0.05], [1.49, 3.2, 1.73], [3.31, 5.62, 3.8], [5.65, 6.55, 7], [6.56, 8.26, 8.75],
        [8.31, 10.05, 10.85], [10.12, 10.8, 13.25], [10.85, 12.33, 13.98]]),
      sounds: [
        ...[0.6, 0.73, 1.33, 1.53, 1.7].map((at) => ({ name: 'tap', at, volume: 0.3 })),
        { name: 'tap', at: OPEN_AT - 0.2 }, { name: 'star', at: 6, volume: 0.6 }, { name: 'tap', at: PROGRESS_AT, volume: 0.25 }, { name: 'tap', at: WORDS_AT, volume: 0.25 },
        { name: 'tap', at: SHARE_TAP_AT }, { name: 'correct', at: SHARE_TAP_AT + 0.1 }, { name: 'star', at: END_AT + 0.1 },
      ],
    };
  },

  'v04-closing-gaps': () => {
    const meta = window.SHOT_META.placement;
    const [, , known, unknown] = meta.questions;
    // The scenes follow the narration (voice/vo/v4-full-1.mp3)
    const FILM_FRAMES = 121;
    const TEST_AT = 5.3;
    const KNOWN_AT = 6.05;
    const HARD_AT = 6.65;
    const UNKNOWN_AT = 7.3;
    const RESULT_AT = 7.7;
    const LESSON_AT = 9;
    const TRY_AT = 10.75;
    const TRY_OK = 11.6;
    const MAP_AT = 12.85;
    const MAP_DONE_AT = 13.75;
    const END_AT = 15.2;
    return {
      folder: 'placement', duration: 18.6, isPhone: true, mascot: 'teen',
      // The filmed opening (hook3d/): Flow's take with the grades on the books and the real app on the phone
      hook: { film: 'hooks/v04-film', frames: FILM_FRAMES, until: FILM_FRAMES / 30, lines: [
        { from: 0, to: 2.2, size: 104, html: 'בחטיבה האנגלית<br><mark>קופצת רמה</mark>' }, { from: 2.55, to: 3.7, size: 104, html: 'מתחילים<br><mark>מהרמה האמיתית</mark>' }] },
      endAt: END_AT,
      captions: [
        { at: 4.35, html: 'עם <mark>הסברים בעברית</mark>' },
        { at: TEST_AT + 0.1, html: '<mark>מבחן רמה</mark> קצר' },
        { at: RESULT_AT + 0.05, html: 'מראה <mark>מאיפה להתחיל</mark>' },
        { at: LESSON_AT + 0.05, html: 'שיעור קצרצר<br><mark>מסביר את הכלל</mark>' },
        { at: TRY_AT + 0.05, html: '<mark>עונים נכון</mark>' },
        { at: MAP_AT + 0.05, html: 'ומתקדמים<br><mark>משימה אחרי משימה</mark>' },
      ],
      shots: [
        { img: 'test-intro', at: 0, isWhole: true },
        { img: 'test3-0', at: TEST_AT, isWhole: true },
        { img: 'test3-ok', at: KNOWN_AT, isWhole: true, cut: true },
        { img: 'test4-0', at: HARD_AT, isWhole: true },
        { img: 'test4-ok', at: UNKNOWN_AT, isWhole: true, cut: true },
        { img: 'result', at: RESULT_AT, isWhole: true },
        { img: 'lesson-idea', at: LESSON_AT, isWhole: true },
        { img: 'lesson-try-0', at: TRY_AT, isWhole: true },
        { img: 'lesson-try-ok', at: TRY_OK, isWhole: true, cut: true },
        { img: 'map-grade7', at: MAP_AT, isWhole: true },
        { img: '../placement-map/map-up6', at: MAP_DONE_AT, isWhole: true },
      ],
      taps: [
        { at: TEST_AT - 0.05, box: meta.testStartBox },
        { at: KNOWN_AT, box: known.tap },
        { at: UNKNOWN_AT, box: unknown.tap },
        { at: LESSON_AT - 0.05, box: meta.acceptBox },
        { at: TRY_OK, box: meta.ridesBox },
      ],
      rings: [
        { from: RESULT_AT + 0.2, to: LESSON_AT - 0.35, box: { x: 21, y: 197, width: 332, height: 106 } },
        { from: LESSON_AT + 0.5, to: TRY_AT - 0.1, box: { x: 81, y: 362, width: 228, height: 56 } },
        { from: TRY_OK + 0.35, to: MAP_AT - 0.05, box: { x: 16, y: 496, width: 358, height: 58 } },
      ],
      hops: [KNOWN_AT, RESULT_AT, TRY_OK, MAP_DONE_AT],
      confetti: [MAP_DONE_AT + 0.05, END_AT + 0.1],
      // Our own beat (music/makeBeat.py): it drops as the yellow steps land, and a bar starts with the end card
      music: { file: 'music/v04-beat.wav', volume: 0.42 },
      narration: sentences('voice/vo/v4-full-1.mp3', 1.3, [
        [0.22, 2.32, 0.03], [2.5, 5.32, 2.58], [5.58, 7.92, 5.75], [7.98, 9.84, 9],
        [9.86, 10.6, 11.35], [10.61, 12.9, 12.82], [13.12, 13.95, 15.3], [13.98, 15.46, 16.2]]),
      sounds: [
        { name: 'tap', at: TEST_AT - 0.05 }, { name: 'correct', at: KNOWN_AT }, { name: 'tap', at: UNKNOWN_AT }, { name: 'star', at: RESULT_AT + 0.05 },
        { name: 'tap', at: LESSON_AT - 0.05 }, { name: 'correct', at: TRY_OK }, { name: 'celebrate', at: MAP_DONE_AT }, { name: 'star', at: END_AT + 0.1 },
      ],
    };
  },

  'v05-exam': () => {
    const meta = window.SHOT_META.exam;
    // The scenes follow the narration (voice/vo/v5-full-1.mp3)
    const FILM_FRAMES = 132;
    const FLIP_AT = 2.5;
    const UNITS_AT = 5.05;
    const TOPICS_AT = 5.5;
    const PLAN_AT = 5.98;
    const DAY_AT = 6.8;
    const DAY_OK = 7.35;
    const PLAN_DONE_AT = 7.95;
    const MOCK_AT = 8.7;
    const MOCK_OK = 9.25;
    const RESULT_AT = 9.8;
    const CERTIFICATE_AT = 10.5;
    const END_AT = 12.1;
    return {
      folder: 'exam', duration: 15.9, isPhone: true, mascot: 'teen',
      endNote: 'תוכנית ההכנה המלאה: ב-Pro',
      // The filmed opening (hook3d/): Flow's take with the days, the word and the real app laid on, and the ring's flip
      hook: { film: 'hooks/v05-film', frames: FILM_FRAMES, until: FILM_FRAMES / 30, lines: [
        { from: 0, to: 1.55, size: 104, html: 'המבחן <mark>מתקרב?</mark>' }, { from: 1.75, to: 3.35, size: 92, html: 'תוכנית הכנה יומית<br><mark>עד היום הגדול!</mark>' }] },
      endAt: END_AT,
      captions: [
        { at: 4.4, html: 'בוחרים את<br><mark>תאריך המבחן</mark>' },
        { at: PLAN_AT + 0.05, html: 'ומקבלים <mark>תרגול</mark><br><mark>קצר לכל יום!</mark>' },
        { at: PLAN_DONE_AT + 0.2, html: 'בסוף עוברים<br><mark>מבחן לדוגמה</mark>' },
        { at: RESULT_AT + 0.15, html: 'ומקבלים תעודת<br><mark>מוכנים למבחן!</mark>' },
      ],
      shots: [
        { img: 'setup-1', at: 0, isWhole: true },
        { img: 'setup-2', at: UNITS_AT, isWhole: true, cut: true },
        { img: 'setup-3', at: TOPICS_AT, isWhole: true, cut: true },
        { img: 'plan-0', at: PLAN_AT, isWhole: true },
        { img: 'day-0-0', at: DAY_AT, isWhole: true },
        { img: 'day-0-ok', at: DAY_OK, isWhole: true, cut: true },
        { img: 'plan-done', at: PLAN_DONE_AT, isWhole: true },
        { img: 'mock-0-0', at: MOCK_AT, isWhole: true },
        { img: 'mock-0-ok', at: MOCK_OK, isWhole: true, cut: true },
        { img: 'result', at: RESULT_AT, isWhole: true },
        { img: 'certificate', at: CERTIFICATE_AT, isWhole: true },
      ],
      taps: [
        { at: UNITS_AT, box: { x: 25, y: 334, width: 340, height: 84 } }, { at: PLAN_AT - 0.05, box: meta.buildBox }, { at: DAY_AT - 0.05, box: meta.startDayBox },
        { at: DAY_OK, box: meta.questions[0].tap }, { at: MOCK_AT - 0.05, box: meta.startMockBox }, { at: MOCK_OK, box: meta.mockTaps[0] }, { at: CERTIFICATE_AT - 0.05, box: meta.toCertificateBox },
      ],
      rings: [
        { from: 4.5, to: UNITS_AT - 0.1, box: meta.dateBox },
        { from: PLAN_AT + 0.2, to: DAY_AT - 0.1, box: { x: 24, y: 317, width: 342, height: 368 } },
        { from: RESULT_AT + 0.15, to: CERTIFICATE_AT - 0.1, box: { x: 140, y: 226, width: 110, height: 60 } },
        { from: CERTIFICATE_AT + 0.4, to: END_AT - 0.1, box: { x: 28, y: 210, width: 334, height: 430 } },
      ],
      hops: [DAY_OK, MOCK_OK, CERTIFICATE_AT + 0.1],
      confetti: [CERTIFICATE_AT + 0.1, END_AT + 0.1],
      // Our own beat (music/makeBeat.py): it drops as the ring turns green, and a bar starts with the end card
      music: { file: 'music/v05-beat.wav', volume: 0.42 },
      // The joined sentences are played as recorded, never cut in the middle of a breath
      narration: sentences('voice/vo/v5-full-1.mp3', 1.3, [
        [0.2, 1.3, 0.03], [1.38, 3.72, 1.75], [3.95, 7.42, 4.47], [7.66, 11.18, 8.25], [11.5, 12.36, 12.2], [12.48, 13.99, 13.15]]),
      sounds: [
        { name: 'tap', at: 0.27 }, { name: 'star', at: FLIP_AT + 0.25, volume: 0.7 }, { name: 'tap', at: UNITS_AT }, { name: 'tap', at: PLAN_AT - 0.05 }, { name: 'tap', at: DAY_AT - 0.05 },
        { name: 'correct', at: DAY_OK }, { name: 'tap', at: MOCK_AT - 0.05 }, { name: 'correct', at: MOCK_OK }, { name: 'tap', at: CERTIFICATE_AT - 0.05 }, { name: 'celebrate', at: CERTIFICATE_AT }, { name: 'star', at: END_AT + 0.1 },
      ],
    };
  },
  'v08-room': () => {
    const meta = window.SHOT_META.room;
    // The scenes follow the narration (voice/vo/v8-full-2.mp3)
    const FILM_FRAMES = 115;
    const DIAMONDS_AT = 3.95;
    const SHOP_AT = 5.15;
    const BUY_AT = 6.2;
    const SAY_AT = 6.95;
    const MIC_AT = 7.45;
    const SAID_AT = 8.3;
    const ROOM_AT = 8.95;
    const FOX_AT = 10.25;
    const FOX_BUY_AT = 11.05;
    const FOX_HOME_AT = 11.25;
    const END_AT = 12.75;
    return {
      folder: 'room', duration: 16, isPhone: true,
      // The filmed opening (hook3d/): Flow's take with the real app laid on the phone
      hook: { film: 'hooks/v08-film', frames: FILM_FRAMES, until: FILM_FRAMES / 30, lines: [
        { from: 0, to: 2.5, size: 104, html: 'למה הם חוזרים<br><mark>לתרגל לבד?</mark>' }, { from: 2.75, to: 3.38, size: 104, html: 'כי במשימות…' }] },
      endAt: END_AT,
      captions: [
        { at: DIAMONDS_AT, html: 'אוספים <mark>יהלומים!</mark>' },
        { at: SHOP_AT + 0.05, html: 'קונים <mark>פריט חדש</mark><br>לחדר' },
        { at: SAY_AT + 0.05, html: 'אומרים את השם<br><mark>באנגלית</mark>' },
        { at: ROOM_AT, html: 'והוא <mark>נכנס לחדר!</mark>' },
        { at: FOX_AT + 0.05, html: 'ויש גם<br><mark>דמויות חדשות!</mark>' },
      ],
      shots: [
        { img: 'room-0', at: 0, isWhole: true },
        { img: '../mission-explorer/victory', at: DIAMONDS_AT, isWhole: true },
        { img: 'shop-bike', at: SHOP_AT, isWhole: true },
        { img: 'shop-bike-ok', at: BUY_AT + 0.08, isWhole: true, cut: true },
        { img: 'say-0', at: SAY_AT, isWhole: true },
        { img: 'say-1', at: MIC_AT + 0.05, isWhole: true, cut: true },
        { img: 'say-ok', at: SAID_AT, isWhole: true, cut: true },
        { img: 'room-1', at: ROOM_AT, isWhole: true },
        { img: 'shop-fox', at: FOX_AT, isWhole: true },
        { img: 'room-2', at: FOX_HOME_AT, isWhole: true },
      ],
      taps: [
        { at: BUY_AT, box: meta.bikeBuyBox }, { at: MIC_AT, box: meta.sayBox },
        { at: ROOM_AT - 0.1, box: meta.putBox }, { at: FOX_BUY_AT, box: meta.foxBuyBox },
      ],
      rings: [
        { from: DIAMONDS_AT + 0.2, to: SHOP_AT - 0.1, box: { x: 139, y: 564, width: 112, height: 124 } },
        { from: SHOP_AT + 0.25, to: BUY_AT - 0.1, box: meta.bikeCardBox },
        { from: ROOM_AT + 0.2, to: FOX_AT - 0.1, box: { x: 97, y: 290, width: 56, height: 48 } },
        { from: FOX_AT + 0.2, to: FOX_BUY_AT - 0.05, box: meta.foxCardBox },
        { from: FOX_HOME_AT + 0.25, to: END_AT - 0.1, box: { x: 160, y: 298, width: 72, height: 66 } },
      ],
      hops: [DIAMONDS_AT, SAID_AT, ROOM_AT + 0.1, FOX_HOME_AT + 0.1],
      confetti: [DIAMONDS_AT + 0.1, FOX_HOME_AT + 0.1, END_AT + 0.1],
      // Our own beat (music/makeBeat.py): it drops as the room pops out of the phone, and a bar starts with the end card
      music: { file: 'music/v08-beat.wav', volume: 0.42 },
      narration: sentences('voice/vo/v8-full-2.mp3', 1.3, [
        [0.22, 1.97, 0.05], [2.17, 3.76, 2.85], [3.8, 5.26, 5.2], [5.27, 6.7, 6.98],
        [6.74, 8.0, 8.95], [8.16, 9.74, 10.3], [10, 10.8, 12.85], [10.92, 12.41, 13.72]]),
      sounds: [
        { name: 'celebrate', at: DIAMONDS_AT + 0.05 }, { name: 'tap', at: BUY_AT }, { name: 'star', at: BUY_AT + 0.1, volume: 0.6 }, { name: 'tap', at: MIC_AT },
        { name: 'correct', at: SAID_AT }, { name: 'tap', at: ROOM_AT - 0.1 }, { name: 'star', at: ROOM_AT + 0.1 }, { name: 'tap', at: FOX_BUY_AT }, { name: 'celebrate', at: FOX_HOME_AT }, { name: 'star', at: END_AT + 0.1 },
      ],
    };
  },
};
