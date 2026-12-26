/**
 * The 3D opening of V4: a school corridor. Three giant school books make a staircase, grade 5, grade 6, and then
 * grade 7, as thick as a wall. A school bag hops up, crashes into the wall and falls back; the two missing steps
 * slide in, it hops up beside the phone, which wakes, and the camera moves in to it. For Flow the spines are blank:
 * the grades are laid on its take, at the places in info.json `quads`.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SCREEN, add, appScreen, blankScreen, buildPhone, canvasTexture, clamp, fill, film, lamp, material, scene, screenGlow, seeded, smooth } from './kit.js';

/** The camera rests on the phone for the last 0.6 s: Flow runs late, and its first take ended before it got there */
const DURATION = 4.8;
const BUMP_AT = 1.36;
const WAKE_AT = 3.04;
const PUSH = [3.08, 4.2];
/** The phone stands at height 0 on the last book, so the stairs before it never cover its screen */
const RISER = 0.5;
const TREAD = 0.82;
const FLOOR_Y = -5 * RISER;
const WALL_Z = 0.35;
const BACK_Z = -1.9;
const WIDTH = 4.5;
/** Bottom to top: how many risers thick, and how many treads it reaches out before the wall */
const BOOKS = [
  { grade: 'כיתה ה׳', color: '#2f7fb0', from: 0, risers: 1, treads: 4 },
  { grade: 'כיתה ו׳', color: '#3c9467', from: 1, risers: 1, treads: 3 },
  { grade: 'כיתה ז׳', color: '#b8322f', from: 2, risers: 3, treads: 0 },
];
/** The missing steps: when each slides in, and from which side */
const HELPERS = [
  { color: '#ffc21f', from: 2, treads: 2, at: 1.86, side: 1 },
  { color: '#ffc21f', from: 3, treads: 1, at: 2.04, side: -1 },
];
const SLIDE_S = 0.3;
const LABEL = { width: 2.5, height: 0.42, x: 0.75 };

scene.background = new THREE.Color('#e9dcc3');
scene.fog = new THREE.Fog('#efe4cf', 28, 70);
scene.environmentIntensity = 0.4;
lamp.color.set('#fff0d2');
lamp.intensity = 2.6;
fill.intensity = 0.5;

function buildCorridor() {
  const floor = canvasTexture(1024, 1024, (c, w, h) => {
    c.fillStyle = '#d9cdb8'; c.fillRect(0, 0, w, h);
    const random = seeded(4);
    for (let i = 0; i < 2200; i += 1) {
      c.fillStyle = random() > 0.5 ? '#c7b89e' : '#e9dfcd';
      c.globalAlpha = 0.45;
      c.fillRect(random() * w, random() * h, 2 + random() * 3, 2 + random() * 3);
    }
  });
  floor.wrapS = floor.wrapT = THREE.RepeatWrapping;
  floor.repeat.set(5, 5);
  add(new THREE.BoxGeometry(44, 0.4, 34), material('#ffffff', { map: floor, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.25 }), [0, FLOOR_Y - 0.2, 4]);
  add(new THREE.PlaneGeometry(50, 30), material('#ecdfc6', { roughness: 0.9 }), [0, 10, -6.4]).castShadow = false;
  // A row of school lockers
  const steel = material('#5f9fb8', { roughness: 0.42, metalness: 0.25, clearcoat: 0.3 });
  const dark = material('#3b6f84', { roughness: 0.6 });
  for (let i = -5; i <= 5; i += 1) {
    const x = i * 1.72;
    add(new RoundedBoxGeometry(1.64, 7.4, 1, 3, 0.05), steel, [x, FLOOR_Y + 3.75, -5.6]);
    for (let slot = 0; slot < 4; slot += 1) add(new THREE.BoxGeometry(0.8, 0.07, 0.04), dark, [x, FLOOR_Y + 6.6 - slot * 0.2, -5.08]);
    add(new RoundedBoxGeometry(0.12, 0.5, 0.12, 3, 0.04), material('#e6e2d8', { metalness: 0.7, roughness: 0.3 }), [x + 0.55, FLOOR_Y + 3.9, -5.04]);
  }
}

const label = (text, isBig) => canvasTexture(1250, isBig ? 700 : 210, (c, w, h) => {
  c.fillStyle = '#fff6e2'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl';
  c.font = `900 ${isBig ? 330 : 172}px "Rubik Variable"`;
  c.fillText(text, w / 2, h * 0.54);
});
const labelHeight = (book) => (book.risers > 1 ? 1.4 : LABEL.height);

