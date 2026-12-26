/**
 * The 3D opening of V1: 20:00, tomorrow's dictation rains on the desk as letter tiles, the phone
 * lights up, pulls them in, and the camera lands exactly where the app card's first capture is.
 * window.renderFrame(t) returns a JPEG data URL. Each frame averages many renders with a moving
 * light, lens and shutter: real soft shadows, depth of field and motion blur.
 */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const DURATION = 3.4;
const SHUTTER_S = 0.5 / FPS;
const WORDS = ['apple', 'school', 'friend', 'happy', 'water', 'book', 'sun', 'play'];
const TILE_COLORS = ['#ff7a45', '#ffb52e', '#1fb5a8', '#f2577f', '#7c5cdb', '#3b8ee0'];
const TILE = 0.54;
const PULL_AT = 1.75;
const PULL_S = 0.62;
const PULL_SPREAD_S = 0.55;
const PUSH_AT = 2.2;
/** The phone's screen, and where the video's app card needs it on the last frame (px; player.js) */
const SCREEN = { width: 1.95, height: 4.22, radius: 0.25, y: 2.36, z: -0.6 };
const LANDING = { width: 851, centerX: 540, centerY: 927.3 };
const FOV = 30;

const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (k) => k * k * (3 - 2 * k);
const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const seeded = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
/** Low-discrepancy samples, so the averaged renders converge quickly */
const halton = (index, base) => { let f = 1; let r = 0; let i = index + 1; while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base); } return r; };

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setSize(WIDTH, HEIGHT, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#f3e8d6');
scene.fog = new THREE.Fog('#f3e8d6', 13, 24);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;
const camera = new THREE.PerspectiveCamera(FOV, WIDTH / HEIGHT, 0.05, 60);

const material = (color, options = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, ...options });
function add(geometry, mat, position, parent = scene) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function canvasTexture(width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Warm lamp from the upper left (casts the shadows), soft evening fill from the right */
const lamp = new THREE.DirectionalLight('#ffd9a8', 3.1);
lamp.castShadow = true;
lamp.shadow.mapSize.set(2048, 2048);
Object.assign(lamp.shadow.camera, { left: -7, right: 7, top: 9, bottom: -5, near: 1, far: 30 });
lamp.shadow.bias = -0.0006;
lamp.shadow.normalBias = 0.02;
scene.add(lamp, lamp.target);
const fill = new THREE.DirectionalLight('#c9d8ff', 0.5);
fill.position.set(6, 4, 6);
scene.add(fill);
const screenGlow = new THREE.PointLight('#ffe9ff', 0, 9, 1.6);
screenGlow.position.set(0, SCREEN.y, 0.6);
scene.add(screenGlow);

function buildDesk() {
  const wood = canvasTexture(1024, 1024, (c, w, h) => {
    c.fillStyle = '#d9a36c'; c.fillRect(0, 0, w, h);
    const random = seeded(5);
    for (let i = 0; i < 260; i += 1) {
      const y = random() * h;
      c.strokeStyle = `rgba(${random() < 0.5 ? '150,95,50' : '240,195,140'},${0.05 + random() * 0.13})`;
      c.lineWidth = 1 + random() * 5;
      c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + random() * 26 - 13, w * 0.6, y + random() * 26 - 13, w, y); c.stroke();
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(2, 1.4);
  add(new RoundedBoxGeometry(18, 0.6, 9.5, 4, 0.18), material('#ffffff', { map: wood, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 }), [0, -0.3, 0.6]);
  const wall = add(new THREE.PlaneGeometry(60, 40), material('#f3e6d0', { roughness: 0.95 }), [0, 8, -4.4]);
  wall.castShadow = false;
}

/** The exercise book with tomorrow's list, and a pencil */
function buildNotebook() {
  const page = canvasTexture(700, 900, (c, w, h) => {
    c.fillStyle = '#fffdf6'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#b9d2ea'; c.lineWidth = 3;
    for (let y = 170; y < h; y += 82) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.strokeStyle = '#ef8f8f'; c.beginPath(); c.moveTo(w - 90, 0); c.lineTo(w - 90, h); c.stroke();
    // Handwriting as plain strokes: Flow garbles small writing, and the caption says what the list is
    c.strokeStyle = '#2b3a67'; c.lineWidth = 7; c.lineCap = 'round';
    const random = seeded(11);
    for (let row = 0; row < 8; row += 1) {
      const y = 235 + row * 82; const length = 170 + random() * 200;
      c.beginPath(); c.moveTo(60, y);
      for (let x = 60; x < 60 + length; x += 13) c.lineTo(x, y - 8 - random() * 30);
      c.stroke();
    }
  });
  const book = new THREE.Group();
  add(new RoundedBoxGeometry(2.3, 0.12, 2.95, 3, 0.05), material('#1fb5a8', { clearcoat: 0.4 }), [0, 0.06, 0], book);
  const sheet = add(new THREE.PlaneGeometry(2.14, 2.76), material('#ffffff', { map: page, roughness: 0.9 }), [0, 0.127, 0], book);
  sheet.rotation.x = -Math.PI / 2;
  book.position.set(1.55, 0, 2.35);
  book.rotation.y = -0.24;
  scene.add(book);
  const pencil = new THREE.Group();
  add(new THREE.CylinderGeometry(0.075, 0.075, 1.9, 6), material('#ffb52e', { clearcoat: 0.6 }), [0, 0, 0], pencil);
  add(new THREE.ConeGeometry(0.075, 0.24, 6), material('#f1cfa2'), [0, 1.07, 0], pencil);
  add(new THREE.CylinderGeometry(0.078, 0.078, 0.2, 12), material('#f2577f'), [0, -1.02, 0], pencil);
  pencil.rotation.set(Math.PI / 2, 0, 0.62);
  pencil.position.set(-1.9, 0.08, 3.1);
  scene.add(pencil);
}

/** A round twin-bell alarm clock whose face says 20:00 */
function buildClock() {
  const clock = new THREE.Group();
  const red = material('#f2573f', { clearcoat: 1, clearcoatRoughness: 0.12, roughness: 0.3 });
  const metal = material('#e9c36a', { metalness: 0.9, roughness: 0.22 });
  const face = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 512, 512);
    c.fillStyle = '#2b2140'; c.strokeStyle = '#2b2140'; c.lineCap = 'round';
    for (let i = 0; i < 12; i += 1) { const a = (i * Math.PI) / 6; c.beginPath(); c.arc(256 + Math.cos(a) * 208, 256 + Math.sin(a) * 208, i % 3 ? 9 : 17, 0, 7); c.fill(); }
    // Eight o'clock
    c.lineWidth = 24; c.beginPath(); c.moveTo(256, 256); c.lineTo(256 - Math.cos(Math.PI / 6) * 118, 256 + Math.sin(Math.PI / 6) * 118); c.stroke();
    c.lineWidth = 16; c.beginPath(); c.moveTo(256, 256); c.lineTo(256, 84); c.stroke();
    c.beginPath(); c.arc(256, 256, 20, 0, 7); c.fill();
  });
  const body = add(new THREE.CylinderGeometry(0.95, 0.95, 0.62, 64), red, [0, 1.12, 0], clock);
  body.rotation.x = Math.PI / 2;
  add(new THREE.TorusGeometry(0.93, 0.09, 24, 72), red, [0, 1.12, 0.31], clock);
  add(new THREE.CircleGeometry(0.88, 64), material('#ffffff', { map: face, roughness: 0.4 }), [0, 1.12, 0.33], clock);
  for (const side of [-1, 1]) {
    const bell = add(new THREE.SphereGeometry(0.4, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), metal, [side * 0.56, 2.0, 0], clock);
    bell.rotation.z = -side * 0.5;
    const foot = add(new THREE.CapsuleGeometry(0.09, 0.3, 6, 16), metal, [side * 0.55, 0.2, 0], clock);
    foot.rotation.z = side * 0.45;
  }
  const hammer = add(new THREE.SphereGeometry(0.14, 24, 16), metal, [0, 2.3, 0], clock);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 10), metal, [0, 2.14, 0], clock);
  clock.position.set(-1.95, 0, 0.3);
  clock.scale.setScalar(0.75);
  clock.rotation.y = 0.3;
  scene.add(clock);
  return { clock, hammer };
}

