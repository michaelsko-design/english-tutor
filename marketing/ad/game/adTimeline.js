/**
 * Ad 1 "the game": the animation as a pure function of time. window.seek(t) puts every element where
 * it is at t seconds, so renderAd.mjs can render the frames one by one. Copied from
 * marketing/ad/adTimeline.js and laid out again so all text stays inside the 9:16 safe area; see
 * NOTES.md for what changed. window.AD_CONFIG.cut (set in ad.html) picks the 20-second ad or the
 * 10-second cut. Motion follows the app's own keyframes (src/index.css: rewardPop, starLand,
 * companionHop, sheetUp, cardFlipIn).
 */
(() => {
  const END_SCENE_START = 16.8;
  /**
   * Per cut: when each scene shows, when each caption shows (null hides it), how much earlier the
   * streak row plays, how far the end card is moved forward, and the end card's beats (seconds after
   * the icon pops; a null beat is left out).
   */
  const CUTS = {
    20: {
      scenes: [
        { id: 's0', start: 0, end: 0.75 },
        { id: 's1', start: 0.6, end: 3.0 },
        { id: 's2a', start: 3.0, end: 5.1 },
        { id: 's2', start: 5.1, end: 7.65 },
        { id: 's3', start: 7.65, end: 12.75 },
        { id: 's4', start: 12.75, end: 16.8 },
        { id: 's5', start: END_SCENE_START, end: 20.5 },
      ],
      captions: [[0.7, 2.95], [3.1, 7.55], [7.75, 12.65], [12.85, 14.65], [14.8, 16.7]],
      streakAdvance: 0,
      endShift: 0,
      hasMiddle: true,
      endBeats: { tag: 1.0, free: 1.3, badges: 1.6, friends: 2.0 },
    },
    10: {
      scenes: [
        { id: 's0', start: 0, end: 0.75 },
        { id: 's1', start: 0.6, end: 3.0 },
        { id: 's2a', start: 3.0, end: 5.1 },
        { id: 's2', start: 5.1, end: 7.05 },
        { id: 's5', start: 7.05, end: 10.5 },
      ],
      captions: [[0.7, 2.95], [3.1, 6.95], null, null, null],
      streakAdvance: 0.5,
      endShift: END_SCENE_START - 7.05,
      hasMiddle: false,
      endBeats: { tag: 0.75, free: 1.0, badges: null, friends: 1.5 },
    },
  };
  const CUT = CUTS[window.AD_CONFIG?.cut === '10' ? 10 : 20];

  const SCENE_FADE = 0.3;
  const TAP_AT = 1.9;
  /** Spelling magnet: LION, a letter every 0.25 s (renderAd.mjs plays a tap on each). */
  const SPELL_WORD = ['L', 'I', 'O', 'N'];
  const SPELL_BANK_ORDER = ['O', 'L', 'N', 'I'];
  const SPELL_FIRST_AT = 3.55;
  const SPELL_STEP = 0.25;
  /** Just after the last letter lands (SPELL_FIRST_AT + 3 steps + its 0.28 s flight). */
  const SPELL_DONE_AT = 4.62;
  const SLOT_X = [261, 447, 633, 819];
  const SLOT_Y = 1175;
  const BANK_Y = 1425;
  const LETTER_HALF = 80;
  const CHEST_OPEN_AT = 5.4;
  const CHEST_CENTER_Y = 950;
  const GEM_FROM_Y = 910;
  const GEM_TO_Y = 625;
  const GEMS_TOTAL = 340;
  const FLY_GEMS = 14;
  const STREAK_AT = 6.9 - CUT.streakAdvance;
  const DAY_LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
  const GRADE_LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ז׳', 'ח׳', 'ט׳', 'י׳', 'י״א', 'י״ב'];
  const MAP_HEIGHT = 2350;
  const LANDMARK_HALF = 140;
  /** The map scrolls from MAP_PAN_FROM to MAP_PAN_TO, so each unit pops between the caption and the grades panel. */
  const MAP_PAN_FROM = -650;
  const MAP_PAN_TO = -230;
  const MAP_PAN_START = 7.65;
  const MAP_PAN_END = 9.6;
  /** A unit's name fades out as it scrolls into the bottom 20% of the 9:16 frame. */
  const PILL_FADE_FROM_Y = 1470;
  const SAFE_BOTTOM_Y = 1536;
  /** Unit landmarks on the map (x, y as shares of the map), bottom first; from the neon-pop path. */
  const LANDMARKS = [
    { unit: 1, x: 0.46, y: 0.83, at: 7.95 },
    { unit: 2, x: 0.6, y: 0.64, at: 8.55 },
    { unit: 3, x: 0.42, y: 0.46, at: 9.15 },
  ];
  const BAR_HEIGHTS = [0.55, 0.85, 0.6, 1, 0.75, 0, 0];
  const BAR_MAX_PX = 250;
  const END_AT = 16.95;
  const CONFETTI_COLORS = ['#f472b6', '#22d3ee', '#fbbf24', '#a78bfa', '#34d399', '#fb7185', '#ffffff'];
  const OPENING_BURSTS = [
    { at: TAP_AT + 0.05, x: 540, y: 1310, count: 70, spread: 110, power: 1500 },
    { at: SPELL_DONE_AT + 0.05, x: 540, y: SLOT_Y, count: 80, spread: 120, power: 1600 },
    { at: CHEST_OPEN_AT, x: 540, y: CHEST_CENTER_Y, count: 120, spread: 120, power: 1900 },
    { at: CHEST_OPEN_AT + 0.1, x: 0, y: 1400, count: 50, spread: 50, power: 2000, angle: -60 },
    { at: CHEST_OPEN_AT + 0.1, x: 1080, y: 1400, count: 50, spread: 50, power: 2000, angle: -120 },
    { at: STREAK_AT + 0.05, x: 540, y: 1455, count: 50, spread: 80, power: 1300 },
  ];
  const MIDDLE_BURSTS = [{ at: 11.55, x: 540, y: 1300, count: 60, spread: 100, power: 1500 }];
  const END_BURSTS = [
    { at: 17.05, x: 0, y: 1300, count: 80, spread: 55, power: 2200, angle: -55 },
    { at: 17.05, x: 1080, y: 1300, count: 80, spread: 55, power: 2200, angle: -125 },
    { at: 17.3, x: 540, y: 480, count: 90, spread: 140, power: 1500 },
  ];
  const BURSTS = [
    ...OPENING_BURSTS,
    ...(CUT.hasMiddle ? MIDDLE_BURSTS : []),
    ...END_BURSTS.map((burst) => ({ ...burst, at: burst.at - CUT.endShift })),
  ];

  // ---------- math ----------
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);
  const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  /** Piecewise keyframes [[offset, value], ...] with easing inside each segment. */
  const kf = (k, frames) => {
    for (let i = 1; i < frames.length; i += 1) {
      const [o1, v1] = frames[i];
      const [o0, v0] = frames[i - 1];
      if (k <= o1) return lerp(v0, v1, easeInOut((k - o0) / (o1 - o0 || 1)));
    }
    return frames[frames.length - 1][1];
  };
  const rand = (seed) => {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  };

  // ---------- the app's motions ----------
  /** rewardPop: scale .4 → 1.12 → 1, fading in. */
  const pop = (t, at, dur = 0.45) => {
    const k = seg(t, at, at + dur);
    return { s: kf(k, [[0, 0.4], [0.7, 1.12], [1, 1]]), o: t < at ? 0 : clamp(k / 0.5) };
  };
  /** starLand: drops in from above with a spin. */
  const starLand = (t, at, dur = 0.5) => {
    const k = seg(t, at, at + dur);
    return {
      y: kf(k, [[0, -36], [0.6, 4], [1, 0]]) * 2,
      s: kf(k, [[0, 0.2], [0.6, 1.18], [1, 1]]),
      r: kf(k, [[0, -35], [0.6, 6], [1, 0]]),
      o: t < at ? 0 : clamp(k / 0.6),
    };
  };
  /** companionHop, as shares of the mascot's height. */
  const hop = (t, at, dur = 0.7) => {
    const k = seg(t, at, at + dur);
    if (t < at || k >= 1) return { y: 0, sx: 1, sy: 1 };
    return {
      y: kf(k, [[0, 0], [0.3, -0.2], [0.55, -0.24], [0.82, 0], [1, 0]]),
      sx: kf(k, [[0, 1.1], [0.3, 0.94], [0.55, 1], [0.82, 1.08], [1, 1]]),
      sy: kf(k, [[0, 0.88], [0.3, 1.08], [0.55, 1], [0.82, 0.92], [1, 1]]),
    };
  };
  const bob = (t, phase = 0) => Math.sin((t + phase) * 2.6) * 0.03;

  const place = (el, { x = 0, y = 0, s = 1, sx = 1, sy = 1, r = 0, o = 1 } = {}) => {
    el.style.transform = `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s * sx}, ${s * sy})`;
    el.style.opacity = String(o);
  };
  /** A mascot that pops in at `at`, bobs, and hops at each time in `hops`. Its size is read from the layout. */
  const mascot = (el, t, at, hops = [], phase = 0) => {
    const p = pop(t, at, 0.5);
    const h = hops.reduce((acc, hopAt) => (t >= hopAt && t < hopAt + 0.7 ? hop(t, hopAt) : acc), { y: 0, sx: 1, sy: 1 });
    el.style.transformOrigin = '50% 100%';
    place(el, { y: (h.y + bob(t, phase)) * el.offsetHeight, s: p.s, sx: h.sx, sy: h.sy, o: p.o });
  };

  // ---------- elements ----------
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];
  const make = (parent, className, html = '') => {
    const el = document.createElement('div');
    el.className = className;
    el.innerHTML = html;
    parent.appendChild(el);
    return el;
  };
  const scenes = CUT.scenes.map((s) => ({ ...s, el: document.getElementById(s.id) }));
  const caps = $$('.cap').flatMap((el, i) => (CUT.captions[i] ? [{ el, a: CUT.captions[i][0], b: CUT.captions[i][1] }] : []));
  const options = $$('#s1 .opt');
  const days = DAY_LETTERS.map((d) => make($('#days'), 'day', `<div class="lit"></div><b>${d}</b><span class="flame">🔥</span>`));
  const grades = GRADE_LETTERS.map((g) => make($('#grade-grid'), 'grade', g));
  const flyGems = Array.from({ length: FLY_GEMS }, () => make($('#gems-fly'), 'abs gem center', '💎'));
  const letterTiles = SPELL_BANK_ORDER.map((letter, bankIdx) => {
    const el = make($('#tiles-l'), 'abs tile-l center', letter);
    const slotIdx = SPELL_WORD.indexOf(letter);
    return { el, bankX: SLOT_X[bankIdx], slotX: SLOT_X[slotIdx], at: SPELL_FIRST_AT + slotIdx * SPELL_STEP, bankIdx };
  });
  const slotOks = $$('#slots .ok');
  const spellStars = $$('#spell-stars span');
  const landmarks = LANDMARKS.map((lm) => {
    const el = make($('#map'), 'abs landmark center',
      `<div class="stars"><span>⭐</span><span>⭐</span><span>⭐</span></div><img src="/art/landmarks/neon-pop/g4-u${lm.unit}.webp" alt=""><div class="pill">יחידה ${lm.unit}</div>`);
    el.style.left = `${lm.x * 1080 - LANDMARK_HALF}px`;
    el.style.top = `${lm.y * MAP_HEIGHT - LANDMARK_HALF}px`;
    return { ...lm, el, stars: [...el.querySelectorAll('.stars span')], pill: el.querySelector('.pill') };
  });
  const bars = BAR_HEIGHTS.map((h, i) => {
    const el = make($('#bars'), 'bar', `<span class="fl">🔥</span><div class="col"></div><div class="d">${DAY_LETTERS[i]}</div>`);
    el.querySelector('.col').style.height = `${Math.max(h, 0.04) * BAR_MAX_PX}px`;
    return { el, h, col: el.querySelector('.col'), fl: el.querySelector('.fl') };
  });
  const tiles = $$('#tiles .tile');
  const todos = $$('#exam .check');
  const badges = $$('#s5 .badge');
  const friends = $$('#s5 .friend');
  const ctx = $('#confetti').getContext('2d');

  // ---------- scenes ----------
  function sceneFrame(t) {
    scenes.forEach(({ el, start, end }) => {
      const vin = start === 0 ? 1 : easeOut(seg(t, start - SCENE_FADE / 2, start + SCENE_FADE / 2));
      const vout = seg(t, end - SCENE_FADE / 2, end + SCENE_FADE / 2);
      el.style.opacity = String(Math.min(vin, 1 - vout));
      el.style.transform = `scale(${lerp(0.96, 1, vin) + vout * 0.05})`;
    });
    $('#orb1').style.transform = `translate(${Math.sin(t * 0.5) * 120}px, ${Math.cos(t * 0.4) * 160}px)`;
    $('#orb2').style.transform = `translate(${Math.cos(t * 0.45) * 140}px, ${Math.sin(t * 0.35) * 120}px)`;
  }

  /** The cover is whole at t = 0 (the thumbnail), then lifts away as the quiz comes in. */
  function coverFrame(t) {
    const out = easeInOut(seg(t, 0.45, 0.8));
    place($('#cover-icon'), { y: -out * 220, s: 1 + Math.sin(t * 3) * 0.015 - out * 0.3, r: Math.sin(t * 2.4) * 2 });
    place($('#cover-name'), { y: -out * 160 });
    place($('#cover-tag'), { y: -out * 120 });
    place($('#cover-sub'), { y: -out * 90 });
    mascot($('#cover-dj'), t, -1, [0.15]);
  }

  function spellFrame(t) {
    const lion = pop(t, 3.1, 0.5);
    const done = seg(t, SPELL_DONE_AT, SPELL_DONE_AT + 0.4);
    place($('#lion'), { s: lion.s * kf(done, [[0, 1], [0.4, 1.15], [1, 1]]), r: Math.sin(t * 3) * 4, o: lion.o });
    place($('#spell-tools'), { o: easeOut(seg(t, 3.2, 3.45)) });
    letterTiles.forEach(({ el, bankX, slotX, at, bankIdx }) => {
      const appear = pop(t, 3.2 + bankIdx * 0.05, 0.4);
      const k = easeInOut(seg(t, at, at + 0.28));
      const x = lerp(bankX, slotX, k) - LETTER_HALF;
      const y = lerp(BANK_Y, SLOT_Y, k) - LETTER_HALF - Math.sin(Math.PI * k) * 140;
      const snap = kf(seg(t, at + 0.26, at + 0.42), [[0, 1], [0.4, 0.88], [1, 1]]);
      const cheer = kf(done, [[0, 1], [0.5, 1.12], [1, 1]]);
      place(el, { x, y, s: appear.s * snap * cheer * (1 + Math.sin(Math.PI * k) * 0.15), r: Math.sin(Math.PI * k) * 12, o: appear.o });
    });
    slotOks.forEach((el, i) => { el.style.opacity = String(seg(t, SPELL_DONE_AT + i * 0.04, SPELL_DONE_AT + 0.15 + i * 0.04)); });
    spellStars.forEach((star, i) => place(star, starLand(t, SPELL_DONE_AT + 0.1 + i * 0.12, 0.5)));
    $('#spell-dj-img').src = t < SPELL_DONE_AT ? '/art/neon-pop/companion-think.webp' : '/art/neon-pop/companion-cheer.webp';
    mascot($('#spell-dj'), t, 3.25, [SPELL_DONE_AT], 0.3);
  }

  function quizFrame(t) {
    const w = pop(t, 0.62, 0.55);
    place($('#word'), { s: w.s, o: w.o, r: Math.sin(t * 1.8) * 0.8 });
    options.forEach((el, i) => {
      const k = easeOut(seg(t, 0.8 + i * 0.1, 1.15 + i * 0.1));
      const isPicked = el.id === 'opt-ok';
      const bounce = isPicked ? kf(seg(t, TAP_AT, TAP_AT + 0.4), [[0, 1], [0.4, 1.06], [1, 1]]) : 1;
      place(el, { x: (1 - k) * 400, s: bounce, o: k });
    });
    const okK = seg(t, TAP_AT, TAP_AT + 0.2);
    $('#opt-ok .opt-ok').style.opacity = String(okK);
    const tick = pop(t, TAP_AT + 0.05, 0.4);
    place($('#opt-ok .tick'), { s: tick.s, o: tick.o });
    const handK = easeInOut(seg(t, 1.4, TAP_AT));
    const press = t > TAP_AT - 0.05 && t < TAP_AT + 0.15 ? 0.86 : 1;
    place($('#hand'), { x: lerp(260, -80, handK), y: lerp(260, -10, handK), s: press, o: seg(t, 1.3, 1.45) * (1 - seg(t, 2.3, 2.6)) });
    $('#dj1-img').src = t < TAP_AT ? '/art/neon-pop/companion-think.webp' : '/art/neon-pop/companion-cheer.webp';
    mascot($('#dj1'), t, 0.8, [TAP_AT]);
    const v = seg(t, TAP_AT + 0.1, TAP_AT + 1.0);
    place($('#vibe'), { y: -v * 160, s: pop(t, TAP_AT + 0.1).s, o: t < TAP_AT + 0.1 ? 0 : 1 - seg(t, 2.7, 2.95) });
  }

  function chestFrame(t) {
    const isOpen = t >= CHEST_OPEN_AT;
    const enter = pop(t, 5.05, 0.4);
    const wobble = isOpen ? 0 : Math.sin(t * 14) * 5 * seg(t, 5.1, 5.2);
    const squash = isOpen ? 1 : 1 + Math.sin(t * 24) * 0.02 * seg(t, 5.15, 5.3);
    const openPop = isOpen ? pop(t, CHEST_OPEN_AT, 0.45).s : 1;
    place($('#chest'), { s: enter.s * openPop * squash, r: wobble, o: enter.o });
    $('#chest-closed').style.opacity = isOpen ? '0' : '1';
    $('#chest-open').style.opacity = isOpen ? '1' : '0';
    const glow = seg(t, CHEST_OPEN_AT - 0.1, CHEST_OPEN_AT + 0.3);
    place($('#chest-glow'), { s: 0.6 + glow * 0.5 + Math.sin(t * 4) * 0.03, r: t * 20, o: glow * 0.9 });
    $('#dj2-img').src = isOpen ? '/art/neon-pop/companion-cheer.webp' : '/art/neon-pop/companion-wave.webp';
    mascot($('#dj2'), t, 5.1, [CHEST_OPEN_AT, STREAK_AT + 0.05], 0.4);

    const counterIn = pop(t, CHEST_OPEN_AT + 0.05, 0.4);
    const gemsK = easeOut(seg(t, CHEST_OPEN_AT + 0.25, CHEST_OPEN_AT + 1.05));
    const pulse = gemsK > 0 && gemsK < 1 ? 1 + Math.abs(Math.sin(t * 18)) * 0.05 : 1;
    place($('#counter'), { s: counterIn.s * pulse, o: counterIn.o });
    $('#gems').textContent = String(Math.round(GEMS_TOTAL * gemsK));
    flyGems.forEach((el, i) => {
      const at = CHEST_OPEN_AT + 0.1 + i * 0.05;
      const k = seg(t, at, at + 0.6);
      const e = easeInOut(k);
      const side = (rand(i + 3) - 0.5) * 700;
      const x = 500 + side * Math.sin(Math.PI * e);
      const y = lerp(GEM_FROM_Y, GEM_TO_Y, e) - Math.sin(Math.PI * e) * 200;
      place(el, { x, y, s: kf(k, [[0, 0.3], [0.3, 1.3], [1, 0.6]]), r: e * 360 * (i % 2 ? 1 : -1), o: k > 0 && k < 1 ? 1 : 0 });
    });

    days.forEach((el, i) => {
      // Sunday to Thursday light up; Friday and Shabbat stay open (the Shabbat shield keeps the streak)
      const at = STREAK_AT - 0.75 + i * 0.11;
      const isPracticeDay = i < 5;
      const dayIn = easeOut(seg(t, STREAK_AT - 1.05 + i * 0.03, STREAK_AT - 0.8 + i * 0.03));
      place(el, { y: (1 - dayIn) * 80, o: dayIn });
      el.querySelector('.lit').style.opacity = String(isPracticeDay ? seg(t, at, at + 0.2) : 0);
      place(el.querySelector('.flame'), isPracticeDay ? starLand(t, at, 0.45) : { o: 0 });
    });
    const streak = pop(t, STREAK_AT, 0.45);
    place($('#streak'), { s: streak.s * (1 + Math.sin(t * 7) * 0.02 * seg(t, STREAK_AT + 0.2, STREAK_AT + 0.3)), o: streak.o });
  }

  function mapFrame(t) {
    const panY = lerp(MAP_PAN_FROM, MAP_PAN_TO, easeInOut(seg(t, MAP_PAN_START, MAP_PAN_END)));
    place($('#map'), { y: panY });
    landmarks.forEach((lm) => {
      const p = pop(t, lm.at, 0.5);
      place(lm.el, { s: p.s, o: p.o, y: Math.sin((t + lm.unit) * 2) * 6 });
      lm.stars.forEach((star, i) => place(star, starLand(t, lm.at + 0.3 + i * 0.12, 0.5)));
      const pillBottomY = lm.y * MAP_HEIGHT + LANDMARK_HALF + 30 + panY;
      lm.pill.style.opacity = String(1 - seg(pillBottomY, PILL_FADE_FROM_Y, SAFE_BOTTOM_Y));
    });
    const panelK = easeOut(seg(t, 10.3, 10.75));
    place($('#grades'), { y: (1 - panelK) * 700, o: panelK });
    grades.forEach((el, i) => {
      const p = pop(t, 10.6 + i * 0.07, 0.4);
      place(el, { s: p.s, o: p.o });
    });
    mascot($('#dj3'), t, 10.55, [11.5], 1.1);
  }

  function examFrame(t) {
    const flip = seg(t, 12.85, 13.35);
    const gone = easeInOut(seg(t, 14.6, 14.95));
    $('#exam').style.transform = `perspective(1400px) rotateY(${(1 - easeOut(flip)) * 90}deg) translateY(${-gone * 300}px) scale(${1 - gone * 0.15})`;
    $('#exam').style.opacity = String(Math.min(flip * 2, 1) * (1 - gone));
    todos.forEach((el, i) => place(el, pop(t, 13.3 + i * 0.28, 0.35)));
    const bagrut = pop(t, 14.15, 0.45);
    place($('#bagrut'), { s: bagrut.s * kf(seg(t, 14.15, 14.5), [[0, 1.6], [1, 1]]), r: (1 - seg(t, 14.15, 14.45)) * -12, o: bagrut.o * (1 - gone) });
    mascot($('#dj4'), t, 12.95, [14.2]);
    $('#dj4').style.opacity = String(Number($('#dj4').style.opacity) * (1 - gone));

    const sheet = easeOut(seg(t, 14.75, 15.2));
    place($('#report'), { y: (1 - sheet) * 1200, o: sheet });
    bars.forEach((b, i) => {
      const k = easeOut(seg(t, 15.1 + i * 0.08, 15.5 + i * 0.08));
      b.col.style.transform = `scaleY(${b.h > 0 ? k : 1})`;
      b.col.style.opacity = b.h > 0 ? '1' : '0.25';
      place(b.fl, b.h > 0 ? starLand(t, 15.4 + i * 0.08, 0.45) : { o: 0 });
    });
    tiles.forEach((tile, i) => {
      const p = pop(t, 15.6 + i * 0.12, 0.4);
      place(tile, { s: p.s, o: p.o });
      const value = tile.querySelector('b');
      const k = easeOut(seg(t, 15.7 + i * 0.12, 16.3 + i * 0.12));
      value.textContent = `${Math.round(Number(value.dataset.to) * k)}${value.dataset.suffix ?? ''}`;
    });
    mascot($('#dj4b'), t, 15.3, [16.1], 0.6);
  }

  /** The end card, in the 20-second ad's own time (the 10-second cut passes t + endShift). */
  function endFrame(t) {
    const beats = CUT.endBeats;
    const icon = pop(t, END_AT, 0.6);
    place($('#icon'), { s: icon.s, r: (1 - easeOut(seg(t, END_AT, END_AT + 0.6))) * -30 + Math.sin(t * 2.2) * 3, o: icon.o });
    const name = easeOut(seg(t, END_AT + 0.3, END_AT + 0.8));
    place($('#name'), { y: (1 - name) * 50, o: name });
    const tag = easeOut(seg(t, END_AT + beats.tag, END_AT + beats.tag + 0.45));
    place($('#tag'), { y: (1 - tag) * 50, o: tag });
    const free = pop(t, END_AT + beats.free, 0.45);
    place($('#free'), { s: free.s * (1 + Math.sin(t * 6) * 0.012), o: free.o });
    badges.forEach((el, i) => {
      if (beats.badges === null) return;
      const k = seg(t, END_AT + beats.badges + i * 0.22, END_AT + beats.badges + 0.45 + i * 0.22);
      place(el, { x: (1 - easeOut(k)) * 200, s: kf(k, [[0, 0.8], [0.7, 1.06], [1, 1]]), o: easeOut(k) });
    });
    friends.forEach((el, i) => mascot(el, t, END_AT + beats.friends + i * 0.15, [END_AT + beats.friends + 0.5 + i * 0.15], i * 0.7));
  }

  function captionFrame(t) {
    caps.forEach(({ el, a, b }) => {
      const vin = easeOut(seg(t, a, a + 0.35));
      const vout = seg(t, b - 0.25, b);
      place(el, { y: (1 - vin) * 40 - vout * 30, s: 0.94 + vin * 0.06, o: vin * (1 - vout) });
    });
  }

  /** Confetti: each piece follows a drag + gravity path from its burst, so any frame can be drawn alone. */
  function confettiFrame(t) {
    ctx.clearRect(0, 0, 1080, 1920);
    BURSTS.forEach((burst, b) => {
      const dt = t - burst.at;
      if (dt < 0 || dt > 2.6) return;
      const drag = 2.2;
      const travel = (1 - Math.exp(-drag * dt)) / drag;
      for (let i = 0; i < burst.count; i += 1) {
        const seed = b * 1000 + i;
        const angle = (((burst.angle ?? -90) + (rand(seed) - 0.5) * burst.spread) * Math.PI) / 180;
        const speed = burst.power * (0.45 + rand(seed + 0.5) * 0.75);
        const x = burst.x + Math.cos(angle) * speed * travel + Math.sin(dt * 3 + i) * 20;
        const y = burst.y + Math.sin(angle) * speed * travel + 900 * dt * dt * 0.5;
        const size = 14 + rand(seed + 0.7) * 16;
        ctx.save();
        ctx.globalAlpha = 1 - seg(dt, 1.8, 2.6);
        ctx.translate(x, y);
        ctx.rotate(rand(seed + 0.9) * 6.28 + dt * (4 + rand(seed + 1.1) * 6));
        ctx.scale(1, Math.cos(dt * (6 + rand(seed + 1.3) * 6)));
        ctx.fillStyle = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
        if (i % 3 === 0) {
          ctx.beginPath();
          ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-size / 2, -size / 4, size, size / 2);
        }
        ctx.restore();
      }
    });
  }

  window.seek = (t) => {
    const endT = t + CUT.endShift;
    sceneFrame(t);
    if (t < 1.0) coverFrame(t);
    if (t < 3.4) quizFrame(t);
    if (t > 2.6 && t < 5.5) spellFrame(t);
    if (t > 4.7 && t < 8.0) chestFrame(t);
    if (CUT.hasMiddle && t > 7.3 && t < 13.1) mapFrame(t);
    if (CUT.hasMiddle && t > 12.4 && t < 17.2) examFrame(t);
    if (endT > 16.4) endFrame(endT);
    captionFrame(t);
    confettiFrame(t);
  };
  window.seek(0);
})();