/** A giant book lying flat, its spine to the camera and its paper seen from the sides */
function buildBook({ color, from, risers, treads, grade }) {
  const book = new THREE.Group();
  const height = risers * RISER;
  const front = WALL_Z + treads * TREAD;
  // The missing steps lie on the landing before the wall; the others go through to the back
  const depth = front - (grade ? BACK_Z : WALL_Z + 0.01);
  const cover = material(color, { roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4 });
  const BOARD = 0.07;
  for (const side of [-1, 1]) add(new RoundedBoxGeometry(WIDTH, BOARD, depth, 3, 0.03), cover, [0, side * (height / 2 - BOARD / 2), 0], book);
  add(new RoundedBoxGeometry(WIDTH, height, 0.14, 4, 0.06), cover, [0, 0, depth / 2 - 0.07], book);
  const paper = canvasTexture(256, 128, (c, w, h) => {
    c.fillStyle = '#f6eedb'; c.fillRect(0, 0, w, h);
    for (let y = 1; y < h; y += 3) { c.fillStyle = y % 2 ? '#dccdac' : '#ebe0c8'; c.fillRect(0, y, w, 1); }
  });
  add(new THREE.BoxGeometry(WIDTH - 0.1, height - 2 * BOARD, depth - 0.16), material('#ffffff', { map: paper, roughness: 0.9 }), [0, 0, -0.01], book);
  for (const x of [-0.93, 0.93]) add(new THREE.BoxGeometry(0.09, height * 0.95, 0.012), material('#f7ead0'), [x * (WIDTH / 2), 0, depth / 2 + 0.006], book);
  if (grade && !window.IS_FOR_FLOW) {
    const plane = add(new THREE.PlaneGeometry(LABEL.width, risers > 1 ? 1.4 : LABEL.height), material('#ffffff', { map: label(grade, risers > 1), transparent: true, roughness: 0.5 }), [LABEL.x, 0, depth / 2 + 0.01], book);
    plane.castShadow = false;
  }
  book.position.set(0, FLOOR_Y + from * RISER + height / 2, front - depth / 2);
  scene.add(book);
  return book;
}

function buildBag() {
  const bag = new THREE.Group();
  const cloth = material('#7a3fb0', { roughness: 0.75 });
  const pocketCloth = material('#8f55c6', { roughness: 0.75 });
  const trim = material('#3b2355', { roughness: 0.6 });
  const metal = material('#f2d27a', { metalness: 0.8, roughness: 0.3 });
  add(new RoundedBoxGeometry(0.92, 1.08, 0.5, 10, 0.2), cloth, [0, 0.56, 0], bag);
  add(new RoundedBoxGeometry(0.7, 0.44, 0.2, 8, 0.09), pocketCloth, [0, 0.33, 0.27], bag);
  add(new RoundedBoxGeometry(0.62, 0.035, 0.03, 3, 0.012), trim, [0, 0.47, 0.375], bag);
  add(new RoundedBoxGeometry(0.07, 0.13, 0.03, 3, 0.012), metal, [0.24, 0.41, 0.39], bag);
  const zip = add(new THREE.TorusGeometry(0.34, 0.018, 8, 40, Math.PI), trim, [0, 0.62, 0.245], bag);
  zip.scale.y = 0.95;
  add(new THREE.TorusGeometry(0.13, 0.035, 10, 30, Math.PI), trim, [0, 1.07, -0.05], bag);
  for (const side of [-1, 1]) {
    const strap = add(new THREE.TorusGeometry(0.34, 0.05, 10, 30, Math.PI), trim, [side * 0.3, 0.58, -0.22], bag);
    strap.rotation.set(0, Math.PI / 2, Math.PI / 2);
    strap.scale.x = 1.15;
    add(new RoundedBoxGeometry(0.12, 0.4, 0.3, 5, 0.05), pocketCloth, [side * 0.47, 0.32, 0], bag);
  }
  scene.add(bag);
  return bag;
}

const stair = (n) => FLOOR_Y + n * RISER;
const treadZ = (n) => WALL_Z + (n + 0.5) * TREAD;
const BAG_X = -1.12;
/** The bag's jumps: start, end, height over the higher end, and where it lands */
const JUMPS = [
  { at: 0.2, to: 0.54, high: 0.42, land: [BAG_X, stair(1), treadZ(3)] },
  { at: 0.6, to: 0.92, high: 0.42, land: [BAG_X, stair(2), treadZ(2)] },
  // Into the wall, and down again
  { at: 1.0, to: BUMP_AT, high: 0.12, land: [BAG_X, stair(2) + 0.72, WALL_Z + 0.48] },
  { at: BUMP_AT, to: 1.7, high: 0.06, land: [BAG_X, stair(2), treadZ(2)] },
  { at: 2.3, to: 2.54, high: 0.36, land: [BAG_X - 0.1, stair(3), treadZ(1)] },
  { at: 2.58, to: 2.8, high: 0.36, land: [BAG_X - 0.3, stair(4), treadZ(0)] },
  { at: 2.84, to: 3.1, high: 0.5, land: [-1.84, 0, -0.35] },
];
const BAG_START = [BAG_X, FLOOR_Y, treadZ(4) + 0.1];

