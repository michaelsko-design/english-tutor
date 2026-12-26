/**
 * Neutral-style word-list ad animation as a pure function of time: window.seek(t) puts every element
 * where it is at t seconds, so renderWordlistAd.mjs --neutral can render the frames one by one.
 * The app screens are the real captures in shots/ (their order and tap positions come from shots/meta.json);
 * the motion follows the app's own keyframes (src/index.css: rewardPop, starLand, companionHop).
 * window.adReady resolves when the captures are loaded.
 */
(() => {
  const IS_45 = document.documentElement.classList.contains('fmt45');
  const STAGE_H = IS_45 ? 1350 : 1920;
  const CARD_TOP = (IS_45 ? 228 : 440) + 14;
  const CARD_LEFT = 126 + 14;
  const SCREEN_W = 800;
  const SCREEN_H = 1040;
  /** Captures are 780 px wide (390 CSS px at 2x) */
  const SHOT_W = 780;
  const CSS_TO_SHOT = 2;
  const S = SCREEN_W / SHOT_W;
  const WINDOW_H = SCREEN_H / S;
  const MASCOT_SIZE = IS_45 ? 220 : 320;

  const SCENES = [
    { id: 's1', start: 0, end: 2.0 },
    { id: 's2', start: 2.0, end: 12.0 },
    { id: 's3', start: 12.0, end: 15.5 },
  ];
  const SCENE_FADE = 0.3;
  /** Beat 2: the list is typed, one captured key per step, then saved */
  const TYPE_FROM = 2.4;
  const TYPE_TO = 5.05;
  const SAVE_TAP_AT = 5.65;
  /** Beat 3: meaning match, letter magnets, the result, then the home screen's counters */
  const MATCH_AT = 5.95;
  const MATCH_TAP_AT = 7.0;
  const SPELL_AT = 7.9;
  const SPELL_FIRST_AT = 8.25;
  const SPELL_STEP = 0.2;
  const RESULT_AT = 10.15;
  const RESULT_TAP_AT = 10.6;
  const HOME_AT = 10.75;
  const COUNT_AT = 11.2;
  const PLAY_CAPTION_AT = 6.05;
  const END_AT = 12.15;
  const SHOT_FADE = 0.16;
  const FLY_GEMS = 5;
  const CONFETTI_COLORS = ['#f59e0b', '#fbbf24', '#34d399', '#22d3ee', '#f472b6', '#fb7185', '#6366f1'];
  const CARD_MID_Y = CARD_TOP + SCREEN_H / 2;

  // ---------- math ----------
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);
  const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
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
  const pop = (t, at, dur = 0.45) => {
    const k = seg(t, at, at + dur);
    return { s: kf(k, [[0, 0.4], [0.7, 1.12], [1, 1]]), o: t < at ? 0 : clamp(k / 0.5) };
  };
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
  const mascot = (el, t, at, hops = [], size = 300, phase = 0) => {
    const p = pop(t, at, 0.5);
    const h = hops.reduce((acc, hopAt) => (t >= hopAt && t < hopAt + 0.7 ? hop(t, hopAt) : acc), { y: 0, sx: 1, sy: 1 });
    el.style.transformOrigin = '50% 100%';
    place(el, { y: (h.y + bob(t, phase)) * size, s: p.s, sx: h.sx, sy: h.sy, o: p.o });
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];
  const scenes = SCENES.map((s) => ({ ...s, el: document.getElementById(s.id) }));
  const friends = $$('#s3 .friend');
  const ctx = $('#confetti').getContext('2d');
  $('#confetti').height = STAGE_H;

  /** Filled by load(): the screens over time, the taps, and where the counters are */
  let segments = [];
  let taps = [];
  let bursts = [];
  let counters = null;
  const shotEls = new Map();

  // ---------- the captured screens ----------
  const centerOf = (box) => ({ x: (box.x + box.width / 2) * CSS_TO_SHOT, y: (box.y + box.height / 2) * CSS_TO_SHOT });
  /** A point of a capture (capture px) on the stage, when the capture is scrolled to `top` */
  const toStage = (point, top) => ({ x: CARD_LEFT + point.x * S, y: CARD_TOP + (point.y - top) * S });

  function buildPlan(meta) {
    const boxTop = (name) => meta.boxes[name].y * CSS_TO_SHOT;
    const boxBottom = (name) => (meta.boxes[name].y + meta.boxes[name].height) * CSS_TO_SHOT;
    /** The sheet's top edge just inside the card */
    const sheetTop = (name) => boxTop(name) - 16;
    /** The sheet's bottom edge just inside the card (for a sheet taller than the card) */
    const sheetEnd = (name) => Math.max(sheetTop(name), boxBottom(name) + 16 - WINDOW_H);
    /** The importer, past its close-button bar: the heading, the title, the words and the preview */
    const importerTop = (name) => boxTop(name) + 150;
    const middle = (name) => (boxTop(name) + boxBottom(name)) / 2 - WINDOW_H / 2;

    const typeFrames = meta.typeFrames;
    const typeName = (i) => `type-${String(i).padStart(3, '0')}`;
    const typeStep = (TYPE_TO - TYPE_FROM) / typeFrames;
    const plan = [{ name: typeName(0), at: 0, top: importerTop(typeName(0)) }];
    for (let i = 1; i <= typeFrames; i += 1) plan.push({ name: typeName(i), at: TYPE_FROM + i * typeStep, top: importerTop(typeName(i)), isCut: true });
    // The finished list scrolls up to its save button
    const doneFrom = importerTop(typeName(typeFrames));
    plan.push({ name: 'type-done', at: TYPE_TO + 0.05, top: doneFrom, topTo: sheetEnd('type-done'), panAt: TYPE_TO + 0.15, panDur: 0.4, isCut: true });

    plan.push({ name: 'match-0', at: MATCH_AT, top: sheetTop('match-0') });
    plan.push({ name: 'match-ok', at: MATCH_TAP_AT, top: sheetTop('match-ok'), topTo: sheetEnd('match-ok'), panAt: MATCH_TAP_AT + 0.15, panDur: 0.4, isCut: true });

    const letters = meta.spell.word.length;
    plan.push({ name: 'spell-0', at: SPELL_AT, top: sheetTop('spell-0') });
    for (let i = 1; i <= letters; i += 1) plan.push({ name: `spell-${i}`, at: SPELL_FIRST_AT + (i - 1) * SPELL_STEP, top: sheetTop(`spell-${i}`), isCut: true });
    const checkAt = SPELL_FIRST_AT + letters * SPELL_STEP + 0.1;
    plan.push({ name: 'spell-ok', at: checkAt, top: sheetTop('spell-ok'), topTo: sheetEnd('spell-ok'), panAt: checkAt + 0.1, panDur: 0.35, isCut: true });

    plan.push({ name: 'result', at: RESULT_AT, top: middle('result') });
    plan.push({ name: 'home-before', at: HOME_AT, top: 0 });
    plan.push({ name: 'home-after', at: COUNT_AT, top: 0, isCut: true });

    const tapList = [
      { at: SAVE_TAP_AT, point: centerOf(meta.saveBox), top: sheetEnd('type-done'), isFirst: true, leaveAt: MATCH_AT - 0.05 },
      { at: MATCH_TAP_AT, point: centerOf(meta.match.tapBox), top: sheetTop('match-0'), isFirst: true, leaveAt: MATCH_TAP_AT + 0.45 },
      ...meta.spell.taps.map((box, i) => ({ at: SPELL_FIRST_AT + i * SPELL_STEP, point: centerOf(box), top: sheetTop(`spell-${i}`), isFirst: i === 0 })),
      { at: checkAt, point: centerOf(meta.spell.checkBox), top: sheetTop(`spell-${letters}`), leaveAt: checkAt + 0.35 },
      { at: RESULT_TAP_AT, point: centerOf(meta.result.saveBox), top: middle('result'), isFirst: true, leaveAt: HOME_AT + 0.05 },
    ].map((tap) => ({ ...tap, ...toStage(tap.point, tap.top) }));

    const gems = toStage(centerOf(meta['home-after'].gemsBox), 0);
    const streak = toStage(centerOf(meta['home-after'].streakBox), 0);
    const size = (box) => ({ w: box.width * CSS_TO_SHOT * S + 22, h: box.height * CSS_TO_SHOT * S + 22 });
    return {
      plan,
      tapList,
      checkAt,
      counters: { gems, streak, gemsSize: size(meta['home-after'].gemsBox), streakSize: size(meta['home-after'].streakBox) },
    };
  }

  function screenFrame(t) {
    let current = 0;
    for (let i = 0; i < segments.length; i += 1) if (t >= segments[i].at) current = i;
    segments.forEach((segment, i) => {
      const el = shotEls.get(segment.name);
      if (i !== current && !(i === current - 1 && !segments[current].isCut)) {
        el.style.opacity = '0';
        return;
      }
      const top = segment.topTo === undefined ? segment.top : lerp(segment.top, segment.topTo, easeInOut(seg(t, segment.panAt, segment.panAt + segment.panDur)));
      // A new screen fades in over the one before it; a new state of the same screen cuts
      const fade = i === current && !segment.isCut && segment.at > 0 ? seg(t, segment.at, segment.at + SHOT_FADE) : 1;
      el.style.transform = `translateY(${-top * S}px)`;
      el.style.opacity = String(fade);
      el.style.zIndex = i === current ? '2' : '1';
    });
  }

  /** The pointing hand: glides to each tap, presses, and leaves after the last tap of a group. */
  function handFrame(t) {
    const hand = $('#hand');
    const nextIdx = taps.findIndex((tap) => t < tap.at + 0.1);
    const lastTap = nextIdx === -1 ? taps[taps.length - 1] : taps[nextIdx - 1];
    const next = nextIdx === -1 ? null : taps[nextIdx];
    let x;
    let y;
    let o = 0;
    if (next && !next.isFirst && lastTap) {
      const k = easeInOut(seg(t, lastTap.at + 0.04, next.at));
      x = lerp(lastTap.x, next.x, k);
      y = lerp(lastTap.y, next.y, k);
      o = 1;
    } else if (next && t >= next.at - 0.55) {
      const k = easeInOut(seg(t, next.at - 0.5, next.at));
      x = lerp(next.x + 190, next.x, k);
      y = lerp(next.y + 300, next.y, k);
      o = seg(t, next.at - 0.55, next.at - 0.35);
    }
    if (o === 0 && lastTap && lastTap.leaveAt && t < lastTap.leaveAt) {
      x = lastTap.x;
      y = lastTap.y;
      o = 1 - seg(t, lastTap.leaveAt - 0.2, lastTap.leaveAt);
    }
    if (o === 0) {
      hand.style.opacity = '0';
      return;
    }
    const isPressing = taps.some((tap) => t > tap.at - 0.05 && t < tap.at + 0.1);
    // The fingertip is at the icon's top, a little left of its middle
    place(hand, { x: x - 50, y: y - 8, s: isPressing ? 0.86 : 1, o });
  }

  function rewardFrame(t) {
    const { gems, streak, gemsSize, streakSize } = counters;
    $$('.gem').forEach((el, i) => {
      const at = HOME_AT + 0.12 + i * 0.07;
      const k = seg(t, at, at + 0.5);
      const e = easeInOut(k);
      const side = (rand(i + 3) - 0.5) * 420;
      const x = lerp(540, gems.x, e) + side * Math.sin(Math.PI * e) - 34;
      const y = lerp(CARD_MID_Y + 120, gems.y, e) - Math.sin(Math.PI * e) * 120 - 34;
      place(el, { x, y, s: kf(k, [[0, 0.4], [0.3, 1.3], [1, 0.7]]), r: e * 360 * (i % 2 ? 1 : -1), o: k > 0 && k < 1 ? 1 : 0 });
    });
    const out = 1 - seg(t, 11.8, 11.95);
    const ring = (el, at, center, size) => {
      el.style.width = `${size.w}px`;
      el.style.height = `${size.h}px`;
      const p = pop(t, at, 0.4);
      place(el, { x: center.x - size.w / 2, y: center.y - size.h / 2, s: p.s * (1 + Math.sin(t * 9) * 0.03), o: p.o * out });
    };
    ring($('#ring-gems'), COUNT_AT, gems, gemsSize);
    ring($('#ring-streak'), COUNT_AT + 0.12, streak, streakSize);
    const plus = (el, at, center, dx) => {
      const p = pop(t, at, 0.4);
      const rise = easeOut(seg(t, at, at + 0.5));
      place(el, { x: center.x + dx, y: center.y + 50 + (1 - rise) * 40, s: p.s, o: p.o * out });
    };
    plus($('#plus-gems'), COUNT_AT + 0.05, gems, -150);
    plus($('#plus-streak'), COUNT_AT + 0.17, streak, -20);
  }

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

  /** The hook is whole at t = 0 (the thumbnail and the first two seconds), with a small pulse. */
  function hookFrame(t) {
    place($('#hook'), { s: 1 + Math.sin(t * 3.2) * 0.012 + kf(seg(t, 0.1, 0.6), [[0, 0], [0.5, 0.05], [1, 0]]) });
    mascot($('#hook-dj'), t, -1, [0.25, 1.15], 420);
  }

  function playFrame(t) {
    const cap = easeOut(seg(t, 2.05, 2.4));
    place($('#caption'), { y: (1 - cap) * 40, o: cap });
    const play = pop(t, PLAY_CAPTION_AT, 0.45);
    place($('#cap-play'), { s: play.s, o: play.o });
    const cardIn = easeOut(seg(t, 2.0, 2.45));
    const tapNudge = taps.reduce((acc, tap) => acc + (t > tap.at && t < tap.at + 0.18 ? Math.sin(seg(t, tap.at, tap.at + 0.18) * Math.PI) * 0.006 : 0), 0);
    place($('#card'), { y: (1 - cardIn) * 500, s: 1 - tapNudge, o: cardIn });
    screenFrame(t);
    handFrame(t);
    rewardFrame(t);
    const isHappy = (t >= MATCH_TAP_AT && t < SPELL_AT) || t >= bursts[1].at;
    // Only on a change of pose: setting the same src again reloads the image and blanks it for a frame
    const pose = isHappy ? '/art/neon-pop/companion-cheer.webp' : '/art/neon-pop/companion-think.webp';
    if ($('#dj-img').getAttribute('src') !== pose) $('#dj-img').src = pose;
    mascot($('#dj'), t, 2.3, [MATCH_TAP_AT, bursts[1].at, RESULT_AT, COUNT_AT], MASCOT_SIZE, 0.3);
  }

  function endFrame(t) {
    const icon = pop(t, END_AT, 0.6);
    place($('#icon'), { s: icon.s, r: (1 - easeOut(seg(t, END_AT, END_AT + 0.6))) * -30 + Math.sin(t * 2.2) * 3, o: icon.o });
    const name = easeOut(seg(t, END_AT + 0.2, END_AT + 0.65));
    place($('#name'), { y: (1 - name) * 50, o: name });
    // The tagline shows as it is spoken, after the name (renderWordlistAd.mjs)
    const tag = easeOut(seg(t, END_AT + 1.0, END_AT + 1.4));
    place($('#tag'), { y: (1 - tag) * 50, o: tag });
    const freeK = seg(t, END_AT + 1.35, END_AT + 1.8);
    place($('#free'), { x: (1 - easeOut(freeK)) * 200, s: kf(freeK, [[0, 0.8], [0.7, 1.06], [1, 1]]), o: easeOut(freeK) });
    friends.forEach((el, i) => mascot(el, t, END_AT + 0.7 + i * 0.15, [END_AT + 1.5 + i * 0.15], 300, i * 0.7));
  }

  /** Confetti: each piece follows a drag + gravity path from its burst, so any frame can be drawn alone. */
  function confettiFrame(t) {
    ctx.clearRect(0, 0, 1080, STAGE_H);
    bursts.forEach((burst, b) => {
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

  let isLoaded = false;
  window.seek = (t) => {
    sceneFrame(t);
    if (t < 2.4) hookFrame(t);
    if (isLoaded && t > 1.6 && t < 12.4) playFrame(t);
    if (t > 11.6) endFrame(t);
    if (isLoaded) confettiFrame(t);
  };

  async function load() {
    const meta = await (await fetch('shots/meta.json')).json();
    const { plan, tapList, checkAt, counters: found } = buildPlan(meta);
    segments = plan;
    taps = tapList;
    counters = found;
    const matchTap = taps.find((tap) => tap.at === MATCH_TAP_AT);
    bursts = [
      { at: MATCH_TAP_AT + 0.05, x: matchTap.x, y: matchTap.y, count: 70, spread: 120, power: 1500 },
      { at: checkAt + 0.05, x: 540, y: CARD_MID_Y - 120, count: 80, spread: 130, power: 1600 },
      { at: RESULT_AT + 0.05, x: 540, y: CARD_MID_Y, count: 90, spread: 140, power: 1700 },
      { at: END_AT + 0.1, x: 0, y: STAGE_H * 0.68, count: 80, spread: 55, power: 2200, angle: -55 },
      { at: END_AT + 0.1, x: 1080, y: STAGE_H * 0.68, count: 80, spread: 55, power: 2200, angle: -125 },
    ];
    window.adTimes = { taps: taps.map((tap) => tap.at), checkAt, typeFrom: TYPE_FROM, typeTo: TYPE_TO };
    const screen = $('#screen');
    await Promise.all(plan.map(({ name }) => {
      const img = new Image();
      img.alt = '';
      shotEls.set(name, img);
      screen.appendChild(img);
      img.src = `shots/${name}.jpg`;
      return img.decode();
    }));
    const fly = $('#gems-fly');
    for (let i = 0; i < FLY_GEMS; i += 1) {
      const gem = document.createElement('div');
      gem.className = 'abs gem center';
      const img = document.createElement('img');
      img.src = '/art/icons/ui-gem.webp';
      img.alt = '';
      gem.appendChild(img);
      fly.appendChild(gem);
    }
    isLoaded = true;
    window.seek(0);
  }

  window.seek(0);
  window.adReady = load();
})();
