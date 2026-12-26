/**
 * The 3D opening of V3: a sunny kitchen. Seven boxes stand before the phone, one for each day, א׳ to ש׳ from the
 * right, like the week in the app's report; five hop and turn orange with a tick (Tuesday and Saturday stay plain).
 * Their light flies into the phone, which wakes, and the camera moves in to it. For Flow the boxes are blank (it
 * garbles Hebrew): the letters are laid on its take, at the places in info.json `quads`.
 * Rejected before: candles (looked like a Hanukkah menorah) and flower pots (nobody would read them as days).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SCREEN, add, appScreen, blankScreen, buildPhone, canvasTexture, clamp, fill, film, lamp, material, scene, screenGlow, seeded, smooth } from './kit.js';

// Times follow the narration (voice/vo/v3-full-1.mp3): the question until 1.15, a pause the owner asked for, the answer from 1.75 to 3.3
const DURATION = 3.7;
const DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const PRACTISED = [0, 1, 3, 4, 5];
const FIRST_AT = 0.2;
const EVERY_S = 0.22;
const HOP_S = 0.34;
const FLY_AT = 1.68;
const FLY_EVERY_S = 0.07;
const FLY_S = 0.62;
const WAKE_AT = 2.14;
const PUSH = [2.25, 3.52];
/** The counter lies this much under the phone, which stands on a wooden riser: the boxes before it never cover its screen */
const COUNTER_Y = -0.68;
const BOX = { width: 0.7, height: 0.86, depth: 0.42, step: 0.775, z: 0.95 };
const PLAIN = new THREE.Color('#f3e4cb');
const ORANGE = new THREE.Color('#ff7f1f');

scene.background = new THREE.Color('#b7c9ba');
scene.fog = new THREE.Fog('#c9d6c4', 24, 60);
scene.environmentIntensity = 0.34;
lamp.color.set('#ffedcb');
lamp.intensity = 2.5;
fill.intensity = 0.4;

function buildKitchen() {
  const stone = canvasTexture(1024, 1024, (c, w, h) => {
    c.fillStyle = '#efe9e0'; c.fillRect(0, 0, w, h);
    const random = seeded(9);
    for (let i = 0; i < 2600; i += 1) {
      c.fillStyle = ['#cfc3b2', '#d9b89a', '#b9b2a6', '#fbf7f0'][Math.floor(random() * 4)];
      c.globalAlpha = 0.5;
      c.beginPath(); c.ellipse(random() * w, random() * h, 1 + random() * 4, 1 + random() * 3, random() * 3, 0, 7); c.fill();
    }
  });
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  stone.repeat.set(5, 4);
  add(new RoundedBoxGeometry(26, 0.6, 22, 4, 0.12), material('#ffffff', { map: stone, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.45 }), [0, COUNTER_Y - 0.3, 6]);
  add(new RoundedBoxGeometry(2.9, -COUNTER_Y, 1.35, 4, 0.07), material('#a8703f', { roughness: 0.55, clearcoat: 0.2 }), [0, COUNTER_Y / 2, SCREEN.z - 0.05]);
  const tiles = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#b3c6b7'; c.fillRect(0, 0, 512, 512);
    const random = seeded(3);
    for (let row = 0; row < 4; row += 1) for (let col = -1; col < 2; col += 1) {
      c.fillStyle = `hsl(${148 + random() * 10}, ${17 + random() * 6}%, ${57 + random() * 5}%)`;
      c.beginPath(); c.roundRect(col * 256 + (row % 2) * 128 + 4, row * 128 + 4, 248, 120, 8); c.fill();
    }
  });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  tiles.repeat.set(9, 6);
  const wall = add(new THREE.PlaneGeometry(36, 24), material('#ffffff', { map: tiles, roughness: 0.35, clearcoat: 0.3 }), [0, 11.4, -4]);
  wall.castShadow = false;
}

function buildMug() {
  const mug = new THREE.Group();
  const glaze = material('#f4efe6', { roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
  const profile = [[0, 0], [0.42, 0], [0.48, 0.06], [0.5, 0.95], [0.47, 0.98], [0.44, 0.94], [0.42, 0.1]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(profile, 64), glaze, [0, 0, 0], mug);
  const handle = add(new THREE.TorusGeometry(0.27, 0.07, 16, 40, Math.PI * 1.1), glaze, [0.47, 0.5, 0], mug);
  handle.rotation.z = -Math.PI * 0.55;
  const coffee = add(new THREE.CircleGeometry(0.44, 48), material('#4a2a18', { roughness: 0.12, clearcoat: 1 }), [0, 0.82, 0], mug);
  coffee.rotation.x = -Math.PI / 2;
  mug.position.set(2.25, COUNTER_Y, -0.75);
  mug.scale.setScalar(1.15);
  mug.rotation.y = -0.5;
  scene.add(mug);
}

/** A chopping board leaning on the wall, out of focus behind the phone */
function buildBoard() {
  const board = add(new RoundedBoxGeometry(2.1, 3.3, 0.16, 4, 0.08), material('#b9804c', { roughness: 0.6 }), [2.7, 0.95, -3.4]);
  board.rotation.set(-0.16, -0.06, 0.03);
}

const LABEL = { width: 0.6, height: 0.74 };
/** What stands on a box: the day alone, or the day with a tick */
const label = (day, color, hasTick) => canvasTexture(300, 370, (c) => {
  c.fillStyle = c.strokeStyle = color;
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.direction = 'rtl';
  c.font = '900 190px "Rubik Variable"';
  c.fillText(day, 150, hasTick ? 178 : 246);
  if (!hasTick) return;
  c.lineWidth = 34; c.lineCap = c.lineJoin = 'round';
  c.beginPath(); c.moveTo(88, 282); c.lineTo(134, 326); c.lineTo(216, 238); c.stroke();
});

function buildBox(day) {
  const group = new THREE.Group();
  const paint = material(PLAIN, { roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  add(new RoundedBoxGeometry(BOX.width, BOX.height, BOX.depth, 6, 0.06), paint, [0, BOX.height / 2, 0], group);
  const labels = window.IS_FOR_FLOW ? [] : [label(DAYS[day], '#4a3020', false), label(DAYS[day], '#ffffff', true)].map((map) => {
    const plane = add(new THREE.PlaneGeometry(LABEL.width, LABEL.height), material('#ffffff', { map, transparent: true, roughness: 0.5 }), [0, BOX.height / 2, BOX.depth / 2 + 0.004], group);
    plane.castShadow = false;
    return plane;
  });
  group.position.set((3 - day) * BOX.step, COUNTER_Y, BOX.z);
  scene.add(group);
  return { group, paint, labels };
}

/** A ribbon of light from a box to the phone */
const TAIL = 24;
function buildRibbon() {
  const ball = new THREE.SphereGeometry(1, 14, 10);
  return Array.from({ length: TAIL }, (_, i) => {
    const k = 1 - i / TAIL;
    const mesh = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.7, 0.4).multiplyScalar(0.3 + 0.7 * k), fog: false, transparent: true, opacity: k ** 1.3 }));
    scene.add(mesh);
    return { mesh, size: 0.1 * k ** 0.8 };
  });
}