/** A rounded rectangle around the origin; the phone's body and its screen share the same curve */
function roundedRect(width, height, radius) {
  const [x, y] = [width / 2, height / 2];
  const shape = new THREE.Shape();
  shape.moveTo(-x + radius, -y);
  shape.lineTo(x - radius, -y).absarc(x - radius, -y + radius, radius, -Math.PI / 2, 0);
  shape.lineTo(x, y - radius).absarc(x - radius, y - radius, radius, 0, Math.PI / 2);
  shape.lineTo(-x + radius, y).absarc(-x + radius, y - radius, radius, Math.PI / 2, Math.PI);
  shape.lineTo(-x, -y + radius).absarc(-x + radius, -y + radius, radius, Math.PI, Math.PI * 1.5);
  return shape;
}

function buildPhone(screenTexture) {
  const phone = new THREE.Group();
  const BEZEL = 0.1;
  const EDGE = 0.05;
  const body = new THREE.ExtrudeGeometry(
    roundedRect(SCREEN.width + 2 * (BEZEL - EDGE), SCREEN.height + 2 * (BEZEL - EDGE), SCREEN.radius + BEZEL - EDGE),
    { depth: 0.1, bevelEnabled: true, bevelThickness: EDGE, bevelSize: EDGE, bevelSegments: 8, curveSegments: 32 },
  );
  const shell = material('#231a35', { roughness: 0.25, clearcoat: 1, metalness: 0.3 });
  add(body, shell, [0, SCREEN.y, SCREEN.z - 0.152], phone);
  for (const [y, length] of [[0.95, 0.5], [0.3, 0.3]]) add(new THREE.CapsuleGeometry(0.03, length, 6, 12), shell, [SCREEN.width / 2 + BEZEL, SCREEN.y + y, SCREEN.z - 0.1], phone);
  const glass = new THREE.MeshBasicMaterial({ map: screenTexture, fog: false });
  const screen = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(SCREEN.width, SCREEN.height, SCREEN.radius), 32), glass);
  const { position: at, uv } = screen.geometry.attributes;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, at.getX(i) / SCREEN.width + 0.5, at.getY(i) / SCREEN.height + 0.5);
  screen.position.set(0, SCREEN.y, SCREEN.z);
  phone.add(screen);
  add(new RoundedBoxGeometry(1.5, 0.28, 0.9, 6, 0.12), material('#fff3df', { roughness: 0.6 }), [0, 0.12, SCREEN.z - 0.08], phone);
  scene.add(phone);
  return { phone, glass };
}

