/**
 * The 3D opening of V8: a phone lies on a child's rug. Diamonds rain on it and sink into its screen, which lights up;
 * a small furnished room unfolds out of it like a pop-up book, then shrinks back into the screen as the camera comes
 * down over it. The kit's phone stands upright, so here everything else is turned: the ground is the plane behind the
 * phone, and "up" is +z. The room itself is built the usual way (y up) in a group that is turned with it.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SCREEN, add, appScreen, blankScreen, buildPhone, canvasTexture, clamp, ease, fill, film, lamp, material, scene, screenGlow, seeded, smooth } from './kit.js';

/** The camera rests on the phone for the last 0.6 s: Flow runs late */
const DURATION = 4.8;
const WAKE_AT = 0.62;
const OPEN_AT = 1.2;
const CLOSE = [3.08, 3.56];
const PUSH = [3.12, 4.2];
const GROUND_Z = SCREEN.z - 0.2;
const CENTER_Y = SCREEN.y;
const FLOOR = { width: 4, depth: 3.3 };
const WALL_H = 2.7;

scene.background = new THREE.Color('#f1e2cc');
scene.fog = new THREE.Fog('#f1e2cc', 34, 80);
scene.environmentIntensity = 0.42;
lamp.intensity = 2.15;
lamp.color.set('#fff0d8');
fill.position.set(6, -5, 6);
fill.intensity = 0.55;

function buildGround() {
  const boards = canvasTexture(1024, 1024, (c, w, h) => {
    const random = seeded(9);
    for (let x = 0; x < 8; x += 1) {
      c.fillStyle = ['#c98f55', '#c0854c', '#d19a62', '#bb7f47'][Math.floor(random() * 4)];
      c.fillRect((x * w) / 8, 0, w / 8 - 3, h);
      c.strokeStyle = 'rgba(90,50,20,.16)';
      for (let i = 0; i < 9; i += 1) { const gx = (x * w) / 8 + random() * 120; c.beginPath(); c.moveTo(gx, 0); c.bezierCurveTo(gx + 14, h / 3, gx - 14, (h * 2) / 3, gx, h); c.stroke(); }
    }
  });
  boards.wrapS = boards.wrapT = THREE.RepeatWrapping;
  boards.repeat.set(4, 4);
  add(new THREE.PlaneGeometry(60, 60), material('#ffffff', { map: boards, roughness: 0.5, clearcoat: 0.25 }), [0, 6, GROUND_Z - 0.1]);
  const rug = add(new THREE.CylinderGeometry(4.3, 4.3, 0.1, 96), material('#8fc7b5', { roughness: 1 }), [0, CENTER_Y, GROUND_Z - 0.05]);
  rug.rotation.x = Math.PI / 2;
  const edge = add(new THREE.TorusGeometry(4.25, 0.09, 12, 120), material('#fff4e2', { roughness: 1 }), [0, CENTER_Y, GROUND_Z]);
  edge.scale.z = 0.6;
  // Far behind, out of focus: the wall of the child's real room, its skirting and a low toy shelf
  const wall = add(new THREE.PlaneGeometry(60, 24), material('#f3ddc4', { roughness: 1 }), [0, 17, 10]);
  wall.rotation.x = Math.PI / 2;
  wall.castShadow = false;
  add(new THREE.BoxGeometry(60, 0.2, 0.9), material('#fffaf0'), [0, 16.9, GROUND_Z + 0.4]);
  const colours = ['#f28b82', '#7fb7e8', '#ffd166', '#9ad19b', '#c39be0'];
  for (let i = 0; i < 9; i += 1) add(new RoundedBoxGeometry(1.1, 1, 1.5 + (i % 3) * 0.4, 4, 0.1), material(colours[i % 5]), [-7 + i * 1.75, 15.4, GROUND_Z + 0.8]);
}