function bagPose(t) {
  let [from, position] = [BAG_START, new THREE.Vector3(...BAG_START)];
  let [stretch, tilt] = [0, 0];
  JUMPS.forEach(({ at, to, high, land }, i) => {
    if (t < at) return;
    const k = clamp((t - at) / (to - at));
    position = new THREE.Vector3(...from).lerp(new THREE.Vector3(...land), k);
    const isFall = i === 3;
    // A parabola that passes `high` above the higher of its two ends; the fall from the wall speeds up
    const [y0, y1] = [from[1], land[1]];
    const top = Math.max(y0, y1) + high;
    const [up, down] = [Math.sqrt(top - y0), Math.sqrt(top - y1)];
    position.y = isFall ? y0 + (y1 - y0) * k * k : top - ((up + down) * k - up) ** 2;
    const after = t - to;
    stretch = after < 0 ? 0.1 * Math.sin(k * Math.PI) : -0.24 * Math.exp(-after * 11) * Math.cos(after * 24);
    if (i === 2 && after >= 0) stretch = 0;
    tilt = i === 3 ? 0.34 * Math.sin(k * Math.PI) + (after > 0 ? 0.12 * Math.exp(-after * 5) * Math.sin(after * 20) : 0) : -0.14 * Math.sin(k * Math.PI);
    from = land;
  });
  const crash = t > BUMP_AT ? Math.exp(-(t - BUMP_AT) * 16) : 0;
  return { position, stretch, tilt, crash };
}

async function start() {
  await document.fonts.load('900 190px "Rubik Variable"', BOOKS.map((book) => book.grade).join(''));
  buildCorridor();
  const { glass } = buildPhone(window.IS_FOR_FLOW ? blankScreen() : await appScreen());
  const books = BOOKS.map((book) => ({ ...book, group: buildBook(book) }));
  const helpers = HELPERS.map((book) => ({ ...book, group: buildBook({ ...book, risers: 1 }) }));
  const bag = buildBag();

  function poseWorld(t) {
    const { position, stretch, tilt, crash } = bagPose(t);
    bag.position.copy(position);
    bag.scale.set(1 - stretch * 0.5, 1 + stretch, (1 - stretch * 0.5) * (1 - 0.3 * crash)).multiplyScalar(1.3);
    bag.rotation.set(tilt, 0.16, 0);
    for (const { group, at, side } of helpers) {
      const k = clamp((t - at) / SLIDE_S);
      const after = t - at - SLIDE_S;
      group.visible = k > 0;
      group.position.x = side * 7.5 * (1 - k) ** 1.7 - (after > 0 ? side * 0.07 * Math.exp(-after * 14) * Math.sin(after * 32) : 0);
    }
    const wake = smooth(clamp((t - WAKE_AT) / 0.26));
    glass.color.setScalar(window.IS_FOR_FLOW ? 0.003 + 0.997 * wake : wake);
    screenGlow.intensity = 7 * wake * (1 - clamp((t - DURATION + 0.5) / 0.4));
  }

  film({
    duration: DURATION, poseWorld, push: PUSH,
    start: { position: new THREE.Vector3(5.6, 6.4, 23.6), target: new THREE.Vector3(0, 1.55, 0) },
    drift: { position: new THREE.Vector3(3.6, 5.8, 22.6), target: new THREE.Vector3(0, 1.5, 0) },
    // Each spine's writing, clockwise from its top left, grade 5 first
    quadsAt: () => books.map((book) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => new THREE.Vector3(
      LABEL.x + (x * LABEL.width) / 2, stair(book.from) + (book.risers * RISER) / 2 + (y * labelHeight(book)) / 2, WALL_Z + book.treads * TREAD + 0.01))),
  });
  return { duration: DURATION, bump: BUMP_AT, hops: JUMPS.map((jump) => jump.to), slides: HELPERS.map((helper) => helper.at + SLIDE_S), wake: WAKE_AT };
}
/** The grades, to be laid on Flow's take */
window.labels = () => BOOKS.map((book) => label(book.grade, book.risers > 1).image.toDataURL('image/png'));
window.ready = start();