function buildTiles() {
  const letters = WORDS.join('').split('');
  const faces = new Map();
  const faceOf = (letter, color) => {
    const key = letter + color;
    if (!faces.has(key)) faces.set(key, canvasTexture(256, 256, (c) => {
      c.fillStyle = color; c.fillRect(0, 0, 256, 256);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 176px "Rubik Variable"';
      c.fillText(letter, 128, /[pyg]/.test(letter) ? 108 : 132);
    }));
    return faces.get(key);
  };
  const box = new RoundedBoxGeometry(TILE, TILE, TILE, 6, 0.06);
  const label = new THREE.PlaneGeometry(TILE * 0.78, TILE * 0.78);
  return letters.map((letter, i) => {
    const color = TILE_COLORS[(i * 5 + Math.floor(i / 6)) % TILE_COLORS.length];
    const group = new THREE.Group();
    add(box, material(color, { roughness: 0.42, clearcoat: 0.5 }), [0, 0, 0], group);
    for (const [rx, ry] of [[0, 0], [0, Math.PI], [0, Math.PI / 2], [0, -Math.PI / 2], [Math.PI / 2, 0], [-Math.PI / 2, 0]]) {
      const plane = add(label, material('#ffffff', { map: faceOf(letter, color), roughness: 0.42, clearcoat: 0.5 }), [0, 0, 0], group);
      plane.rotation.set(rx, ry, 0);
      plane.position.set(0, 0, TILE / 2 + 0.003).applyEuler(plane.rotation);
      plane.castShadow = false;
    }
    scene.add(group);
    return group;
  });
}

