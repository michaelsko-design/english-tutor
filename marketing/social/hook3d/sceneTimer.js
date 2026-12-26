/**
 * The 3D opening of V2: a study desk with a wobbly tower of thick textbooks. An orange kitchen timer set to 5 minutes
 * jumps in from the right and knocks the tower over (cannon-es physics); the phone drops onto the two books that stay,
 * wakes with today's mission, and the camera moves in to it. For Flow the timer's face is blank: the "5" is laid on its
 * take, at the place in info.json `quads`.
 */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SCREEN, add, appScreen, blankScreen, buildPhone, canvasTexture, clamp, fill, film, lamp, material, scene, screenGlow, seeded, smooth } from './kit.js';

const DURATION = 3.6;
const HIT_AT = 0.56;
const TIMER_IN_AT = 0.2;
const TIMER_DOWN_AT = 1.12;
const PHONE_DROP_AT = 1.0;
const PHONE_LANDS_AT = 1.38;
const WAKE_AT = 1.74;
const PUSH = [2.05, 3.42];
/** For this long the hit keeps the books moving, so they all clear the phone's place */
const SHOVE_S = 0.36;
const STEP = 1 / 240;
/** The two books that stay are this high; the phone stands on them, so nothing before it covers its screen */
const DESK_Y = -0.76;
const TOWER_Z = SCREEN.z - 0.05;
const BOOK_COLORS = ['#c8443c', '#2f6f9f', '#e0a52e', '#3f8f6b', '#7a4b86', '#d9763a', '#3b4f86', '#b83b5e', '#5a9aa8', '#8c5a3a', '#4c8a48', '#c98a2e'];
const THICKNESS = [0.4, 0.36, 0.5, 0.38, 0.56, 0.42, 0.48, 0.36, 0.52, 0.4, 0.46, 0.38];
const STAYING = 2;
const TIMER = { radius: 0.82, depth: 0.5, face: 0.66 };
const TIMER_REST = new THREE.Vector3(1.86, DESK_Y + TIMER.radius + 0.1, 1.15);
const TIMER_HIT = new THREE.Vector3(1.95, 1.75, 0.15);

scene.background = new THREE.Color('#a9c6d6');
scene.fog = new THREE.Fog('#bcd2dc', 26, 60);
scene.environmentIntensity = 0.36;
lamp.color.set('#ffe9c4');
lamp.intensity = 2.6;
fill.intensity = 0.45;

function buildRoom() {
  const wood = canvasTexture(1024, 1024, (c, w, h) => {
    c.fillStyle = '#c99a63'; c.fillRect(0, 0, w, h);
    const random = seeded(5);
    for (let i = 0; i < 420; i += 1) {
      const y = random() * h;
      c.strokeStyle = random() > 0.5 ? '#a97a45' : '#dcb27c';
      c.globalAlpha = 0.12 + random() * 0.2;
      c.lineWidth = 1 + random() * 3;
      c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w / 3, y + random() * 18 - 9, (2 * w) / 3, y + random() * 18 - 9, w, y); c.stroke();
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(2, 3);
  add(new RoundedBoxGeometry(26, 0.6, 22, 4, 0.12), material('#ffffff', { map: wood, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5 }), [0, DESK_Y - 0.3, 6]);
  const wall = add(new THREE.PlaneGeometry(40, 26), material('#a7c5d6', { roughness: 0.9 }), [0, 11, -5]);
  wall.castShadow = false;
}

function buildGlobe() {
  const globe = new THREE.Group();
  const map = canvasTexture(1024, 512, (c, w, h) => {
    c.fillStyle = '#4f9cc4'; c.fillRect(0, 0, w, h);
    const random = seeded(21);
    c.fillStyle = '#8fbf6a';
    for (let land = 0; land < 7; land += 1) {
      const [x, y] = [random() * w, h * (0.25 + random() * 0.5)];
      for (let i = 0; i < 16; i += 1) { c.beginPath(); c.ellipse(x + (random() - 0.5) * 150, y + (random() - 0.5) * 130, 18 + random() * 38, 14 + random() * 30, random() * 3, 0, 7); c.fill(); }
    }
  });
  add(new THREE.SphereGeometry(0.95, 64, 40), material('#ffffff', { map, roughness: 0.35, clearcoat: 0.6 }), [0, 1.75, 0], globe);
  const brass = material('#c79a4b', { metalness: 0.8, roughness: 0.35 });
  add(new THREE.TorusGeometry(1.06, 0.045, 12, 60, Math.PI), brass, [0, 1.75, 0], globe).rotation.z = -Math.PI / 2 - 0.4;
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 16), brass, [0, 0.42, 0], globe);
  add(new THREE.CylinderGeometry(0.5, 0.62, 0.14, 40), material('#7a4a2a', { roughness: 0.4, clearcoat: 0.5 }), [0, 0.07, 0], globe);
  globe.position.set(-2.55, DESK_Y, -3.1);
  scene.add(globe);
}