/** A cut diamond, its point down */
function buildDiamond() {
  const gem = new THREE.Group();
  const glassy = material('#58c4ff', { roughness: 0.06, metalness: 0.15, clearcoat: 1, flatShading: true, emissive: '#1b7fd6', emissiveIntensity: 0.35 });
  add(new THREE.CylinderGeometry(0.3, 0.5, 0.2, 8), glassy, [0, 0.1, 0], gem);
  const point = add(new THREE.ConeGeometry(0.5, 0.58, 8), glassy, [0, -0.29, 0], gem);
  point.rotation.x = Math.PI;
  scene.add(gem);
  return gem;
}
/** Where on the screen each lands (from its middle), and when */
const DIAMONDS = [
  { x: 0.1, y: 0.4, at: 0.3 }, { x: -0.45, y: -0.7, at: 0.42 }, { x: 0.5, y: -0.25, at: 0.53 }, { x: -0.35, y: 1.2, at: 0.63 },
  { x: 0.35, y: -1.3, at: 0.72 }, { x: -0.1, y: 0, at: 0.81 }, { x: 0.45, y: 1.1, at: 0.89 }, { x: -0.5, y: 0.5, at: 0.97 },
  { x: 0.2, y: -0.8, at: 1.05 }, { x: 0, y: 0.8, at: 1.13 },
];
const FALL_S = 0.62;

const cloth = (color) => material(color, { roughness: 0.85 });
const wood = (color) => material(color, { roughness: 0.5, clearcoat: 0.3 });
const box = (size, mat, position, parent, radius = 0.05) => add(new RoundedBoxGeometry(...size, 4, Math.min(radius, ...size.map((s) => s / 2.1))), mat, position, parent);

/** Every piece of furniture stands on the floor at its own middle, so it can grow out of it */
const FURNITURE = [
  { at: [-0.25, -0.95], build(g) { // bed
    box([2.1, 0.34, 1.15], wood('#b277b8'), [0, 0.3, 0], g);
    box([2, 0.24, 1.05], cloth('#fff2df'), [0, 0.55, 0], g, 0.1);
    box([1.35, 0.12, 1.12], cloth('#f7c4b4'), [0.32, 0.66, 0], g, 0.06);
    box([0.42, 0.2, 0.75], cloth('#fffaf2'), [-0.72, 0.75, 0], g, 0.1);
    box([0.14, 1.15, 1.2], wood('#ef8fa9'), [-1.05, 0.58, 0], g, 0.07);
    box([0.12, 0.6, 1.2], wood('#ef8fa9'), [1.05, 0.32, 0], g, 0.06);
  } },
  { at: [-1.6, 0.62], build(g) { // wardrobe
    box([0.66, 1.85, 1.25], wood('#fbe9cf'), [0, 0.93, 0], g, 0.04);
    box([0.76, 0.12, 1.36], wood('#ef8fa9'), [0, 1.9, 0], g, 0.04);
    for (const z of [-0.31, 0.31]) { box([0.03, 1.5, 0.52], wood('#fff5e4'), [0.34, 0.95, z], g, 0.01); add(new THREE.SphereGeometry(0.045, 16, 12), material('#ef6f92'), [0.38, 0.95, z * 0.25], g); }
  } },
  { at: [1.45, -1.1], build(g) { // desk and lamp
    box([0.95, 0.1, 0.85], wood('#f2a765'), [0, 0.82, 0], g, 0.03);
    for (const x of [-0.4, 0.4]) for (const z of [-0.34, 0.34]) box([0.09, 0.8, 0.09], wood('#a37bc4'), [x, 0.4, z], g, 0.02);
    add(new THREE.SphereGeometry(0.11, 20, 16), material('#ef7d74'), [-0.18, 0.96, -0.1], g);
    add(new THREE.CylinderGeometry(0.12, 0.2, 0.26, 24), material('#fff3cf', { emissive: '#ffd27a', emissiveIntensity: 0.9 }), [-0.18, 1.22, -0.1], g);
    add(new THREE.SphereGeometry(0.17, 24, 18), material('#5fa8dc'), [0.22, 1.08, 0.05], g);
  } },
  { at: [1.05, 0.72], turn: -0.5, build(g) { // sofa
    box([1.25, 0.32, 0.62], cloth('#ef8f8f'), [0, 0.26, 0], g, 0.1);
    box([1.25, 0.62, 0.2], cloth('#ef8f8f'), [0, 0.5, -0.26], g, 0.09);
    for (const x of [-0.58, 0.58]) box([0.2, 0.46, 0.66], cloth('#e47c80'), [x, 0.33, 0], g, 0.09);
    for (const x of [-0.24, 0.24]) box([0.46, 0.16, 0.5], cloth('#fff0d6'), [x, 0.46, 0.04], g, 0.07);
  } },
  { at: [-0.35, 0.75], build(g) { // teddy bear on the rug
    const fur = cloth('#c98652');
    const pale = cloth('#efc79a');
    const ball = (r, p, m = fur) => add(new THREE.SphereGeometry(r, 24, 18), m, p, g);
    ball(0.25, [0, 0.26, 0]); ball(0.2, [0, 0.62, 0.02]); ball(0.075, [-0.15, 0.78, 0]); ball(0.075, [0.15, 0.78, 0]);
    ball(0.09, [0, 0.57, 0.17], pale); ball(0.1, [-0.17, 0.1, 0.22]); ball(0.1, [0.17, 0.1, 0.22]); ball(0.085, [-0.27, 0.34, 0.08]); ball(0.085, [0.27, 0.34, 0.08]);
    ball(0.03, [0, 0.6, 0.255], material('#4a2c1a'));
    for (const x of [-0.075, 0.075]) ball(0.026, [x, 0.68, 0.195], material('#2a1a12'));
  } },
  { at: [0.28, 1.2], build(g) { add(new THREE.SphereGeometry(0.17, 28, 20), material('#ffcf3f', { clearcoat: 0.6 }), [0, 0.17, 0], g); } },
];