/** The rain, simulated once and recorded; every worker gets the same fall. */
function simulateRain(count) {
  const STEP = 1 / 240;
  const WARM_UP_S = 0.42;
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -21, 0) });
  world.allowSleep = false;
  world.defaultContactMaterial.restitution = 0.42;
  world.defaultContactMaterial.friction = 0.35;
  world.solver.iterations = 20;
  const fixed = (half, position, yaw = 0) => {
    const body = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(...half)), position: new CANNON.Vec3(...position) });
    body.quaternion.setFromEuler(0, yaw, 0);
    world.addBody(body);
  };
  fixed([9, 0.3, 4.75], [0, -0.3, 0.6]);
  fixed([1.15, 0.065, 1.48], [1.55, 0.06, 2.35], -0.24);
  fixed([1.1, 2.3, 0.14], [0, 2.3, SCREEN.z - 0.1]);
  fixed([0.72, 0.87, 0.3], [-1.95, 0.87, 0.3], 0.3);
  const random = seeded(77);
  const impacts = [];
  const bodies = Array.from({ length: count }, (_, i) => {
    const body = new CANNON.Body({ mass: 1, shape: new CANNON.Box(new CANNON.Vec3(TILE / 2, TILE / 2, TILE / 2)), angularDamping: 0.12, linearDamping: 0.02 });
    body.position.set((random() - 0.5) * 4.6, 4.2 + i * 0.27 + random(), 0.4 + random() * 3.4);
    body.quaternion.setFromEuler(random() * 6, random() * 6, random() * 6);
    body.velocity.set((random() - 0.5) * 2, -7, (random() - 0.5) * 1.5);
    body.angularVelocity.set((random() - 0.5) * 12, (random() - 0.5) * 12, (random() - 0.5) * 12);
    world.addBody(body);
    return body;
  });
  const frames = [];
  const hasLanded = new Set();
  bodies.forEach((body, i) => body.addEventListener('collide', () => {
    if (!hasLanded.has(i)) { hasLanded.add(i); impacts.push(frames.length * STEP - WARM_UP_S); }
  }));
  const total = Math.ceil((WARM_UP_S + PULL_AT + PULL_SPREAD_S + 0.2) / STEP);
  for (let i = 0; i < total; i += 1) {
    world.step(STEP);
    frames.push(bodies.map(({ position: p, quaternion: q }) => [p.x, p.y, p.z, q.x, q.y, q.z, q.w]));
  }
  const at = (t) => frames[Math.min(frames.length - 1, Math.max(0, Math.round((t + WARM_UP_S) / STEP)))];
  return { at, impacts: impacts.filter((t) => t > 0) };
}