async function start() {
  await document.fonts.load('900 190px "Rubik Variable"', DAYS.join(''));
  buildKitchen();
  buildMug();
  buildBoard();
  const { glass } = buildPhone(window.IS_FOR_FLOW ? blankScreen() : await appScreen());
  const boxes = DAYS.map((_, day) => buildBox(day));
  const ribbons = PRACTISED.map((day, order) => ({ day, order, tail: buildRibbon() }));
  const goal = new THREE.Vector3(0, SCREEN.y, SCREEN.z + 0.05);

  const doneAt = (day, t) => (PRACTISED.includes(day) ? clamp((t - FIRST_AT - PRACTISED.indexOf(day) * EVERY_S) / HOP_S) : 0);
  const hopAt = (day, t) => Math.sin(doneAt(day, t) * Math.PI) * 0.2;

  function ribbonAt({ day, order }, t) {
    const k = clamp((t - FLY_AT - order * FLY_EVERY_S) / FLY_S);
    const from = boxes[day].group.position;
    const p = new THREE.Vector3(from.x, COUNTER_Y + BOX.height, from.z).lerp(goal, k * k * (2.2 - 1.2 * k));
    p.x += Math.sin(k * Math.PI) * Math.sign(from.x || 1) * 0.6 + Math.sin(k * Math.PI * 2 + order) * 0.22;
    p.y += Math.sin(k * Math.PI) * 1.1;
    p.z += Math.sin(k * Math.PI) * 0.75;
    return { p, k };
  }

  function poseWorld(t) {
    boxes.forEach(({ group, paint, labels }, day) => {
      const k = doneAt(day, t);
      const lit = smooth(clamp(k * 2));
      const squash = Math.sin(k * Math.PI * 2) * 0.06 * (1 - k);
      group.position.y = COUNTER_Y + hopAt(day, t);
      group.scale.set(1 - squash, 1 + squash, 1 - squash);
      paint.color.copy(PLAIN).lerp(ORANGE, lit);
      paint.emissive.set('#ff6a00');
      paint.emissiveIntensity = lit * (0.14 + 0.5 * Math.exp(-Math.max(0, k - 0.3) * 4) * (1 - k));
      labels.forEach((plane, i) => { plane.material.opacity = i ? lit : 1 - lit; });
    });
    for (const ribbon of ribbons) {
      ribbon.tail.forEach(({ mesh, size }, i) => {
        const { p, k } = ribbonAt(ribbon, t - i * 0.011);
        mesh.visible = k > 0 && k < 1;
        mesh.position.copy(p);
        mesh.scale.setScalar(size * (1 - 0.35 * k));
      });
    }
    const wake = smooth(clamp((t - WAKE_AT) / 0.3));
    glass.color.setScalar(window.IS_FOR_FLOW ? 0.003 + 0.997 * wake : wake);
    screenGlow.intensity = 7 * wake * (1 - clamp((t - DURATION + 0.5) / 0.4));
  }

  film({
    duration: DURATION, poseWorld, push: PUSH,
    start: { position: new THREE.Vector3(-1.5, 5.1, 21.6), target: new THREE.Vector3(0, 2.1, -0.6) },
    drift: { position: new THREE.Vector3(-0.5, 4.7, 20.4), target: new THREE.Vector3(0, 2.05, -0.6) },
    // Each box's label, clockwise from its top left
    quadsAt: (t) => boxes.map(({ group }, day) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => new THREE.Vector3(
      group.position.x + (x * LABEL.width) / 2, COUNTER_Y + hopAt(day, t) + BOX.height / 2 + (y * LABEL.height) / 2, BOX.z + BOX.depth / 2))),
  });
  return { duration: DURATION, impacts: PRACTISED.map((_, order) => FIRST_AT + order * EVERY_S), hopSeconds: HOP_S, practised: PRACTISED };
}
/** The boxes' letters, to be laid on Flow's take: plain, then with a tick, for each day */
window.labels = () => DAYS.flatMap((day) => [label(day, '#4a3020', false), label(day, '#ffffff', true)].map((map) => map.image.toDataURL('image/png')));
window.ready = start();
