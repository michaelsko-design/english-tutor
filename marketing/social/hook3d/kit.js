/**
 * What every filmed opening shares: a phone on a stand whose screen ends exactly where the video's phone
 * begins, a warm lamp, the lens, and frames averaged from many renders (soft shadows, depth of field,
 * motion blur). V1's scene.js came first and keeps its own copy of this.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const WIDTH = 1080;
export const HEIGHT = 1920;
const FPS = 30;
const SHUTTER_S = 0.5 / FPS;
/** The phone's screen, and where the video needs it on the last frame (px; player.js PHONE_FILMED) */
export const SCREEN = { width: 1.95, height: 4.22, radius: 0.25, y: 2.36, z: -0.6 };
const LANDING = { width: 851, centerX: 540, centerY: 927.3 };
const FOV = 30;

export const clamp = (v) => Math.min(1, Math.max(0, v));
export const smooth = (k) => k * k * (3 - 2 * k);
export const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
export const seeded = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
/** Low-discrepancy samples, so the averaged renders converge quickly */
export const halton = (index, base) => { let f = 1; let r = 0; let i = index + 1; while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base); } return r; };

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setSize(WIDTH, HEIGHT, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.append(renderer.domElement);
export const scene = new THREE.Scene();
scene.background = new THREE.Color('#f3e8d6');
scene.fog = new THREE.Fog('#f3e8d6', 13, 24);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;
const camera = new THREE.PerspectiveCamera(FOV, WIDTH / HEIGHT, 0.05, 60);

export const material = (color, options = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, ...options });
export function add(geometry, mat, position, parent = scene) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export function canvasTexture(width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Warm lamp from the upper left (casts the shadows), soft evening fill from the right */
export const lamp = new THREE.DirectionalLight('#ffd9a8', 3.1);
lamp.castShadow = true;
lamp.shadow.mapSize.set(2048, 2048);
Object.assign(lamp.shadow.camera, { left: -7, right: 7, top: 9, bottom: -5, near: 1, far: 30 });
lamp.shadow.bias = -0.0006;
lamp.shadow.normalBias = 0.02;
scene.add(lamp, lamp.target);
export const fill = new THREE.DirectionalLight('#c9d8ff', 0.5);
fill.position.set(6, 4, 6);
scene.add(fill);
export const screenGlow = new THREE.PointLight('#ffe9ff', 0, 9, 1.6);
screenGlow.position.set(0, SCREEN.y, 0.6);
scene.add(screenGlow);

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

export function buildPhone(screenTexture) {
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

export const cameraEnd = (() => {
  const visibleHeight = (SCREEN.width * HEIGHT) / LANDING.width;
  const unitsPerPixel = SCREEN.width / LANDING.width;
  const y = SCREEN.y - (HEIGHT / 2 - LANDING.centerY) * unitsPerPixel;
  return { position: new THREE.Vector3(0, y, SCREEN.z + visibleHeight / 2 / Math.tan((FOV * Math.PI) / 360)), target: new THREE.Vector3(0, y, SCREEN.z) };
})();

/** For Flow the phone shows a plain glow: Flow would redraw the app, so the real screen is laid on afterwards */
export const blankScreen = () => canvasTexture(64, 128, (c, w, h) => {
  const light = c.createLinearGradient(0, 0, 0, h);
  light.addColorStop(0, '#fff6ea'); light.addColorStop(1, '#efe2ff');
  c.fillStyle = light; c.fillRect(0, 0, w, h);
});

export async function appScreen() {
  const texture = await new THREE.TextureLoader().loadAsync(window.SCREEN_IMAGE);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}

/**
 * Gives renderHook.mjs what it calls. `poseWorld(t)` moves the things; the camera goes from `start` through
 * `drift` to the phone, `push` seconds [from, to]. `quadsAt(t)`: places that get something laid on Flow's take.
 */
export function film({ duration, poseWorld, start, drift, push: [pushFrom, pushTo], shakeSize = 0, quadsAt, up }) {
  const lookAt = new THREE.Vector3();
  function poseCamera(t) {
    const drifted = smooth(clamp(t / pushFrom));
    const push = ease(clamp((t - pushFrom) / (pushTo - pushFrom)));
    const shake = (1 - push) * shakeSize;
    camera.position.copy(start.position).lerp(drift.position, drifted).lerp(cameraEnd.position, push);
    camera.position.x += Math.sin(t * 41) * shake;
    camera.position.y += Math.sin(t * 53 + 1) * shake;
    lookAt.copy(start.target).lerp(drift.target, drifted).lerp(cameraEnd.target, push);
    // `up`: what is up at the start, for a phone that lies flat (its scene is built with the ground behind the phone)
    if (up) camera.up.copy(up).lerp(new THREE.Vector3(0, 1, 0), push).normalize();
    camera.lookAt(lookAt);
    camera.updateMatrixWorld();
    return { push, focus: camera.position.distanceTo(lookAt) };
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
      const t = Math.min(duration, time + (i / samples - 0.5) * SHUTTER_S);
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
  const toPixels = (point) => { const p = point.project(camera); return [((p.x + 1) / 2) * WIDTH, ((1 - p.y) / 2) * HEIGHT]; };
  const seenAt = (t) => { camera.clearViewOffset(); poseCamera(t); };
  /** Where the phone's screen is in the picture (px, clockwise from top left), to lay the real app on Flow's take */
  window.screenCorners = (t) => {
    seenAt(t);
    return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => toPixels(new THREE.Vector3((sx * SCREEN.width) / 2, SCREEN.y + (sy * SCREEN.height) / 2, SCREEN.z)));
  };
  window.quads = quadsAt && ((t) => { seenAt(t); return quadsAt(t).map((quad) => quad.map(toPixels)); });
}