function buildRoom() {
  const room = new THREE.Group();
  // y up in the room is z up here; its front looks to the camera
  room.rotation.x = Math.PI / 2;
  room.position.set(0, CENTER_Y, SCREEN.z + 0.02);
  scene.add(room);
  const planks = canvasTexture(512, 512, (c, w, h) => { for (let i = 0; i < 8; i += 1) { c.fillStyle = i % 2 ? '#e8ae6b' : '#dfa05b'; c.fillRect((i * w) / 8, 0, w / 8 - 2, h); } });
  const stripes = canvasTexture(1024, 256, (c, w, h) => { for (let i = 0; i < 16; i += 1) { c.fillStyle = i % 2 ? '#fbd9cf' : '#f0a7b1'; c.fillRect((i * w) / 16, 0, w / 16 + 1, h); } });
  const floor = box([FLOOR.width, 0.1, FLOOR.depth], material('#ffffff', { map: planks, roughness: 0.5 }), [0, 0.05, 0], room, 0.03);
  const paper = material('#ffffff', { map: stripes, roughness: 0.8 });
  const trim = material('#fffaf0');

  // Each wall hangs on its lower edge
  const back = new THREE.Group();
  back.position.set(0, 0.1, -FLOOR.depth / 2 + 0.05);
  box([FLOOR.width, WALL_H, 0.1], paper, [0, WALL_H / 2, 0], back, 0.02);
  box([FLOOR.width, 0.1, 0.16], trim, [0, WALL_H, 0], back, 0.03);
  const sky = canvasTexture(256, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#7cc3f5'); g.addColorStop(1, '#e4f5ff'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (const [x, y, r] of [[70, 90, 26], [100, 80, 34], [135, 92, 26], [180, 160, 22], [205, 155, 28]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } });
  box([1.2, 1.2, 0.06], trim, [-0.35, 1.72, 0.06], back, 0.02);
  add(new THREE.PlaneGeometry(1.02, 1.02), material('#ffffff', { map: sky, emissive: '#ffffff', emissiveMap: sky, emissiveIntensity: 0.35 }), [-0.35, 1.72, 0.1], back);
  box([0.06, 1.02, 0.05], trim, [-0.35, 1.72, 0.11], back, 0.01);
  box([1.02, 0.06, 0.05], trim, [-0.35, 1.72, 0.11], back, 0.01);
  for (const x of [-0.98, 0.28]) box([0.26, 1.45, 0.12], cloth('#fff0dc'), [x, 1.68, 0.12], back, 0.06);
  box([1, 0.07, 0.34], trim, [1.3, 1.75, 0.2], back, 0.02);
  // On the shelf: a trophy and books
  add(new THREE.CylinderGeometry(0.13, 0.06, 0.2, 20), material('#ffc93d', { metalness: 0.7, roughness: 0.25 }), [1.05, 1.98, 0.2], back);
  add(new THREE.CylinderGeometry(0.09, 0.1, 0.07, 20), material('#ffc93d', { metalness: 0.7, roughness: 0.25 }), [1.05, 1.82, 0.2], back);
  [['#ee7d74', 0.32], ['#7fb7e8', 0.4], ['#9b7ac9', 0.35]].forEach(([color, h], i) => box([0.09, h, 0.22], cloth(color), [1.4 + i * 0.11, 1.79 + h / 2, 0.2], back, 0.02));
  const side = new THREE.Group();
  side.position.set(-FLOOR.width / 2 + 0.05, 0.1, 0);
  box([0.1, WALL_H, FLOOR.depth], paper, [0, WALL_H / 2, 0], side, 0.02);
  box([0.16, 0.1, FLOOR.depth], trim, [0, WALL_H, 0], side, 0.03);
  const clock = add(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 32), material('#ef8fa9'), [0.08, 2.2, -0.75], side);
  clock.rotation.z = Math.PI / 2;
  const face = add(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 32), trim, [0.085, 2.2, -0.75], side);
  face.rotation.z = Math.PI / 2;
  room.add(back, side);
  const pieces = FURNITURE.map(({ at: [x, z], turn = 0, build }) => {
    const group = new THREE.Group();
    group.position.set(x, 0.1, z);
    group.rotation.y = turn;
    build(group);
    room.add(group);
    return group;
  });
  return { room, floor, back, side, pieces };
}

