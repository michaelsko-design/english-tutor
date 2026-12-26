/** Draws a storyboard (videos.js) at any moment: await window.seek(seconds). */
(() => {
  const video = window.VIDEOS[window.VIDEO_ID]();
  const sheets = window.SHOT_META[video.folder].sheets;
  const $ = (selector) => document.querySelector(selector);
  const ASSETS = '../ad/young/assets/';
  const PHONE_W = 390;
  const CAPTURE_SCALE = 3;
  /** Where the app card may be, and the most of the app (CSS px) it shows */
  const CARD = { left: 132, width: 816, top: 494, bottom: 1476 };
  /** A whole phone (video.isPhone): its screen in the frame, at rest and where the filmed opening leaves it (hook3d) */
  const SCREEN_ASPECT = 844 / 390;
  const PHONE_REST = { left: 220, width: 640, top: 462 };
  const PHONE_FILMED = { left: 114.5, width: 851, top: 6.5 };
  const PHONE_BELOW = 1400;
  const RISE_S = 0.6;
  const PHONE_RADIUS = 0.128;
  const PHONE_BEZEL = 0.034;
  const FILM_FADE_S = 0.18;
  const SETTLE_S = 0.5;
  const FADE_S = 0.18;

  const clamp = (v) => Math.min(1, Math.max(0, v));
  const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
  const mix = (a, b, k) => a + (b - a) * k;
  const progress = (t, at, dur) => ease(clamp((t - at) / dur));
  const pop = (t, at) => { const k = clamp((t - at) / 0.32); return { k, scale: k < 0.7 ? mix(0.8, 1.05, k / 0.7) : mix(1.05, 1, (k - 0.7) / 0.3) }; };

  const captureOf = (name) => Object.assign(new Image(), { src: `shots/${video.folder}/${name}.jpg` });

  /** A phone capture whose panel scrolls: `scroll.tall` (the same panel captured on a very tall screen) moves under the panel's fixed header */
  function scrollingScreen({ img, scroll }) {
    const panel = sheets[img];
    const el = document.createElement('div');
    const body = document.createElement('div');
    const content = captureOf(scroll.tall);
    const px = (value) => `${value * CAPTURE_SCALE}px`;
    Object.assign(el.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0' });
    Object.assign(body.style, { position: 'absolute', overflow: 'hidden', left: px(panel.x + 1), width: px(panel.width - 2), top: px(scroll.top), height: px(panel.y + panel.height - 1 - scroll.top), borderRadius: `0 0 ${px(scroll.radius)} ${px(scroll.radius)}` });
    content.style.left = px(-panel.x - 1);
    body.append(content);
    el.append(captureOf(img), body);
    el.moveTo = (offset) => { content.style.top = px(panel.y - sheets[scroll.tall].y - scroll.top - offset); };
    return el;
  }

  const shots = video.shots.map((shot) => {
    const sheet = shot.isWhole ? { x: 0, y: 0, width: PHONE_W, height: 780 } : sheets[shot.img];
    const el = shot.scroll ? scrollingScreen(shot) : captureOf(shot.img);
    el.style.visibility = 'hidden';
    $('#card').append(el);
    return { ...shot, el, sheet, scale: CARD.width / sheet.width, pans: shot.pans ?? (shot.pan ? [shot.pan] : []) };
  });
  const rings = video.rings.map((ring) => { const el = document.createElement('div'); el.className = 'ring'; $('#rings').append(el); return { ...ring, el }; });

  const film = Array.from({ length: video.hook.frames ?? 0 }, (_, i) => Object.assign(new Image(), { src: `${video.hook.film}/${String(i).padStart(4, '0')}.jpg` }));
  if (film.length) $('#hook').classList.add('isFilm');
  else {
    $('#hook .small').innerHTML = `<span class="say pill">${video.hook.small}</span>`;
    $('#hook h1').innerHTML = `<span class="say">${video.hook.title}</span>`;
  }
  if (video.hook.size) $('#hook h1').style.fontSize = `${video.hook.size}px`;
  if (!film.length) $('#hook .cat').src = `${ASSETS}companion-${video.hook.cat}.webp`;
  $('#app').classList.toggle('isPhone', Boolean(video.isPhone));
  // `endNote`: a small second line in the end card's yellow box (what is Pro)
  if (video.endNote) {
    $('#end .free .say').insertAdjacentHTML('beforeend', `<small>${video.endNote}</small>`);
    for (const below of ['#end .link', '#end .cat']) $(below).style.marginTop = '44px';
  }
  // `mascot: 'teen'`: the raccoon of the app's design for older learners (capture/captureMascot.spec.ts), not the cat
  const isTeen = video.mascot === 'teen';
  $('#peek').src = isTeen ? 'shots/mascot/kai-wave.png' : `${ASSETS}companion-cheer.webp`;
  if (isTeen) {
    $('#end .cat').src = 'shots/mascot/kai-cheer.png';
    for (const id of ['#app', '#end']) $(id).classList.add('isTeen');
  }

  /** What part of the app a shot shows at t (app CSS px) */
  function viewOf(shot, t) {
    const from = scrollOf(shot, t);
    const maxHeight = (CARD.bottom - CARD.top) / shot.scale;
    const start = Math.max(0, Math.min(from, shot.sheet.height - maxHeight));
    return { x: shot.sheet.x, y: shot.sheet.y + start, height: Math.min(maxHeight, shot.sheet.height), scale: shot.scale };
  }
  const scrollOf = (shot, t) => shot.pans.reduce((value, pan) => mix(value, pan.to, progress(t, pan.at, pan.dur)), shot.from ?? 0);
  const currentIndex = (t) => shots.findLastIndex((shot) => t >= shot.at);

  function phoneAt(t) {
    // Without a filmed opening the phone rises from below
    if (!video.hook.film) return { ...PHONE_REST, top: mix(PHONE_BELOW, PHONE_REST.top, progress(t, video.hook.until - 0.2, RISE_S)), height: PHONE_REST.width * SCREEN_ASPECT };
    const k = progress(t, video.hook.until, SETTLE_S);
    const [left, width, top] = ['left', 'width', 'top'].map((key) => mix(PHONE_FILMED[key], PHONE_REST[key], k));
    return { left, width, top, height: width * SCREEN_ASPECT };
  }

  /** The whole captured screen, in a phone of the right proportions */
  function layOutPhone(t) {
    const index = currentIndex(t);
    const isFading = index > 0 && !shots[index].cut && t < shots[index].at + FADE_S;
    const { left, width, top, height } = phoneAt(t);
    const scale = width / PHONE_W;
    shots.forEach(({ el, at }, i) => {
      const isShown = i === index || (isFading && i === index - 1);
      el.style.visibility = isShown ? 'visible' : 'hidden';
      el.style.opacity = i === index && isFading ? String(clamp((t - at) / FADE_S)) : '1';
      el.style.transform = `scale(${scale / CAPTURE_SCALE})`;
    });
    const current = shots[index];
    const scrolled = current.scroll ? scrollOf(current, t) + sheets[current.scroll.tall].y - sheets[current.img].y : 0;
    if (current.scroll) current.el.moveTo(scrollOf(current, t));
    const px = (value) => `${value}px`;
    const bezel = width * PHONE_BEZEL;
    Object.assign($('#card').style, { left: px(left), width: px(width), top: px(top), height: px(height), borderRadius: px(width * PHONE_RADIUS), boxShadow: 'none' });
    Object.assign($('#phone').style, { display: 'block', left: px(left - bezel), width: px(width + 2 * bezel), top: px(top - bezel), height: px(height + 2 * bezel), borderRadius: px(width * PHONE_RADIUS + bezel) });
    return { shown: shots.filter(({ el }) => el.style.visibility === 'visible').map(({ el }) => el),
      toStage: (box) => ({ x: left + box.x * scale, y: top + (box.y - scrolled) * scale, w: box.width * scale, h: box.height * scale }) };
  }

  function layOut(t) {
    if (video.isPhone) return layOutPhone(t);
    const index = currentIndex(t);
    const shot = shots[index];
    const view = viewOf(shot, t);
    const isFading = index > 0 && !shot.cut && t < shot.at + FADE_S;
    let height = view.height * view.scale;
    if (index > 0) height = mix(viewOf(shots[index - 1], shot.at).height * shots[index - 1].scale, height, progress(t, shot.at, 0.2));
    const top = CARD.top + (CARD.bottom - CARD.top - height) / 2;
    shots.forEach((other, i) => {
      const isShown = i === index || (isFading && i === index - 1);
      other.el.style.visibility = isShown ? 'visible' : 'hidden';
      if (!isShown) return;
      const v = i === index ? view : viewOf(other, shot.at);
      other.el.style.opacity = i === index && isFading ? String(clamp((t - shot.at) / FADE_S)) : '1';
      other.el.style.transform = `translate(${-v.x * v.scale}px, ${-v.y * v.scale}px) scale(${v.scale / CAPTURE_SCALE})`;
    });
    Object.assign($('#card').style, { left: `${CARD.left}px`, width: `${CARD.width}px`, top: `${top}px`, height: `${height}px` });
    return { shown: shots.filter((s) => s.el.style.visibility === 'visible').map((s) => s.el),
      toStage: (box) => ({ x: CARD.left + (box.x - view.x) * view.scale, y: top + (box.y - view.y) * view.scale, w: box.width * view.scale, h: box.height * view.scale }) };
  }

  /** A tap is placed on the screen it was made on: the one just before the tap */
  function drawTap(t) {
    // On a whole phone the app's panel moves when an answer is checked, so the circle ends with the tap itself
    const fadeOf = ({ quick }) => (quick ? 0.16 : video.isPhone ? 0 : 0.3);
    const tap = video.taps.find((item) => t >= item.at - (item.quick ? 0.14 : 0.4) && t < item.at + fadeOf(item));
    const el = $('#tap');
    if (!tap) { el.style.opacity = '0'; return; }
    const { x, y, w, h } = layOut(tap.at - 0.001).toStage(tap.box);
    const k = clamp((t - tap.at + 0.4) / 0.4);
    el.style.opacity = t < tap.at ? String(clamp(k * 2)) : String(1 - clamp((t - tap.at) / fadeOf(tap)));
    el.style.transform = `scale(${(t < tap.at ? mix(1.4, 0.8, k) : 0.8 + (t - tap.at) * 2.4) * (tap.quick ? 0.8 : 1) * (video.isPhone ? 0.78 : 1)})`;
    el.style.left = `${x + w / 2}px`;
    el.style.top = `${y + h / 2}px`;
  }

  /** The earlier clips' confetti: each piece follows its own path from the burst, so any frame can be drawn alone */
  const CONFETTI_COLORS = ['#f472b6', '#22d3ee', '#fbbf24', '#a78bfa', '#34d399', '#fb7185'];
  const CONFETTI_PIECES = 90;
  const CONFETTI_S = 2.4;
  const random = (seed) => { const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  const context = $('#confetti').getContext('2d');
  function drawConfetti(t) {
    context.clearRect(0, 0, 1080, 1920);
    (video.confetti ?? []).forEach((at, burst) => {
      const age = t - at;
      if (age < 0 || age > CONFETTI_S) return;
      const travel = (1 - Math.exp(-2.2 * age)) / 2.2;
      for (let i = 0; i < CONFETTI_PIECES; i += 1) {
        const seed = burst * 1000 + i;
        const angle = random(seed) * Math.PI * 2;
        const speed = 1500 * (0.35 + random(seed + 0.5) * 0.8);
        const size = 14 + random(seed + 0.7) * 16;
        context.save();
        context.globalAlpha = 1 - clamp((age - 1.6) / 0.8);
        context.translate(540 + Math.cos(angle) * speed * travel, 900 + Math.sin(angle) * speed * travel + 420 * age * age);
        context.rotate(random(seed + 0.9) * 6.28 + age * 5);
        context.fillStyle = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
        context.fillRect(-size / 2, -size / 4, size, size / 2);
        context.restore();
      }
    });
  }

  const FILM_FPS = 30;
  async function drawFilm(t, appIn) {
    const frame = film[Math.min(film.length - 1, Math.round(t * FILM_FPS))];
    await frame.decode();
    if ($('#film').src !== frame.src) { $('#film').src = frame.src; await $('#film').decode(); }
    // The app scene waits underneath in the same place, so only the film fades
    if (appIn > 0 && appIn < 1) $('#app').style.opacity = '1';
    const line = video.hook.lines.find(({ from, to }) => t >= from && t < to);
    $('#line').style.opacity = line ? String(Math.min(line.from ? clamp((t - line.from) / 0.12) : 1, clamp((line.to - t) / 0.15))) : '0';
    if (line && $('#line .say').innerHTML !== line.html) $('#line .say').innerHTML = line.html;
    if (line) $('#line').style.fontSize = line.size ? `${line.size}px` : '';
    if (line) $('#line .say').style.transform = `scale(${line.from ? pop(t, line.from).scale : 1})`;
  }

  window.seek = async (t) => {
    drawConfetti(t);
    const { hook, endAt } = video;
    const appIn = film.length ? clamp((t - hook.until + FILM_FADE_S) / FILM_FADE_S) : progress(t, hook.until - 0.2, 0.35);
    const endIn = progress(t, endAt - 0.1, 0.35);
    $('#hook').style.opacity = String(1 - appIn);
    $('#app').style.opacity = String(appIn * (1 - endIn));
    $('#end').style.opacity = String(endIn);
    if (film.length) await drawFilm(t, appIn);
    else $('#hook .cat').style.transform = `translateY(${Math.sin(t * 3) * 14}px)`;
    if (!film.length) $('#hook mark').style.transform = `scale(${1 + 0.05 * Math.sin(clamp((t - 0.5) / 0.6) * Math.PI)})`;

    const caption = video.captions.findLast(({ at }) => t >= at - 0.2) ?? video.captions[0];
    const say = $('#caption .say');
    if (say.innerHTML !== caption.html) say.innerHTML = caption.html;
    const p = pop(t, caption.at - 0.2);
    say.style.transform = `scale(${p.scale})`;
    say.style.display = 'inline-block';
    say.style.opacity = String(clamp(p.k * 2));

    drawTap(t);
    const { shown, toStage } = layOut(t);
    for (const ring of rings) {
      const { x, y, w, h } = toStage(ring.box);
      Object.assign(ring.el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`,
        opacity: String(Math.min(clamp((t - ring.from) / 0.2), clamp((ring.to - t) / 0.2))) });
    }
    const hop = video.hops.reduce((sum, at) => sum + (t >= at && t < at + 0.5 ? Math.sin(((t - at) / 0.5) * Math.PI) : 0), 0);
    // The caption, the cat and the note come in once the phone has settled
    if (film.length) for (const id of ['#peek', '#note']) $(id).style.opacity = String(clamp((t - hook.until - 0.25) / 0.2));
    $('#peek').style.transform = `translateY(${-30 * hop + Math.sin(t * 2.6) * 6}px)`;
    $('#end .free').style.transform = `scale(${pop(t, endAt + 0.35).scale})`;
    $('#end .cat').style.transform = `rotate(${Math.sin((t - endAt) * 5) * 3}deg)`;
    await Promise.all(shown.flatMap((el) => (el instanceof Image ? [el] : [...el.querySelectorAll('img')])).map((img) => img.decode()));
  };
  window.videoInfo = { duration: video.duration, sounds: video.sounds, narration: video.narration ?? [], filmSound: video.hook.film && `${video.hook.film}/sound.wav`, filmVolume: video.hook.volume ?? 1, filmEnd: video.hook.until, music: video.music, checkAt: [0, ...(video.hook.lines ?? []).map(({ from, to }) => (from + to) / 2), ...video.captions.map(({ at }) => at + 0.5), ...video.hops.map((at) => at + 0.25), endAt() + 1] };
  function endAt() { return video.endAt; }
})();
