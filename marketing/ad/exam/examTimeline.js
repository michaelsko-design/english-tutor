/**
 * Ad 5's animation as a pure function of time: window.seek(t) puts every element where it is at
 * t seconds, so renderExam.mjs can render the frames one by one. Calmer than the first ad: things
 * fade and rise (the app's sheetUp), the picked answer does the app's answerBounce, no confetti.
 */
(() => {
  const SCENES = [
    { id: 's1', start: 0, end: 2.15 },
    { id: 's2', start: 2.15, end: 7.15 },
    { id: 's3', start: 7.15, end: 12.15 },
    { id: 's4', start: 12.15, end: 15.5 },
  ];
  const SCENE_FADE = 0.4;

  /** The plan: an exam in 14 days, units 1-2, all four skills (buildExamPlan in src/data/examPrep.ts). */
  const DAYS_TO_EXAM = 14;
  const DATES = ['יום ד׳, 18.11', 'יום ה׳, 19.11', 'יום ו׳, 20.11', 'שבת, 21.11', 'יום א׳, 22.11', 'יום ב׳, 23.11', 'יום ג׳, 24.11',
    'יום ד׳, 25.11', 'יום ה׳, 26.11', 'יום ו׳, 27.11', 'שבת, 28.11', 'יום א׳, 29.11', 'יום ב׳, 30.11', 'יום ג׳, 1.12'];
  const SKILLS = ['🔤 אוצר מילים', '📝 דקדוק', '🧩 בניית משפטים', '📖 הבנת הנקרא'];
  const BLOCKS = [1, 2].flatMap((unit) => SKILLS.map((skill) => `${skill} · יח׳ ${unit}`));
  const FOCUSED_DAYS = DAYS_TO_EXAM - 2;
  const REVIEW_LABEL = '🔁 חזרה כללית על כל החומר';
  const MOCK_LABEL = '🎓 סימולציית מבחן';
  /** First-try scores of the practice days (8 questions a session). */
  const SCORES = [88, 75, 100, 88, 75, 88, 100, 88, 75, 88, 100, 88, 88];
  /** When each practice day is ticked off: slowly at first, then the days run by. */
  const TICKS = [3.0, 3.5, 3.95, 4.35, 4.7, 5.0, 5.25, 5.47, 5.67, 5.85, 6.02, 6.18, 6.34];
  const TICK_FADE = 0.22;
  const ROW_PITCH = 142;
  const MAX_SCROLL = 1410;

  const QUIZ_IN = 7.2;
  const TAP_AT = 8.55;
  const CERT_AT = 9.7;
  const END_AT = 12.3;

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

  const place = (el, { x = 0, y = 0, s = 1, sx = 1, sy = 1, o = 1 } = {}) => {
    el.style.transform = `translate(${x}px, ${y}px) scale(${s * sx}, ${s * sy})`;
    el.style.opacity = String(o);
  };
  /** Fades in while rising `dist` px. */
  const rise = (t, at, dur = 0.5, dist = 40) => {
    const k = easeOut(seg(t, at, at + dur));
    return { y: (1 - k) * dist, o: k };
  };
  const bob = (t, phase = 0) => Math.sin((t + phase) * 1.7) * 0.012;
  /** A small, single hop (the app's companionHop, at a third of its height). */
  const hop = (t, at, dur = 0.7) => kf(seg(t, at, at + dur), [[0, 0], [0.35, -0.07], [0.8, 0], [1, 0]]);

  // ---------- elements ----------
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];
  const scenes = SCENES.map((s) => ({ ...s, el: document.getElementById(s.id) }));
  const caps = $$('.cap').map((el) => ({ el, a: Number(el.dataset.in), b: Number(el.dataset.out) }));

  const rows = DATES.map((date, i) => {
    const isMock = i === DAYS_TO_EXAM - 1;
    const focus = isMock ? MOCK_LABEL : i === DAYS_TO_EXAM - 2 ? REVIEW_LABEL : BLOCKS[i % BLOCKS.length];
    void FOCUSED_DAYS;
    const el = document.createElement('div');
    el.className = 'row';
    el.innerHTML = `<div class="ring"></div>
      <div class="text"><div class="top"><span class="date">${date}</span>
        <span class="badge upcoming">בהמשך</span><span class="score" lang="en">${isMock ? '' : `${SCORES[i]}%`}</span></div>
        <p class="focus">${focus}</p></div>
      <div class="act"${isMock ? ' style="width:262px"' : ''}><span class="soon">🔒 ${isMock ? 'אחרי התרגולים' : 'בקרוב'}</span>
        <span class="start">${isMock ? 'התחל סימולציה' : 'התחל'}</span><span class="again">✓ תרגל שוב</span></div>`;
    $('#plan-rows').appendChild(el);
    const q = (sel) => el.querySelector(sel);
    return { el, isMock, ring: q('.ring'), badge: q('.badge'), score: q('.score'), soon: q('.soon'), start: q('.start'), again: q('.again') };
  });

  /** The tapped option's centre, in the panel's own (unscaled) pixels. */
  const tapPoint = (() => {
    let el = $('#opt-ok');
    let x = el.offsetWidth * 0.62;
    let y = el.offsetHeight / 2;
    while (el && el.id !== 'quiz') {
      x += el.offsetLeft;
      y += el.offsetTop;
      el = el.offsetParent;
    }
    return { x, y };
  })();

  // ---------- frames ----------
  function sceneFrame(t) {
    scenes.forEach(({ el, start, end }) => {
      const vin = start === 0 ? 1 : easeOut(seg(t, start - SCENE_FADE / 2, start + SCENE_FADE / 2));
      const vout = seg(t, end - SCENE_FADE / 2, end + SCENE_FADE / 2);
      el.style.opacity = String(Math.min(vin, 1 - vout));
    });
    // The city drifts slowly under the whole ad
    $('#bg').style.transform = `translateY(${lerp(0, -70, t / 15)}px) scale(1.04)`;
  }

  /** Whole at t = 0 (the thumbnail and the first two seconds are the hook). */
  function hookFrame(t) {
    place($('#hook-line'), { s: lerp(1, 1.025, seg(t, 0, 2.2)) });
    const card = rise(t, 0.45, 0.55, 50);
    place($('#hook-card'), card);
    place($('#kai-hook'), { y: bob(t) * 600, o: 1 });
  }

  function planFrame(t) {
    place($('#plan'), rise(t, 2.15, 0.55, 70));
    const done = TICKS.map((at) => seg(t, at, at + TICK_FADE));
    const doneCount = TICKS.filter((at) => t >= at).length;
    const daysLeft = DAYS_TO_EXAM - doneCount;
    $('#plan-left').textContent = daysLeft === 1 ? 'המבחן מחר!' : `עוד ${daysLeft} ימים למבחן`;
    $('#plan-count').textContent = `${doneCount}/${DAYS_TO_EXAM}`;
    $('#plan-fill').style.transform = `scaleX(${done.reduce((sum, k) => sum + easeOut(k), 0) / DAYS_TO_EXAM})`;

    rows.forEach((row, i) => {
      const isDone = row.isMock ? 0 : done[i];
      const isToday = (i === 0 ? 1 : done[i - 1]) * (1 - isDone);
      const state = isDone > 0.5 ? 'done' : isToday > 0.5 ? 'today' : 'upcoming';
      row.badge.className = `badge ${state}`;
      row.badge.textContent = state === 'done' ? '✅ בוצע' : state === 'today' ? '⭐ היום' : 'בהמשך';
      row.score.style.opacity = String(isDone * 0.8);
      row.ring.style.opacity = String(isToday);
      row.soon.style.opacity = String(1 - Math.max(isDone, isToday));
      row.start.style.opacity = String(isToday);
      row.again.style.opacity = String(isDone);
      const bump = row.isMock ? 0 : kf(seg(t, TICKS[i], TICKS[i] + 0.35), [[0, 0], [0.4, 1], [1, 0]]);
      row.el.style.transform = `scale(${1 + bump * 0.015})`;
    });
    // The list follows the day being practised (kept second from the top)
    const progress = TICKS.reduce((sum, at) => sum + easeInOut(seg(t, at, at + 0.4)), 0);
    $('#plan-rows').style.transform = `translateY(${-clamp((progress - 1) * ROW_PITCH, 0, MAX_SCROLL)}px)`;
  }

  function quizFrame(t) {
    const gone = easeInOut(seg(t, CERT_AT - 0.1, CERT_AT + 0.3));
    const enter = rise(t, QUIZ_IN, 0.5, 60);
    place($('#quiz'), { y: enter.y - gone * 40, s: 1 - gone * 0.04, o: enter.o * (1 - gone) });
    $('#quiz-fill').style.transform = `scaleX(${lerp(6, 7, easeOut(seg(t, TAP_AT, TAP_AT + 0.4))) / 12})`;

    const tap = seg(t, TAP_AT - 0.25, TAP_AT + 0.35);
    place($('#tap'), { x: tapPoint.x, y: tapPoint.y, s: kf(tap, [[0, 1.5], [0.42, 0.8], [1, 1.5]]), o: kf(tap, [[0, 0], [0.42, 1], [1, 0]]) });
    const picked = seg(t, TAP_AT, TAP_AT + 0.18);
    $('#opt-ok .ok').style.opacity = String(picked);
    place($('#opt-ok .tick'), { s: lerp(0.6, 1, easeOut(picked)), o: picked });
    // answerBounce (src/index.css)
    const bounce = seg(t, TAP_AT, TAP_AT + 0.45);
    $('#opt-ok').style.transform = `translateY(${kf(bounce, [[0, 0], [0.35, -10], [0.65, 2], [1, 0]])}px) scale(${kf(bounce, [[0, 1], [0.35, 1.03], [0.65, 0.99], [1, 1]])})`;

    const cert = easeOut(seg(t, CERT_AT + 0.05, CERT_AT + 0.65));
    place($('#cert'), { y: (1 - cert) * 90, s: lerp(0.96, 1, cert), o: cert });
  }

  /** Kai stands by the screen: idle over the plan, thinking over the question, cheering at the certificate. */
  function kaiFrame(t) {
    const enter = rise(t, 2.3, 0.6, 60);
    const leave = seg(t, 11.95, 12.25);
    const size = $('#kai-side').offsetHeight;
    place($('#kai-side'), { y: enter.y + (bob(t, 1) + hop(t, CERT_AT + 0.4)) * size, o: enter.o * (1 - leave) });
    const think = seg(t, QUIZ_IN, QUIZ_IN + 0.25) * (1 - seg(t, TAP_AT, TAP_AT + 0.2));
    const cheer = seg(t, TAP_AT, TAP_AT + 0.2);
    $('#kai-idle').style.opacity = String(1 - Math.max(think, cheer));
    $('#kai-think').style.opacity = String(think);
    $('#kai-cheer').style.opacity = String(cheer);
  }

  function endFrame(t) {
    place($('#end-name'), rise(t, END_AT - 0.1, 0.55, 40));
    const bar = easeOut(seg(t, END_AT + 0.2, END_AT + 0.7));
    place($('#end-bar'), { sx: bar, o: bar });
    place($('#end-sub'), rise(t, END_AT + 0.3, 0.55, 40));
    const kai = rise(t, END_AT + 0.1, 0.6, 60);
    place($('#kai-end'), { y: kai.y + bob(t, 2) * 430, o: kai.o });
    place($('#end-free'), rise(t, END_AT + 0.7, 0.55, 40));
    place($('#end-tag'), rise(t, END_AT + 1.0, 0.55, 40));
  }

  function captionFrame(t) {
    caps.forEach(({ el, a, b }) => {
      const vin = easeOut(seg(t, a, a + 0.45));
      const vout = seg(t, b - 0.3, b);
      place(el, { y: (1 - vin) * 30, o: vin * (1 - vout) });
    });
  }

  window.seek = (t) => {
    sceneFrame(t);
    if (t < 2.6) hookFrame(t);
    if (t > 1.7 && t < 7.6) planFrame(t);
    if (t > 6.7 && t < 12.6) quizFrame(t);
    kaiFrame(t);
    if (t > 11.7) endFrame(t);
    captionFrame(t);
  };
  window.seek(0);
})();
