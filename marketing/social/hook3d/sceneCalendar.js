/**
 * The 3D opening of V5: a big wall calendar, one day ringed in red ("מבחן"). Green tick magnets snap onto the days
 * before it, one after another, then the red ring flips over and is green. The phone on the desk below wakes up and
 * the camera goes to it. The month is December 2026, as in the app screens: Sunday on the right, exam on Thursday 31,
 * study days 25 and 27-30. For Flow the days are blank (it garbles writing): the print is laid on its take.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SCREEN, add, appScreen, blankScreen, buildPhone, canvasTexture, clamp, ease, fill, film, lamp, material, scene, screenGlow, seeded, smooth } from './kit.js';

const DURATION = 4.8;
const WALL_Z = -1.9;
const CELL = { width: 0.92, height: 0.8 };
const SHEET = { width: 7 * CELL.width, height: 5 * CELL.height, bottom: 5.05 };
const PAPER_Z = WALL_Z + 0.13;
const FIRST_DAY_COLUMN = 2;
const EXAM_DAY = 31;
const STUDY_DAYS = [25, 27, 28, 29, 30];
const TICK_AT = [0.95, 1.2, 1.45, 1.7, 1.95];
const FLIP = [2.3, 2.75];
const WAKE_AT = 2.75;
const PUSH = [3.05, 4.15];

scene.background = new THREE.Color('#4f93a3');
scene.fog = new THREE.Fog('#4f93a3', 30, 70);
lamp.intensity = 2.5;
lamp.color.set('#fff0d6');
Object.assign(lamp.shadow.camera, { left: -9, right: 9, top: 12, bottom: -7 });
fill.intensity = 0.6;

/** Middle of a day's square; Sunday is the rightmost column */
function dayPlace(day) {
  const index = day - 1 + FIRST_DAY_COLUMN;
  const column = index % 7;
  const row = Math.floor(index / 7);
  return { x: SHEET.width / 2 - (column + 0.5) * CELL.width, y: SHEET.bottom + SHEET.height - (row + 0.5) * CELL.height };
}

/** The days' numbers and the word "מבחן", transparent: also saved to be laid on Flow's take */
function drawPrint(c, w, h) {
  const size = w / 7;
  const tall = h / 5;
  c.textAlign = 'right';
  for (let day = 1; day <= EXAM_DAY; day += 1) {
    const { x, y } = dayPlace(day);
    const px = ((x + SHEET.width / 2) / SHEET.width) * w;
    const py = ((SHEET.bottom + SHEET.height - y) / SHEET.height) * h;
    c.fillStyle = '#4a5568';
    c.font = `600 ${tall * 0.25}px Rubik, sans-serif`;
    if (day !== EXAM_DAY) {
      c.fillText(String(day), px + size * 0.42, py - tall * 0.2);
      continue;
    }
    // Both fit inside the ring
    c.textAlign = 'center';
    c.fillText(String(day), px, py - tall * 0.1);
    c.direction = 'rtl';
    c.fillStyle = '#1f2937';
    c.font = `800 ${tall * 0.41}px Rubik, sans-serif`;
    c.fillText('מבחן', px, py + tall * 0.25);
  }
}

function buildCalendar() {
  const calendar = new THREE.Group();
  scene.add(calendar);
  const middle = SHEET.bottom + SHEET.height / 2;
  const HEAD = 0.62;
  add(new RoundedBoxGeometry(SHEET.width + 0.36, SHEET.height + HEAD + 0.3, 0.1, 4, 0.05), material('#fffdf8', { roughness: 0.7 }), [0, middle + HEAD / 2, WALL_Z + 0.06], calendar);
  add(new RoundedBoxGeometry(SHEET.width + 0.36, HEAD, 0.12, 4, 0.05), material('#f28c38', { roughness: 0.6 }), [0, SHEET.bottom + SHEET.height + HEAD / 2 + 0.17, WALL_Z + 0.08], calendar);
  for (let i = 0; i < 15; i += 1) {
    const ring = add(new THREE.TorusGeometry(0.1, 0.022, 10, 24), material('#c8ccd2', { metalness: 0.9, roughness: 0.25 }), [-3.08 + i * 0.44, SHEET.bottom + SHEET.height + HEAD + 0.17, WALL_Z + 0.12], calendar);
    ring.rotation.y = Math.PI / 2;
  }
  const grid = canvasTexture(1792, 1114, (c, w, h) => {
    c.fillStyle = '#fffdf8';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#b9c4cf';
    c.lineWidth = 6;
    for (let i = 0; i <= 7; i += 1) { c.beginPath(); c.moveTo((i * w) / 7, 0); c.lineTo((i * w) / 7, h); c.stroke(); }
    for (let i = 0; i <= 5; i += 1) { c.beginPath(); c.moveTo(0, (i * h) / 5); c.lineTo(w, (i * h) / 5); c.stroke(); }
    if (!window.IS_FOR_FLOW) drawPrint(c, w, h);
  });
  const sheet = add(new THREE.PlaneGeometry(SHEET.width, SHEET.height), material('#ffffff', { map: grid, roughness: 0.75 }), [0, middle, PAPER_Z - 0.015], calendar);
  sheet.castShadow = false;
}