function buildPencilCup() {
  const cup = new THREE.Group();
  const profile = [[0, 0], [0.42, 0], [0.45, 0.05], [0.47, 1.05], [0.43, 1.05], [0.41, 0.1]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(profile, 48), material('#f5efe2', { roughness: 0.35, clearcoat: 0.8, side: THREE.DoubleSide }), [0, 0, 0], cup);
  [['#f2b632', -0.18, 0.1, 1.9], ['#d9483b', 0.16, 0.05, 2.05], ['#3f8f6b', 0.02, -0.16, 1.8], ['#3b6fb0', -0.02, 0.2, 1.7]].forEach(([color, x, z, length]) => {
    const pencil = new THREE.Group();
    add(new THREE.CylinderGeometry(0.06, 0.06, length, 6), material(color, { roughness: 0.45, clearcoat: 0.4 }), [0, length / 2, 0], pencil);
    add(new THREE.ConeGeometry(0.06, 0.16, 6), material('#e8c79a'), [0, length + 0.08, 0], pencil);
    pencil.position.set(x * 0.6, 0.08, z * 0.6);
    pencil.rotation.set(z * 0.9, 0, -x * 0.9);
    cup.add(pencil);
  });
  cup.position.set(2.5, DESK_Y, -2.7);
  scene.add(cup);
}

