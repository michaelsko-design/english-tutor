/**
 * The "before they can read" ad as a pure function of time: window.seek(t) puts every element where
 * it is at t seconds, so renderYoung.mjs can render the frames one by one (the same approach as
 * marketing/ad/adTimeline.js). Motion follows the app's own keyframes (src/index.css: rewardPop,
 * starLand, companionHop, sheetUp). window.AD_CUES holds the beats the sound is mixed on.
 */
(() => {
  const DURATION_S = 15;
  const SCENES = [
    { id: 's1', start: 0, end: 2.0 },
    { id: 's2', start: 2.0, end: 8.0 },
    { id: 's3', start: 8.0, end: 12.0 },
    { id: 's4', start: 12.0, end: DURATION_S + 1 },
  ];
  const SCENE_FADE = 0.3;
  const SOUND_TAG_END = 3.0;
  /** When each of the app's clips is heard (its speech, without the clip's silent edges). */
  const INSTRUCTION = { start: 2.45, end: 4.85 };
  const LETTER = { start: 5.1, end: 5.5 };
  const TAP_AT = 6.1;
  const PRAISE_AT = 6.5;
  const STAR_AT = 6.55;
  const STICKER_AT = 10.2;
  const END_AT = 12.1;
  /** The finger's rest and tap points inside the mission card (px from its top-left corner). */
  const FINGER_FROM = { x: 560, y: 900 };
  const FINGER_TAP = { x: 200, y: 730 };
  const CONFETTI_COLORS = ['#a855f7', '#d946ef', '#fb7185', '#fbbf24', '#34d399', '#38bdf8', '#ffffff'];
  const SPARK_COUNT = 9;
  const SPARK_GLYPHS = ['✦', '✧', '★'];
  const SPARK_COLORS = ['#c084fc', '#f9a8d4', '#fbbf24'];

  window.AD_CUES = {
    durationS: DURATION_S,
    instructionAt: INSTRUCTION.start,
    letterAt: LETTER.start,
    tapAt: TAP_AT,
    praiseAt: PRAISE_AT,
    starAt: STAR_AT,
    stickerAt: STICKER_AT,
    roomLineAt: 8.2,
    endLineAt: END_AT - 0.05,
    endConfettiAt: END_AT + 0.25,
  };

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
  const starLand = (t, at, dur = 0.55) => {
    const k = seg(t, at, at + dur);
    return {
      y: kf(k, [[0, -36], [0.6, 4], [1, 0]]) * 5,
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
  /** A 🔊 button that beats, with rings running out of it, while its clip is heard. */
  const speaker = (el, t, { start, end }) => {
    const on = seg(t, start - 0.1, start) * (1 - seg(t, end, end + 0.25));
    const beat = 1 + Math.abs(Math.sin((t - start) * Math.PI * 2.2)) * 0.14 * on;
    el.querySelector('.btn').style.transform = `scale(${beat})`;
    [...el.querySelectorAll('.ring')].forEach((ring, i) => {
      const phase = ((((t - start) * 1.25 + i / 3) % 1) + 1) % 1;
      ring.style.transform = `scale(${1 + phase * 0.95})`;
      ring.style.opacity = String((1 - phase) * 0.75 * on);
    });
    return on;
  };

  // ---------- elements ----------
  const $ = (sel) => document.querySelector(sel);
  const stage = $('#stage');
  const stageH = stage.getBoundingClientRect().height;
  const bandTop = $('#band').getBoundingClientRect().top;
  const canvas = $('#confetti');
  canvas.height = stageH;
  const ctx = canvas.getContext('2d');
  const scenes = SCENES.map((scene) => ({ ...scene, el: document.getElementById(scene.id) }));
  const sparks = Array.from({ length: SPARK_COUNT }, (_, i) => {
    const el = document.createElement('div');
    el.className = 'spark';
    el.textContent = SPARK_GLYPHS[i % SPARK_GLYPHS.length];
    el.style.color = SPARK_COLORS[i % SPARK_COLORS.length];
    el.style.left = `${40 + rand(i + 1) * 960}px`;
    // Above and below the captions' band (9:16); spread over the whole frame when there is no room (4:5)
    const isAbove = i % 3 === 0;
    const free = stageH - bandTop - 1270;
    el.style.top = free > 200
      ? `${isAbove ? 40 + rand(i + 5) * (bandTop - 110) : stageH - free + 20 + rand(i + 5) * (free - 100)}px`
      : `${rand(i + 5) * (stageH - 80)}px`;
    $('#sparks').appendChild(el);
    return el;
  });
  const BURSTS = [
    { at: TAP_AT + 0.05, x: 260, y: bandTop + 860, count: 70, spread: 110, power: 1400 },
    { at: STICKER_AT + 0.1, x: 760, y: bandTop + 950, count: 70, spread: 120, power: 1400 },
    { at: window.AD_CUES.endConfettiAt, x: 0, y: bandTop + 900, count: 70, spread: 55, power: 2100, angle: -55 },
    { at: window.AD_CUES.endConfettiAt, x: 1080, y: bandTop + 900, count: 70, spread: 55, power: 2100, angle: -125 },
  ];

  // ---------- scenes ----------
  function sceneFrame(t) {
    scenes.forEach(({ el, start, end }) => {
      const vin = start === 0 ? 1 : easeOut(seg(t, start - SCENE_FADE / 2, start + SCENE_FADE / 2));
      const vout = seg(t, end - SCENE_FADE / 2, end + SCENE_FADE / 2);
      el.style.opacity = String(Math.min(vin, 1 - vout));
      el.style.transform = `scale(${lerp(0.96, 1, vin) + vout * 0.04})`;
    });
    $('#orb1').style.transform = `translate(${Math.sin(t * 0.5) * 90}px, ${Math.cos(t * 0.4) * 120}px)`;
    $('#orb2').style.transform = `translate(${Math.cos(t * 0.45) * 110}px, ${Math.sin(t * 0.35) * 90}px)`;
    $('#orb3').style.transform = `translate(${Math.sin(t * 0.3 + 1) * 80}px, ${Math.cos(t * 0.5) * 60}px)`;
    sparks.forEach((el, i) => place(el, { y: Math.sin(t * 1.2 + i) * 14, s: 0.8 + Math.sin(t * 2 + i * 1.7) * 0.2, r: t * 20 + i * 40, o: 0.35 + Math.sin(t * 2 + i) * 0.2 }));
  }

  function soundTagFrame(t) {
    const out = seg(t, SOUND_TAG_END - 0.25, SOUND_TAG_END);
    place($('#sound-tag'), { s: 1 + Math.abs(Math.sin(t * Math.PI * 1.6)) * 0.06, y: -out * 30, o: 1 - out });
  }

  /** The hook is whole at t = 0 (the thumbnail); only the letters and Mochi move. */
  function hookFrame(t) {
    place($('#hook'), { s: 1 + Math.sin(t * 2.4) * 0.008 });
    [['#tile-a', -8, 0], ['#tile-b', 9, 0.9], ['#tile-c', -5, 1.8]].forEach(([sel, tilt, phase]) =>
      place($(sel), { y: Math.sin(t * 2.2 + phase) * 16, r: tilt + Math.sin(t * 1.8 + phase) * 4 }));
    mascot($('#hook-mochi'), t, -1, [0.25, 1.15], 480);
  }

  function missionFrame(t) {
    const card = easeOut(seg(t, 1.9, 2.35));
    place($('#mission'), { y: (1 - card) * 90, o: card });
    const isReadingHe = speaker($('#speaker-he'), t, INSTRUCTION);
    speaker($('#speaker-en'), t, LETTER);
    const chip = pop(t, INSTRUCTION.start - 0.1, 0.35);
    place($('#read-chip'), { s: chip.s * (1 + isReadingHe * Math.abs(Math.sin(t * 5)) * 0.04), o: chip.o });
    place($('#bubble .ear'), { s: 1 + seg(t, LETTER.start - 0.05, LETTER.start + 0.1) * (1 - seg(t, LETTER.end, LETTER.end + 0.2)) * 0.18, r: Math.sin(t * 2) * 4 });

    // The finger comes up to the letter, presses it, and leaves
    const travel = easeInOut(seg(t, 5.45, TAP_AT - 0.05));
    const isPressing = t > TAP_AT - 0.06 && t < TAP_AT + 0.16;
    place($('#finger'), {
      x: lerp(FINGER_FROM.x, FINGER_TAP.x, travel) - 60,
      y: lerp(FINGER_FROM.y, FINGER_TAP.y, travel) - 10,
      s: isPressing ? 0.86 : 1,
      o: seg(t, 5.3, 5.5) * (1 - seg(t, TAP_AT + 0.45, TAP_AT + 0.75)),
    });
    const ring = seg(t, TAP_AT, TAP_AT + 0.45);
    place($('#tap-ring'), { x: FINGER_TAP.x - 100, y: FINGER_TAP.y - 100, s: 0.3 + ring * 1.1, o: ring > 0 && ring < 1 ? 1 - ring : 0 });

    // The letter lands: pressed down, then a bounce, a green frame and a tick
    const land = kf(seg(t, TAP_AT - 0.05, TAP_AT + 0.5), [[0, 1], [0.15, 0.92], [0.55, 1.1], [1, 1]]);
    place($('#option-a'), { s: land });
    $('#option-a .ok').style.opacity = String(seg(t, TAP_AT, TAP_AT + 0.2));
    place($('#option-a .tick'), pop(t, TAP_AT + 0.08, 0.4));
    place($('#option-b'), { o: 1 - seg(t, TAP_AT, TAP_AT + 0.3) * 0.45 });
    place($('#star'), starLand(t, STAR_AT));
    const sheet = easeOut(seg(t, TAP_AT + 0.25, TAP_AT + 0.65));
    place($('#feedback'), { y: (1 - sheet) * 120, o: sheet });

    $('#peek-img').src = t < TAP_AT ? 'assets/companion-think.webp' : 'assets/companion-cheer.webp';
    mascot($('#peek'), t, 2.3, [TAP_AT + 0.05], 240, 0.3);
  }

  function roomFrame(t) {
    const cap = easeOut(seg(t, 8.0, 8.4));
    place($('#cap3'), { y: (1 - cap) * 40, s: 0.94 + cap * 0.06, o: cap });
    const room = pop(t, 8.05, 0.55);
    place($('#room'), { s: room.s, o: room.o, r: Math.sin(t * 1.3) * 0.6 });
    const sticker = starLand(t, STICKER_AT, 0.6);
    place($('#sticker'), { ...sticker, r: sticker.r - 10 + Math.sin(t * 3) * 3 * seg(t, STICKER_AT + 0.6, STICKER_AT + 0.8) });
    place($('#sticker-label'), pop(t, STICKER_AT + 0.25, 0.45));
    $('#room-mochi-img').src = t < STICKER_AT ? 'assets/companion-idle.webp' : 'assets/companion-cheer.webp';
    mascot($('#room-mochi'), t, 8.3, [STICKER_AT + 0.1], 300, 0.6);
  }

  function endFrame(t) {
    const icon = pop(t, END_AT, 0.55);
    place($('#end-icon'), { s: icon.s, r: (1 - easeOut(seg(t, END_AT, END_AT + 0.55))) * -25 + Math.sin(t * 2.2) * 3, o: icon.o });
    const name = easeOut(seg(t, END_AT + 0.1, END_AT + 0.5));
    place($('#end-name'), { y: (1 - name) * 40, o: name });
    const tag = easeOut(seg(t, END_AT + 0.3, END_AT + 0.7));
    place($('#end-tag'), { y: (1 - tag) * 40, o: tag });
    place($('#end-grade'), pop(t, END_AT + 0.55, 0.45));
    const free = seg(t, END_AT + 0.85, END_AT + 1.3);
    place($('#end-free'), { y: (1 - easeOut(free)) * 80, s: kf(free, [[0, 0.9], [0.7, 1.04], [1, 1]]), o: easeOut(free) });
    mascot($('#end-mochi'), t, END_AT + 0.7, [END_AT + 1.3, END_AT + 2.2], 280, 0.2);
  }

  /** Confetti: each piece follows a drag + gravity path from its burst, so any frame can be drawn alone. */
  function confettiFrame(t) {
    ctx.clearRect(0, 0, 1080, stageH);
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
    soundTagFrame(t);
    if (t < 2.4) hookFrame(t);
    if (t > 1.6 && t < 8.4) missionFrame(t);
    if (t > 7.6 && t < 12.4) roomFrame(t);
    if (t > 11.6) endFrame(t);
    confettiFrame(t);
  };
  window.seek(0);
})();