/** Out with a small bounce over the end */
const spring = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.exp(-6 * k) * Math.cos(k * 9) * (1 - k));

async function start() {
  buildGround();
  const { phone, glass } = buildPhone(window.IS_FOR_FLOW ? blankScreen() : await appScreen());
  // Its stand: this phone lies flat
  phone.children[phone.children.length - 1].visible = false;
  const gems = DIAMONDS.map((spec, i) => ({ ...spec, gem: buildDiamond(), spin: 2 + (i % 3) }));
  const { room, floor, back, side, pieces } = buildRoom();

  function poseWorld(t) {
    for (const { gem, x, y, at, spin } of gems) {
      const k = (t - at + FALL_S) / FALL_S;
      // Through the glass: it goes into the phone, it doesn't lie on it
      const sunk = clamp((t - at) / 0.09);
      gem.visible = k > 0 && sunk < 1;
      gem.position.set(x, SCREEN.y + y, SCREEN.z + 0.45 + 8.5 * (1 - clamp(k) ** 2) - 0.5 * sunk);
      gem.rotation.set(Math.PI / 2, (t - at) * spin * 2, 0);
      gem.scale.setScalar(0.92 * (1 - sunk * 0.9));
    }
    const closing = ease(clamp((t - CLOSE[0]) / (CLOSE[1] - CLOSE[0])));
    const open = (from, length) => spring(clamp((t - OPEN_AT - from) / length));
    room.visible = t > OPEN_AT && closing < 0.97;
    // It comes out of the screen as wide as the screen, and goes back the same way
    const wide = (0.42 + 0.58 * open(0, 0.3)) * (1 - closing);
    room.scale.set(wide, Math.max(0.001, 1 - closing), wide);
    floor.scale.set(1, 1, Math.max(0.05, open(0, 0.25)));
    back.rotation.x = (Math.PI / 2) * (1 - open(0.12, 0.45));
    side.rotation.z = (-Math.PI / 2) * (1 - open(0.24, 0.45));
    pieces.forEach((piece, i) => piece.scale.setScalar(Math.max(0.001, open(0.5 + i * 0.09, 0.4))));
    const wake = smooth(clamp((t - WAKE_AT + 0.26) / 0.3));
    const flash = gems.reduce((sum, { at }) => sum + (t > at ? Math.exp(-(t - at) * 12) : 0), 0);
    glass.color.setScalar(window.IS_FOR_FLOW ? 0.003 + 0.997 * wake : wake);
    screenGlow.intensity = (5 * wake + 6 * Math.min(1.5, flash)) * (1 - clamp((t - DURATION + 0.7) / 0.4));
  }

  film({
    duration: DURATION, poseWorld, push: PUSH, up: new THREE.Vector3(0, 0, 1),
    start: { position: new THREE.Vector3(6.4, -11.4, 11.6), target: new THREE.Vector3(0, CENTER_Y + 0.3, 1.1) },
    drift: { position: new THREE.Vector3(4.6, -11.6, 10.4), target: new THREE.Vector3(0, CENTER_Y + 0.3, 1) },
  });
  return { duration: DURATION, lands: DIAMONDS.map(({ at }) => at), open: OPEN_AT, close: CLOSE };
}
window.ready = start();
