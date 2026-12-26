/**
 * The ad's animation as a pure function of time (v3): window.seek(t) puts every element where it is
 * at t seconds, so renderAd-v3.mjs can render the frames one by one.
 */
(() => {
  const SCENES = [
    { id: 's0', start: 0, end: 0.75 },
    { id: 's1', start: 0.6, end: 3.0 },
    { id: 's2a', start: 3.0, end: 4.55 },
    { id: 's2', start: 4.55, end: 6.5 },
    { id: 's2b', start: 6.5, end: 10.0 },
    { id: 's3', start: 10.0, end: 12.75 },
    { id: 's4', start: 12.75, end: 16.8 },
    { id: 's5', start: 16.8, end: 20.5 },
  ];
  const SCENE_FADE = 0.28;
  const TAP_AT = 1.9;
  /** Spelling magnet: LION, a letter every 0.20 s (renderAd-v3.mjs plays a tap on each). */
  const SPELL_WORD = ['L', 'I', 'O', 'N'];
  const SPELL_BANK_ORDER = ['O', 'L', 'N', 'I'];
  const SPELL_FIRST_AT = 3.3;
  const SPELL_STEP = 0.2;
  /** Just after the last letter lands (SPELL_FIRST_AT + 3 steps + its 0.22 s flight). */
  const SPELL_DONE_AT = 4.12;
  const SLOT_X = [261, 447, 633, 819];
  const SLOT_Y = 1265;
  const BANK_Y = 1540;
  const CHEST_OPEN_AT = 4.82;
  const GEMS_TOTAL = 340;
  const FLY_GEMS = 14;
  const DAY_LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
  const GRADE_LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ז׳', 'ח׳', 'ט׳', 'י׳', 'י״א', 'י״ב'];
  /** Unit landmarks on the map (x, y as shares of the map), bottom first; from the neon-pop path. */
  const LANDMARKS = [
    { unit: 1, x: 0.46, y: 0.83, at: 10.1 },
    { unit: 2, x: 0.6, y: 0.64, at: 10.42 },
    { unit: 3, x: 0.42, y: 0.46, at: 10.74 },
    { unit: 4, x: 0.58, y: 0.28, at: 11.06 },
  ];
  const ROOM_ITEM_IDS = ['ri-trophy', 'ri-books', 'ri-globe', 'ri-lamp', 'ri-teddy'];
  const BAR_HEIGHTS = [0.55, 0.85, 0.6, 1, 0.75, 0, 0];
  const CONFETTI_COLORS = ['#f472b6', '#22d3ee', '#fbbf24', '#a78bfa', '#34d399', '#fb7185', '#ffffff'];
  const BURSTS = [
    { at: TAP_AT + 0.05, x: 540, y: 1390, count: 70, spread: 110, power: 1500 },
    { at: SPELL_DONE_AT + 0.05, x: 540, y: 1265, count: 80, spread: 120, power: 1600 },
    { at: CHEST_OPEN_AT, x: 540, y: 1080, count: 120, spread: 120, power: 1900 },
    { at: CHEST_OPEN_AT + 0.1, x: 0, y: 1500, count: 50, spread: 50, power: 2000, angle: -60 },
    { at: CHEST_OPEN_AT + 0.1, x: 1080, y: 1500, count: 50, spread: 50, power: 2000, angle: -120 },
    { at: 5.7, x: 540, y: 1760, count: 50, spread: 80, power: 1300 },
    { at: 8.25, x: 540, y: 1020, count: 70, spread: 120, power: 1450 },
    { at: 11.95, x: 540, y: 1500, count: 60, spread: 100, power: 1500 },
    { at: 17.05, x: 0, y: 1300, count: 80, spread: 55, power: 2200, angle: -55 },
    { at: 17.05, x: 1080, y: 1300, count: 80, spread: 55, power: 2200, angle: -125 },
    { at: 17.3, x: 540, y: 520, count: 90, spread: 140, power: 1500 },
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
  /** A mascot that pops in at `at`, bobs, and hops at each time in `hops`. */
  const mascot = (el, t, at, hops = [], size = 300, phase = 0) => {
    const p = pop(t, at, 0.5);
    const h = hops.reduce((acc, hopAt) => (t >= hopAt && t < hopAt + 0.7 ? hop(t, hopAt) : acc), { y: 0, sx: 1, sy: 1 });
    el.style.transformOrigin = '50% 100%';
    place(el, { y: (h.y + bob(t, phase)) * size, s: p.s, sx: h.sx, sy: h.sy, o: p.o });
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
  const scenes = SCENES.map((s) => ({ ...s, el: document.getElementById(s.id) }));
  const caps = $$('.cap').map((el) => ({ el, a: Number(el.dataset.in), b: Number(el.dataset.out) }));
  const options = $$('#s1 .opt');
  const days = DAY_LETTERS.map((d) => make($('#days'), 'day', `<div class="lit"></div><b>${d}</b><span class="flame"><img src="/art/icons/ui-flame.webp" alt=""></span>`));
  const grades = GRADE_LETTERS.map((g) => make($('#grade-grid'), 'grade', g));
  const flyGems = Array.from({ length: FLY_GEMS }, () => make($('#gems-fly'), 'abs gem center', '<img src="/art/icons/ui-gem.webp" alt="">'));
  const letterTiles = SPELL_BANK_ORDER.map((letter, bankIdx) => {
    const el = make($('#tiles-l'), 'abs tile-l center', letter);
    const slotIdx = SPELL_WORD.indexOf(letter);
    return { el, bankX: SLOT_X[bankIdx], slotX: SLOT_X[slotIdx], at: SPELL_FIRST_AT + slotIdx * SPELL_STEP, bankIdx };
  });
  const slotOks = $$('#slots .ok');
  const spellStars = $$('#spell-stars span');
  const roomItems = ROOM_ITEM_IDS.map((id) => document.getElementById(id));
  const landmarks = LANDMARKS.map((lm) => {
    const el = make($('#map'), 'abs landmark center',
      `<div class="stars"><span><img src="/art/icons/ui-glowing-star.webp" alt=""></span><span><img src="/art/icons/ui-glowing-star.webp" alt=""></span><span><img src="/art/icons/ui-glowing-star.webp" alt=""></span></div><img src="/art/landmarks/neon-pop/g4-u${lm.unit}.webp" alt=""><div class="pill">יחידה ${lm.unit}</div>`);
    el.style.left = `${lm.x * 1080 - 165}px`;
    el.style.top = `${lm.y * 2350 - 165}px`;
    return { ...lm, el, stars: [...el.querySelectorAll('.stars span')] };
  });
  const bars = BAR_HEIGHTS.map((h, i) => {
    const el = make($('#bars'), 'bar', `<span class="fl"><img src="/art/icons/ui-flame.webp" alt=""></span><div class="col"></div><div class="d">${DAY_LETTERS[i]}</div>`);
    el.querySelector('.col').style.height = `${Math.max(h, 0.04) * 300}px`;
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
    mascot($('#cover-dj'), t, -1, [0.15], 400);
  }

  function spellFrame(t) {
    const lion = pop(t, 3.02, 0.4);
    const done = seg(t, SPELL_DONE_AT, SPELL_DONE_AT + 0.3);
    place($('#lion'), { s: lion.s * kf(done, [[0, 1], [0.4, 1.15], [1, 1]]), r: Math.sin(t * 3) * 4, o: lion.o });
    place($('#spell-tools'), { o: easeOut(seg(t, 3.1, 3.32)) });
    letterTiles.forEach(({ el, bankX, slotX, at, bankIdx }) => {
      const appear = pop(t, 3.08 + bankIdx * 0.04, 0.32);
      const k = easeInOut(seg(t, at, at + 0.22));
      const x = lerp(bankX, slotX, k) - 80;
      const y = lerp(BANK_Y, SLOT_Y, k) - 80 - Math.sin(Math.PI * k) * 140;
      const snap = kf(seg(t, at + 0.2, at + 0.34), [[0, 1], [0.4, 0.88], [1, 1]]);
      const cheer = kf(done, [[0, 1], [0.5, 1.12], [1, 1]]);
      place(el, { x, y, s: appear.s * snap * cheer * (1 + Math.sin(Math.PI * k) * 0.15), r: Math.sin(Math.PI * k) * 12, o: appear.o });
    });
    slotOks.forEach((el, i) => { el.style.opacity = String(seg(t, SPELL_DONE_AT + i * 0.025, SPELL_DONE_AT + 0.1 + i * 0.025)); });
    spellStars.forEach((star, i) => place(star, starLand(t, SPELL_DONE_AT + 0.05 + i * 0.08, 0.36)));
    $('#spell-dj-img').src = t < SPELL_DONE_AT ? '/art/neon-pop/companion-think.webp' : '/art/neon-pop/companion-cheer.webp';
    mascot($('#spell-dj'), t, 3.12, [SPELL_DONE_AT], 260, 0.3);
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
    mascot($('#dj1'), t, 0.8, [TAP_AT], 380);
    const v = seg(t, TAP_AT + 0.1, TAP_AT + 1.0);
    place($('#vibe'), { y: -v * 160, s: pop(t, TAP_AT + 0.1).s, o: t < TAP_AT + 0.1 ? 0 : 1 - seg(t, 2.7, 2.95) });
  }

  function chestFrame(t) {
    const isOpen = t >= CHEST_OPEN_AT;
    const enter = pop(t, 4.52, 0.32);
    const wobble = isOpen ? 0 : Math.sin(t * 14) * 5 * seg(t, 4.58, 4.7);
    const squash = isOpen ? 1 : 1 + Math.sin(t * 24) * 0.02 * seg(t, 4.64, 4.78);
    const openPop = isOpen ? pop(t, CHEST_OPEN_AT, 0.38).s : 1;
    place($('#chest'), { s: enter.s * openPop * squash, r: wobble, o: enter.o });
    $('#chest-closed').style.opacity = isOpen ? '0' : '1';
    $('#chest-open').style.opacity = isOpen ? '1' : '0';
    const glow = seg(t, CHEST_OPEN_AT - 0.1, CHEST_OPEN_AT + 0.22);
    place($('#chest-glow'), { s: 0.6 + glow * 0.5 + Math.sin(t * 4) * 0.03, r: t * 20, o: glow * 0.9 });
    $('#dj2-img').src = isOpen ? '/art/neon-pop/companion-cheer.webp' : '/art/neon-pop/companion-wave.webp';
    mascot($('#dj2'), t, 4.58, [CHEST_OPEN_AT, 5.7], 340, 0.4);

    const counterIn = pop(t, CHEST_OPEN_AT + 0.05, 0.32);
    const gemsK = easeOut(seg(t, CHEST_OPEN_AT + 0.18, CHEST_OPEN_AT + 0.78));
    const pulse = gemsK > 0 && gemsK < 1 ? 1 + Math.abs(Math.sin(t * 18)) * 0.05 : 1;
    place($('#counter'), { s: counterIn.s * pulse, o: counterIn.o });
    $('#gems').textContent = String(Math.round(GEMS_TOTAL * gemsK));
    flyGems.forEach((el, i) => {
      const at = CHEST_OPEN_AT + 0.06 + i * 0.035;
      const k = seg(t, at, at + 0.48);
      const e = easeInOut(k);
      const side = (rand(i + 3) - 0.5) * 700;
      const x = lerp(500, 500, e) + side * Math.sin(Math.PI * e);
      const y = lerp(1060, 500, e) - Math.sin(Math.PI * e) * 260;
      place(el, { x, y, s: kf(k, [[0, 0.3], [0.3, 1.3], [1, 0.6]]), r: e * 360 * (i % 2 ? 1 : -1), o: k > 0 && k < 1 ? 1 : 0 });
    });

    days.forEach((el, i) => {
      // Sunday to Thursday light up; Friday and Shabbat stay open (the Shabbat shield keeps the streak)
      const at = 5.18 + i * 0.075;
      const isPracticeDay = i < 5;
      const dayIn = easeOut(seg(t, 5.0 + i * 0.025, 5.18 + i * 0.025));
      place(el, { y: (1 - dayIn) * 80, o: dayIn });
      el.querySelector('.lit').style.opacity = String(isPracticeDay ? seg(t, at, at + 0.15) : 0);
      place(el.querySelector('.flame'), isPracticeDay ? starLand(t, at, 0.36) : { o: 0 });
    });
    const streak = pop(t, 5.65, 0.4);
    place($('#streak'), { s: streak.s * (1 + Math.sin(t * 7) * 0.02 * seg(t, 5.85, 5.95)), o: streak.o });
  }

  function roomFrame(t) {
    const card = pop(t, 6.5, 0.42);
    place($('#room-card'), { s: card.s, o: card.o });
    roomItems.forEach((el, i) => {
      const p = pop(t, 6.75 + i * 0.3, 0.42);
      place(el, { s: p.s, o: p.o });
    });
    mascot($('#room-dj'), t, 6.65, [8.2], 220, 0.2);
  }

  function mapFrame(t) {
    const pan = easeInOut(seg(t, 10.0, 12.5));
    place($('#map'), { y: lerp(-430, 0, pan) });
    landmarks.forEach((lm) => {
      const p = pop(t, lm.at, 0.5);
      place(lm.el, { s: p.s, o: p.o, y: Math.sin((t + lm.unit) * 2) * 6 });
      lm.stars.forEach((star, i) => place(star, starLand(t, lm.at + 0.18 + i * 0.07, 0.38)));
    });
    const panelK = easeOut(seg(t, 11.15, 11.48));
    place($('#grades'), { y: (1 - panelK) * 700, o: panelK });
    grades.forEach((el, i) => {
      const p = pop(t, 11.35 + i * 0.05, 0.32);
      place(el, { s: p.s, o: p.o });
    });
    mascot($('#dj3'), t, 11.35, [11.95], 300, 1.1);
  }

  function examFrame(t) {
    const flip = seg(t, 12.85, 13.35);
    const gone = easeInOut(seg(t, 14.6, 14.95));
    $('#exam').style.transform = `perspective(1400px) rotateY(${(1 - easeOut(flip)) * 90}deg) translateY(${-gone * 300}px) scale(${1 - gone * 0.15})`;
    $('#exam').style.opacity = String(Math.min(flip * 2, 1) * (1 - gone));
    todos.forEach((el, i) => place(el, pop(t, 13.3 + i * 0.28, 0.35)));
    const bagrut = pop(t, 14.15, 0.45);
    place($('#bagrut'), { s: bagrut.s * kf(seg(t, 14.15, 14.5), [[0, 1.6], [1, 1]]), r: (1 - seg(t, 14.15, 14.45)) * -12, o: bagrut.o * (1 - gone) });
    mascot($('#dj4'), t, 12.95, [14.2], 320);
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
    mascot($('#dj4b'), t, 15.3, [16.1], 320, 0.6);
  }

  function endFrame(t) {
    const e0 = 16.95;
    const icon = pop(t, e0, 0.6);
    place($('#icon'), { s: icon.s, r: (1 - easeOut(seg(t, e0, e0 + 0.6))) * -30 + Math.sin(t * 2.2) * 3, o: icon.o });
    const name = easeOut(seg(t, e0 + 0.3, e0 + 0.8));
    place($('#name'), { y: (1 - name) * 50, o: name });
    // The tagline shows as it is spoken, after the name (renderAd-v3.mjs plays it at 18.05 s)
    const tag = easeOut(seg(t, e0 + 1.0, e0 + 1.45));
    place($('#tag'), { y: (1 - tag) * 50, o: tag });
    badges.forEach((el, i) => {
      const k = seg(t, e0 + 1.3 + i * 0.22, e0 + 1.75 + i * 0.22);
      place(el, { x: (1 - easeOut(k)) * 200, s: kf(k, [[0, 0.8], [0.7, 1.06], [1, 1]]), o: easeOut(k) });
    });
    friends.forEach((el, i) => mascot(el, t, e0 + 1.9 + i * 0.15, [e0 + 2.4 + i * 0.15], 280, i * 0.7));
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
    sceneFrame(t);
    if (t < 1.0) coverFrame(t);
    if (t < 3.4) quizFrame(t);
    if (t > 2.6 && t < 4.9) spellFrame(t);
    if (t > 4.2 && t < 6.85) chestFrame(t);
    if (t > 6.15 && t < 10.35) roomFrame(t);
    if (t > 9.65 && t < 13.1) mapFrame(t);
    if (t > 12.4 && t < 17.2) examFrame(t);
    if (t > 16.4) endFrame(t);
    captionFrame(t);
    confettiFrame(t);
  };
  window.seek(0);
})();