/** A thick textbook lying flat, its spine to the camera */
function buildBook(index, size) {
  const book = new THREE.Group();
  const [width, height, depth] = size;
  const cover = material(BOOK_COLORS[index % BOOK_COLORS.length], { roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const BOARD = 0.045;
  for (const side of [-1, 1]) add(new RoundedBoxGeometry(width, BOARD, depth, 3, 0.02), cover, [0, side * (height / 2 - BOARD / 2), 0], book);
  add(new RoundedBoxGeometry(width, height, 0.09, 4, 0.04), cover, [0, 0, depth / 2 - 0.035], book);
  const paper = canvasTexture(256, 64, (c, w, h) => {
    c.fillStyle = '#f6eedb'; c.fillRect(0, 0, w, h);
    for (let y = 1; y < h; y += 3) { c.fillStyle = y % 2 ? '#e2d5b8' : '#ebe0c8'; c.fillRect(0, y, w, 1); }
  });
  add(new THREE.BoxGeometry(width - 0.12, height - 2 * BOARD, depth - 0.12), material('#ffffff', { map: paper, roughness: 0.9 }), [0, 0, -0.01], book);
  const band = material('#f7ead0', { roughness: 0.5 });
  for (const x of [-0.78, 0.78]) add(new THREE.BoxGeometry(0.07, height * 0.94, 0.012), band, [x * (width / 2), 0, depth / 2 + 0.012], book);
  scene.add(book);
  return book;
}

/** The timer's face: "5 minutes", with those five minutes marked on the dial */
const face = () => canvasTexture(700, 700, (c) => {
  c.translate(350, 350);
  const minute = (m) => (m / 60) * Math.PI * 2 - Math.PI / 2;
  c.fillStyle = '#ff7f1f';
  c.beginPath(); c.arc(0, 0, 330, minute(0), minute(5)); c.arc(0, 0, 236, minute(5), minute(0), true); c.fill();
  for (let m = 0; m < 60; m += 1) {
    const isMain = m % 5 === 0;
    c.strokeStyle = '#4a3020'; c.lineWidth = isMain ? 13 : 5; c.lineCap = 'round';
    const [cos, sin] = [Math.cos(minute(m)), Math.sin(minute(m))];
    c.beginPath(); c.moveTo(cos * (isMain ? 282 : 304), sin * (isMain ? 282 : 304)); c.lineTo(cos * 322, sin * 322); c.stroke();
  }
  c.fillStyle = '#33211a'; c.textAlign = 'center'; c.direction = 'rtl';
  c.font = '900 350px "Rubik Variable"'; c.fillText('5', 0, 92);
  c.font = '800 104px "Rubik Variable"'; c.fillText('דקות', 0, 200);
});

function buildTimer() {
  const timer = new THREE.Group();
  const orange = material('#ff7a1a', { roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.15 });
  const steel = material('#e8e4dc', { metalness: 0.75, roughness: 0.25 });
  const [r, d] = [TIMER.radius, TIMER.depth / 2];
  const profile = [[0, -d], [r * 0.8, -d], [r * 0.95, -d * 0.7], [r, -d * 0.2], [r, d * 0.45], [r * 0.95, d * 0.85], [r * 0.87, d], [r * 0.82, d * 0.86], [0, d * 0.86]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(new THREE.SplineCurve(profile.slice(1, 8)).getPoints(50), 96), orange, [0, 0, 0], timer).rotation.x = Math.PI / 2;
  add(new THREE.CircleGeometry(r * 0.84, 64), orange, [0, 0, -d + 0.002], timer).rotation.y = Math.PI;
  add(new THREE.CircleGeometry(TIMER.face + 0.02, 96), material('#fffaf0', { roughness: 0.4 }), [0, 0, d * 0.88], timer).castShadow = false;
  if (!window.IS_FOR_FLOW) add(new THREE.PlaneGeometry(2 * TIMER.face, 2 * TIMER.face), material('#ffffff', { map: face(), transparent: true, roughness: 0.4 }), [0, 0, d * 0.88 + 0.004], timer).castShadow = false;
  add(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 24), steel, [0, r + 0.05, 0], timer);
  add(new RoundedBoxGeometry(0.4, 0.16, 0.26, 4, 0.06), orange, [0, r + 0.17, 0], timer);
  for (const side of [-1, 1]) {
    const foot = add(new THREE.CapsuleGeometry(0.07, 0.16, 6, 14), steel, [side * 0.42, -r * 0.93, 0], timer);
    foot.rotation.z = side * 0.42;
  }
  scene.add(timer);
  return timer;
}

const bounce = (t, period, height) => (t <= 0 || t >= period ? 0 : 4 * height * (t / period) * (1 - t / period));

function timerPose(t) {
  const position = new THREE.Vector3();
  let tilt;
  if (t < HIT_AT) {
    const k = clamp((t - TIMER_IN_AT) / (HIT_AT - TIMER_IN_AT));
    position.set(6.2 + (TIMER_HIT.x - 6.2) * k, 0.55 + (TIMER_HIT.y - 0.55) * k + Math.sin(k * Math.PI) * 0.5, 1 + (TIMER_HIT.z - 1) * k);
    tilt = -0.75 + 1.05 * k;
  } else {
    const k = clamp((t - HIT_AT) / (TIMER_DOWN_AT - HIT_AT));
    position.lerpVectors(TIMER_HIT, TIMER_REST, k);
    position.x -= Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.55;
    position.y = TIMER_HIT.y + (TIMER_REST.y - TIMER_HIT.y) * k ** 2 + Math.sin(k * Math.PI) * 0.28;
    const after = t - TIMER_DOWN_AT;
    position.y += bounce(after, 0.24, 0.2) + bounce(after - 0.24, 0.13, 0.05);
    tilt = after < 0 ? 0.3 - 0.42 * k : -0.12 * Math.cos(after * 21) * Math.exp(-after * 6);
  }
  return { position, tilt };
}

/** The tower's books at each physics step from the hit on; before it they only sway */
function toppleTower(books) {
  const swayed = (book, t) => {
    const k = (book.restY - DESK_Y) / 5;
    return { x: book.x + Math.sin(t * 8.5) * 0.17 * k ** 1.5, tilt: Math.sin(t * 8.5) * -0.035 * k };
  };
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -21, 0) });
  // Books slide off each other easily, or friction would drag the lower ones back onto the pile
  world.defaultContactMaterial.friction = 0.06;
  world.defaultContactMaterial.restitution = 0.16;
  world.solver.iterations = 30;
  const wall = (half, position) => world.addBody(new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(...half)), position: new CANNON.Vec3(...position) }));
  wall([20, 0.5, 20], [0, DESK_Y - 0.5, 0]);
  wall([20, 10, 0.2], [0, 8, -2]);
  const random = seeded(77);
  for (const book of books) {
    const isStaying = book.index < STAYING;
    const { x, tilt } = swayed(book, HIT_AT);
    book.body = new CANNON.Body({ mass: isStaying ? 0 : 1, shape: new CANNON.Box(new CANNON.Vec3(...book.size.map((v) => v / 2))), position: new CANNON.Vec3(isStaying ? book.x : x, book.restY, TOWER_Z), linearDamping: 0.02, angularDamping: 0.08 });
    book.body.quaternion.setFromEuler(0, book.turn, isStaying ? 0 : tilt);
    if (!isStaying) {
      const near = Math.exp(-(((book.restY - TIMER_HIT.y) / 1.5) ** 2));
      // The higher a book, the more it lifts, so the tower bursts apart instead of tipping over in one piece
      const lift = (book.index - STAYING) / (books.length - STAYING);
      book.speed = 8.2 + 3.4 * near + random() * 1.8;
      book.body.velocity.set(-book.speed, 1.2 + 4.6 * lift + random() * 1.4, (random() - 0.35) * 5);
      book.body.angularVelocity.set((random() - 0.5) * 5, (random() - 0.5) * 7, 1 + random() * 5);
    }
    world.addBody(book.body);
  }
  const ball = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, shape: new CANNON.Sphere(TIMER.radius) });
  world.addBody(ball);
  const path = [];
  for (let i = 0; HIT_AT + i * STEP <= DURATION + STEP; i += 1) {
    path.push(books.map(({ body }) => ({ p: new THREE.Vector3().copy(body.position), q: new THREE.Quaternion().copy(body.quaternion) })));
    const [now, next] = [timerPose(HIT_AT + i * STEP).position, timerPose(HIT_AT + (i + 1) * STEP).position];
    ball.position.copy(now);
    ball.velocity.copy(next.sub(now).divideScalar(STEP));
    if (i * STEP < SHOVE_S) for (const { body, speed } of books) if (speed) body.velocity.x = Math.min(body.velocity.x, -speed);
    world.step(STEP);
  }
  return (book, t) => {
    if (t >= HIT_AT) {
      const at = (t - HIT_AT) / STEP;
      const [from, to] = [path[Math.floor(at)], path[Math.min(path.length - 1, Math.floor(at) + 1)]].map((all) => all[book.index]);
      return { p: from.p.clone().lerp(to.p, at % 1), q: from.q.clone().slerp(to.q, at % 1) };
    }
    const { x, tilt } = book.index < STAYING ? { x: book.x, tilt: 0 } : swayed(book, t);
    return { p: new THREE.Vector3(x, book.restY, TOWER_Z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, book.turn, tilt)) };
  };
}