function buildDesk() {
  const wall = add(new THREE.PlaneGeometry(60, 40), material('#4f93a3', { roughness: 1 }), [0, 14, WALL_Z]);
  wall.castShadow = false;
  const grain = canvasTexture(1024, 512, (c, w, h) => {
    const random = seeded(4);
    c.fillStyle = '#c98e58';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(95,55,25,.16)';
    c.lineWidth = 2;
    for (let i = 0; i < 60; i += 1) { const y = random() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w / 3, y + random() * 16 - 8, (w * 2) / 3, y + random() * 16 - 8, w, y); c.stroke(); }
  });
  add(new THREE.BoxGeometry(40, 0.4, 14), material('#ffffff', { map: grain, roughness: 0.45, clearcoat: 0.3 }), [0, -0.22, 5]);
  // Beside the phone: exercise books and a cup of pencils
  [['#e2574c', 0], ['#3f7fc1', 0.24], ['#f2b83b', 0.48]].forEach(([color, y], i) => {
    const book = add(new RoundedBoxGeometry(1.7, 0.22, 1.15, 4, 0.04), material(color, { roughness: 0.6 }), [-2.5, y + 0.1, -0.85]);
    book.rotation.y = 0.12 - i * 0.14;
  });
  const cup = add(new THREE.CylinderGeometry(0.42, 0.36, 1, 40, 1, false), material('#fff3df', { roughness: 0.35, clearcoat: 0.6 }), [2.35, 0.5, -0.9]);
  cup.castShadow = true;
  [['#f2b83b', -0.16, 0.12], ['#e2574c', 0.05, -0.04], ['#3f9b6c', 0.2, -0.16]].forEach(([color, x, lean]) => {
    const pencil = add(new THREE.CylinderGeometry(0.065, 0.065, 1.5, 6), material(color, { flatShading: true }), [2.35 + x, 1.25, -0.9 + x * 0.4]);
    pencil.rotation.z = lean;
    const tip = add(new THREE.ConeGeometry(0.065, 0.2, 6), material('#f0cfa0'), [0, 0.85, 0], pencil);
    tip.castShadow = false;
  });
}

function buildTick() {
  const shape = new THREE.Shape();
  [[-0.27, 0.02], [-0.17, 0.12], [-0.06, 0.01], [0.19, 0.27], [0.29, 0.17], [-0.06, -0.19]].forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 5 });
  const tick = new THREE.Group();
  add(geometry, material('#22a958', { roughness: 0.25, clearcoat: 1 }), [0, 0, 0], tick);
  scene.add(tick);
  return tick;
}

/** Red on one side, green on the other */
function buildRing() {
  const ring = new THREE.Group();
  for (const [color, z] of [['#e0252b', 0.035], ['#22a958', -0.035]]) {
    const half = add(new THREE.TorusGeometry(0.47, 0.06, 16, 80), material(color, { roughness: 0.25, clearcoat: 1 }), [0, 0, z], ring);
    half.scale.set(1.02, 0.86, 0.75);
  }
  scene.add(ring);
  return ring;
}

async function start() {
  await document.fonts.load('800 40px Rubik', 'מבחן 31');
  buildDesk();
  buildCalendar();
  const { glass } = buildPhone(window.IS_FOR_FLOW ? blankScreen() : await appScreen());
  const ticks = STUDY_DAYS.map((day, i) => ({ ...dayPlace(day), at: TICK_AT[i], tick: buildTick() }));
  const ring = buildRing();
  const exam = dayPlace(EXAM_DAY);

  function poseWorld(t) {
    for (const { tick, x, y, at } of ticks) {
      const away = 1 - ease(clamp((t - at + 0.4) / 0.4));
      const settle = t > at ? Math.exp(-(t - at) * 16) * Math.sin((t - at) * 45) : 0;
      tick.visible = t > at - 0.4;
      // From beside the camera onto its day
      tick.position.set(x + away * 1.2, y - 0.1 + away * 1.6, PAPER_Z + 0.03 + away * 3);
      tick.rotation.set(0, away * 1.2, away * -0.8 + settle * 0.25);
      tick.scale.setScalar(1.12 + settle * 0.2);
    }
    // It lands around the day at once, and at the end turns over its upright axis, a little off the paper
    const land = ease(clamp(t / 0.3));
    const flip = ease(clamp((t - FLIP[0]) / (FLIP[1] - FLIP[0])));
    const lift = Math.sin(flip * Math.PI);
    ring.position.set(exam.x, exam.y - 0.02, PAPER_Z + 0.06 + (1 - land) * 2.5 + lift * 0.75);
    ring.rotation.y = flip * Math.PI;
    ring.scale.setScalar(1.06 + (1 - land) * 0.6 + lift * 0.18);
    const wake = smooth(clamp((t - WAKE_AT) / 0.35));
    glass.color.setScalar(window.IS_FOR_FLOW ? 0.003 + 0.997 * wake : wake);
    screenGlow.intensity = 5 * wake * (1 - clamp((t - DURATION + 0.8) / 0.4));
  }

  // The calendar fills the width, with a bare wall above it for the caption; the camera only drifts
  const wide = new THREE.Vector3(0, 7.15, WALL_Z);
  const from = (target, x, y, z) => ({ position: target.clone().add(new THREE.Vector3(x, y, z)), target });
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => [(x * SHEET.width) / 2, SHEET.bottom + SHEET.height * (y > 0 ? 1 : 0), PAPER_Z]);
  film({
    duration: DURATION, poseWorld, push: PUSH, start: from(wide, 1.5, -0.5, 25), drift: from(wide, -0.6, 0.2, 23.6),
    quadsAt: () => [corners.map((corner) => new THREE.Vector3(...corner))],
  });
  const label = Object.assign(document.createElement('canvas'), { width: 1792, height: 1114 });
  drawPrint(label.getContext('2d'), label.width, label.height);
  window.labels = () => [label.toDataURL('image/png')];
  return { duration: DURATION, ticks: TICK_AT, flip: FLIP };
}
window.ready = start();