const cameraEnd = (() => {
  const visibleHeight = (SCREEN.width * HEIGHT) / LANDING.width;
  const unitsPerPixel = SCREEN.width / LANDING.width;
  const y = SCREEN.y - (HEIGHT / 2 - LANDING.centerY) * unitsPerPixel;
  return { position: new THREE.Vector3(0, y, SCREEN.z + visibleHeight / 2 / Math.tan((FOV * Math.PI) / 360)), target: new THREE.Vector3(0, y, SCREEN.z) };
})();
const cameraStart = { position: new THREE.Vector3(1.2, 6.8, 16.6), target: new THREE.Vector3(-0.35, 3.0, 0) };
const cameraDrift = { position: new THREE.Vector3(0.5, 5.9, 15.4), target: new THREE.Vector3(-0.3, 2.9, 0) };

async function start() {
  await Promise.all([...document.fonts].map((font) => font.load()));
  const screenTexture = await new THREE.TextureLoader().loadAsync(window.SCREEN_IMAGE);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  screenTexture.anisotropy = 16;
  buildDesk();
  buildNotebook();
  const { clock, hammer } = buildClock();
  // For Flow the phone shows a plain glow: Flow would redraw the app, so the real screen is laid on afterwards
  const glow = canvasTexture(64, 128, (c, w, h) => {
    const light = c.createLinearGradient(0, 0, 0, h);
    light.addColorStop(0, '#fff6ea'); light.addColorStop(1, '#efe2ff');
    c.fillStyle = light; c.fillRect(0, 0, w, h);
  });
  const { glass } = buildPhone(window.IS_FOR_FLOW ? glow : screenTexture);
  const tiles = buildTiles();
  const rain = simulateRain(tiles.length);
  const order = tiles.map((_, i) => seeded(i * 31 + 7)()).map((v, i) => (v * 0.6 + (((i * 7) % tiles.length) / tiles.length) * 0.4));

  const scratch = { a: new THREE.Quaternion(), b: new THREE.Quaternion(), from: new THREE.Vector3() };
  function poseTiles(t) {
    tiles.forEach((tile, i) => {
      const startAt = PULL_AT + order[i] * PULL_SPREAD_S;
      const k = clamp((t - startAt) / PULL_S);
      const [x, y, z, qx, qy, qz, qw] = rain.at(Math.min(t, startAt))[i];
      const pull = k ** 2.1;
      const lift = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 1.5;
      const angle = k * 4.6 + i;
      const radius = Math.sin(k * Math.PI) * 1.15;
      tile.position.set(x * (1 - pull) + Math.cos(angle) * radius, y * (1 - pull) + SCREEN.y * pull + lift * 0.55 + Math.sin(angle) * radius * 0.6, z * (1 - pull) + (SCREEN.z + 0.02) * pull + Math.sin(k * Math.PI) * 1.1);
      scratch.a.set(qx, qy, qz, qw);
      scratch.b.setFromEuler(new THREE.Euler(k * 3 + i, k * 5, k * 7));
      tile.quaternion.copy(scratch.a).slerp(scratch.b, smooth(Math.min(1, k * 1.4)));
      tile.scale.setScalar(Math.max(0.001, 1 - pull * 0.96));
      tile.visible = k < 1;
    });
  }

  function poseWorld(t) {
    poseTiles(t);
    const ring = t < PULL_AT ? Math.sin(t * 95) : 0;
    clock.rotation.z = ring * 0.035;
    clock.position.y = Math.abs(ring) * 0.03;
    hammer.position.x = ring * 0.2;
    const lit = smooth(clamp((t - PULL_AT + 0.12) / 0.22));
    glass.color.setScalar(0.003 + 0.997 * lit);
    screenGlow.intensity = 9 * lit * (1 - clamp((t - 2.9) / 0.4));
  }

  function poseCamera(t) {
    const drift = smooth(clamp(t / PUSH_AT));
    const push = ease(clamp((t - PUSH_AT) / (DURATION - 0.24 - PUSH_AT)));
    const shake = Math.exp(-Math.max(0, t) * 0.8) * (1 - push) * 0.03;
    camera.position.copy(cameraStart.position).lerp(cameraDrift.position, drift).lerp(cameraEnd.position, push);
    camera.position.x += Math.sin(t * 41) * shake;
    camera.position.y += Math.sin(t * 53 + 1) * shake;
    const target = scratch.from.copy(cameraStart.target).lerp(cameraDrift.target, drift).lerp(cameraEnd.target, push);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    return { push, focus: camera.position.distanceTo(target) };
  }

  const options = { type: THREE.HalfFloatType, samples: 4 };
  const single = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, options);
  const sum = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { type: THREE.FloatType });
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const quad = (uniforms, fragmentShader, extra = {}) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, ...extra }));
    mesh.frustumCulled = false;
    return new THREE.Scene().add(mesh);
  };
  const addPass = quad({ map: { value: single.texture }, weight: { value: 1 } },
    'varying vec2 vUv; uniform sampler2D map; uniform float weight; void main() { gl_FragColor = vec4(min(texture2D(map, vUv).rgb, vec3(6.0)) * weight, 1.0); }',
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  // Colours up to 0.8 stay exact (the app screen must match its capture); only highlights roll off
  const showPass = quad({ map: { value: sum.texture } }, `varying vec2 vUv; uniform sampler2D map;
    vec3 rollOff(vec3 c) { vec3 over = max(c - 0.8, 0.0); return min(c, 0.8) + 0.2 * (1.0 - exp(-over * 5.0)) ; }
    void main() { vec3 c = rollOff(texture2D(map, vUv).rgb); c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); gl_FragColor = vec4(c, 1.0); }`);

  window.renderFrame = (time, samples) => {
    renderer.setRenderTarget(sum);
    renderer.setClearColor(0, 0);
    renderer.clear();
    addPass.children[0].material.uniforms.weight.value = 1 / samples;
    for (let i = 0; i < samples; i += 1) {
      const t = Math.min(DURATION, time + (i / samples - 0.5) * SHUTTER_S);
      poseWorld(Math.max(0, t));
      const { push, focus } = poseCamera(Math.max(0, t));
      const aperture = 0.13 * (1 - push);
      const lens = { r: aperture * Math.sqrt(halton(i, 2)), a: halton(i, 3) * Math.PI * 2 };
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      const ahead = camera.getWorldDirection(new THREE.Vector3());
      const focusPoint = camera.position.clone().addScaledVector(ahead, focus);
      camera.position.addScaledVector(right, Math.cos(lens.a) * lens.r).addScaledVector(up, Math.sin(lens.a) * lens.r);
      if (aperture > 0.0005) camera.lookAt(focusPoint);
      camera.setViewOffset(WIDTH, HEIGHT, halton(i, 5) - 0.5, halton(i, 7) - 0.5, WIDTH, HEIGHT);
      lamp.position.set(-5.5 + (halton(i, 11) - 0.5) * 2.4, 9 + (halton(i, 13) - 0.5) * 1.6, 7 + (halton(i, 2) - 0.5) * 2.4);
      renderer.setRenderTarget(single);
      renderer.setClearColor(0, 1);
      renderer.autoClear = true;
      renderer.render(scene, camera);
      renderer.setRenderTarget(sum);
      renderer.autoClear = false;
      renderer.render(addPass, flat);
    }
    renderer.setRenderTarget(null);
    renderer.autoClear = true;
    renderer.render(showPass, flat);
    return renderer.domElement.toDataURL('image/jpeg', 0.95);
  };
  /** Where the phone's screen is in the picture (px, clockwise from top left), to lay the real app on Flow's take */
  window.screenCorners = (t) => {
    camera.clearViewOffset();
    poseCamera(t);
    return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => {
      const p = new THREE.Vector3((sx * SCREEN.width) / 2, SCREEN.y + (sy * SCREEN.height) / 2, SCREEN.z).project(camera);
      return [((p.x + 1) / 2) * WIDTH, ((1 - p.y) / 2) * HEIGHT];
    });
  };
  return { duration: DURATION, impacts: rain.impacts };
}
window.ready = start();