async function start() {
  await document.fonts.load('900 190px "Rubik Variable"', '5דקות');
  buildRoom();
  buildGlobe();
  buildPencilCup();
  const { phone, glass } = buildPhone(window.IS_FOR_FLOW ? blankScreen() : await appScreen());
  const timer = buildTimer();
  const random = seeded(12);
  let top = DESK_Y;
  const books = THICKNESS.map((height, index) => {
    const isStaying = index < STAYING;
    const size = [isStaying ? 2.75 - index * 0.15 : 2.3 + random() * 0.5, height, isStaying ? 1.75 : 1.6 + random() * 0.3];
    const book = { index, size, restY: top + height / 2, x: isStaying ? 0 : (random() - 0.5) * 0.42, turn: (random() - 0.5) * (isStaying ? 0.05 : 0.24) };
    top += height;
    return { ...book, group: buildBook(index, size) };
  });
  const bookAt = toppleTower(books);

  function poseWorld(t) {
    for (const book of books) {
      const { p, q } = bookAt(book, t);
      book.group.position.copy(p);
      book.group.quaternion.copy(q);
    }
    const { position, tilt } = timerPose(t);
    timer.position.copy(position);
    timer.rotation.set(0, -0.16, tilt);
    const fall = clamp((PHONE_LANDS_AT - t) / (PHONE_LANDS_AT - PHONE_DROP_AT));
    phone.visible = t > PHONE_DROP_AT;
    phone.position.y = 7.5 * fall * (2 - fall) * (fall > 0 ? 1 : 0) + bounce(t - PHONE_LANDS_AT, 0.2, 0.22) + bounce(t - PHONE_LANDS_AT - 0.2, 0.1, 0.05);
    const wake = smooth(clamp((t - WAKE_AT) / 0.26));
    glass.color.setScalar(window.IS_FOR_FLOW ? 0.003 + 0.997 * wake : wake);
    screenGlow.intensity = 7 * wake * (1 - clamp((t - DURATION + 0.5) / 0.4));
  }

  film({
    duration: DURATION, poseWorld, push: PUSH,
    start: { position: new THREE.Vector3(1.3, 4.6, 21.4), target: new THREE.Vector3(0, 2.2, -0.6) },
    drift: { position: new THREE.Vector3(0.4, 4.4, 20.2), target: new THREE.Vector3(0, 2.1, -0.6) },
    // The timer's face, clockwise from its top left
    quadsAt: (t) => {
      const { position, tilt } = timerPose(t);
      const matrix = new THREE.Matrix4().compose(position, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.16, tilt)), new THREE.Vector3(1, 1, 1));
      return [[[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => new THREE.Vector3(x * TIMER.face, y * TIMER.face, (TIMER.depth / 2) * 0.88).applyMatrix4(matrix))];
    },
  });
  return { duration: DURATION, hit: HIT_AT, timerDown: TIMER_DOWN_AT, phoneLands: PHONE_LANDS_AT, wake: WAKE_AT };
}
/** The face to lay on Flow's take */
window.labels = () => [face().image.toDataURL('image/png')];
window.ready = start();
