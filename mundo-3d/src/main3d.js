/** Colina da Barreira 64 — Mario 64-style Open 3D Sandbox Renderer & Loop (Three.js r174). */
import * as THREE from '../../remaster/vendor/three/three.module.min.js';
import { GLTFLoader } from '../../remaster/vendor/three/GLTFLoader.js';
import { RGBELoader } from '../../remaster/vendor/three/RGBELoader.js';
import { EffectComposer } from '../../remaster/vendor/three/EffectComposer.js';
import { RenderPass } from '../../remaster/vendor/three/RenderPass.js';
import { UnrealBloomPass } from '../../remaster/vendor/three/UnrealBloomPass.js';
import { OutputPass } from '../../remaster/vendor/three/OutputPass.js';

import { Audio64 } from './audio64.js';
import { createWorldData } from './world64.js';
import { Player64 } from './player64.js';

const $ = (id) => document.getElementById(id);
const ASSET_BASE = '../remaster/assets/3d/';

const audio = new Audio64();
const world = createWorldData();

let uiState = 'TITLE'; // 'TITLE' | 'PLAYING' | 'VICTORY'
let camYaw = 0.0;
let camPitch = 0.28;
let camDist = 10.6;
let shake = 0;
let sweepDustTimer = 0;

// --- Input state ---
const keys = new Set();
const touch = { mx: 0, mz: 0, jump: false, sweep: false, action: false, camLeft: false, camRight: false };
window.__MUNDO3D_TOUCH__ = touch;

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  audio.unlock();
  keys.add(e.code);
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyR' && uiState === 'PLAYING') snapCameraBehind();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

function getInput() {
  let mx = touch.mx;
  let mz = touch.mz;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
  return {
    mx: Math.max(-1, Math.min(1, mx)),
    mz: Math.max(-1, Math.min(1, mz)),
    jump: keys.has('Space') || keys.has('KeyZ') || touch.jump,
    sweep: keys.has('KeyX') || keys.has('KeyJ') || touch.sweep,
    action: keys.has('KeyC') || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK') || touch.action,
    camLeft: keys.has('KeyQ') || touch.camLeft,
    camRight: keys.has('KeyE') || touch.camRight,
  };
}

// --- Toast & HUD helpers ---
let toastTimer = null;
function showToast(msg, gold = false) {
  const el = $('toast-banner');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('is-gold', gold);
  el.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-show'), 2600);
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function updatePowerWheel(hp, maxHp) {
  const wheel = $('power-wheel');
  const val = $('hp-val');
  if (val) val.textContent = `${hp}/${maxHp}`;
  if (!wheel) return;
  const pct = (hp / maxHp) * 100;
  const color = hp >= 6 ? '#39e85f' : (hp >= 3 ? '#ffd438' : '#ff4757');
  wheel.style.background = `conic-gradient(${color} 0% ${pct}%, rgba(15,28,50,0.7) ${pct}% 100%)`;
}

// --- Three.js Scene ---
const canvas = $('webglCanvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x63c0ff);
scene.fog = new THREE.FogExp2(0xa5ddff, 0.0068);

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 260);
camera.position.set(0, 5.2, 29.5);

let composer = null;
let bloomActive = false;
try {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.24, 0.45, 0.88);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  bloomActive = true;
} catch (_) {
  composer = null;
}

// Sunny Mario 64 sky dome gradient
const skyGeo = new THREE.SphereGeometry(190, 28, 18);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x1678f2) },
    midColor: { value: new THREE.Color(0x6acaff) },
    horColor: { value: new THREE.Color(0xfff0c2) },
  },
  vertexShader: `
    varying vec3 vPos;
    void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform vec3 topColor, midColor, horColor;
    varying vec3 vPos;
    void main() {
      float h = clamp(normalize(vPos).y, 0.0, 1.0);
      vec3 col = mix(horColor, midColor, smoothstep(0.0, 0.28, h));
      col = mix(col, topColor, smoothstep(0.28, 0.85, h));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

// Sparkling turquoise ocean
const ocean = new THREE.Mesh(
  new THREE.PlaneGeometry(340, 340),
  new THREE.MeshStandardMaterial({ color: 0x18a7d6, roughness: 0.22, metalness: 0.12 })
);
ocean.rotation.x = -Math.PI * 0.5;
ocean.position.y = -3.6;
ocean.receiveShadow = true;
scene.add(ocean);

// Bright tropical sunlight + hemisphere fill
const hemi = new THREE.HemisphereLight(0xaee4ff, 0x4b7838, 0.92);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff5db, 2.35);
sun.position.set(22, 34, 24);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 2;
sun.shadow.camera.far = 110;
sun.shadow.camera.left = -28;
sun.shadow.camera.right = 28;
sun.shadow.camera.top = 28;
sun.shadow.camera.bottom = -28;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(sun.target);

// --- Asset containers ---
const loader = new GLTFLoader();
const rgbeLoader = new RGBELoader();
const texLoader = new THREE.TextureLoader();
const pmrem = new THREE.PMREMGenerator(renderer);

const pbrSets = {};
const models = {};
const loadedModels = [];
const errors = [];
let heroLoaded = false;
let hdriLoaded = false;

// --- Hero Rig Group ---
const heroGroup = new THREE.Group();
const heroInner = new THREE.Group();
heroGroup.add(heroInner);
scene.add(heroGroup);

const blobShadow = new THREE.Mesh(
  new THREE.CircleGeometry(0.68, 24),
  new THREE.MeshBasicMaterial({ color: 0x051022, transparent: true, opacity: 0.42, depthWrite: false })
);
blobShadow.rotation.x = -Math.PI * 0.5;
scene.add(blobShadow);

let mixer = null;
let actions = {};
let currentAnim = '';

function playAnim(name, immediate = false) {
  if (!mixer || !actions) return;
  let action = actions[name];
  if (!action) {
    const key = Object.keys(actions).find((k) => k.toLowerCase() === name.toLowerCase());
    action = key ? actions[key] : actions.Idle;
    if (key) name = key;
  }
  if (!action || currentAnim === name) return;
  const prev = actions[currentAnim];
  const oneShot = ['Sweep1', 'Sweep2', 'SweepHeavy', 'Jump'].includes(name);
  const isSweep = ['Sweep1', 'Sweep2', 'SweepHeavy'].includes(name);
  action.reset();
  action.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
  action.clampWhenFinished = oneShot;
  action.timeScale = isSweep ? 1.25 : (name === 'AutoSweepRun' ? 1.15 : 1.0);
  const fade = isSweep ? 0.05 : 0.08;
  action.fadeIn(immediate ? 0 : fade).play();
  if (prev && prev !== action) prev.fadeOut(immediate ? 0 : fade);
  currentAnim = name;
}

// --- Particle & Ring VFX Pools ---
const particles = [];
const partGeo = new THREE.SphereGeometry(0.11, 7, 6);
const partGroup = new THREE.Group();
scene.add(partGroup);
for (let i = 0; i < 80; i++) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffe04a, transparent: true, opacity: 0.9 });
  const m = new THREE.Mesh(partGeo, mat);
  m.visible = false;
  partGroup.add(m);
  particles.push({ mesh: m, active: false, vx: 0, vy: 0, vz: 0, age: 0, life: 0.5 });
}

function emitBurst(x, y, z, count = 10, colorHex = 0xffe04a, speed = 4.6) {
  let n = 0;
  for (const p of particles) {
    if (p.active) continue;
    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.set(x, y, z);
    p.mesh.material.color.setHex(colorHex);
    const a = Math.random() * Math.PI * 2;
    const sp = (0.35 + Math.random() * 0.8) * speed;
    p.vx = Math.cos(a) * sp;
    p.vy = 2.0 + Math.random() * 3.8;
    p.vz = Math.sin(a) * sp;
    p.age = 0;
    p.life = 0.35 + Math.random() * 0.32;
    if (++n >= count) break;
  }
}

const rings = [];
function spawnShockRing(x, y, z, maxScale = 4.2, colorHex = 0x8eff1a) {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.95, 28),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
  );
  m.rotation.x = -Math.PI * 0.5;
  m.position.set(x, y + 0.08, z);
  scene.add(m);
  rings.push({ mesh: m, age: 0, life: 0.42, maxScale });
}

// --- Gameplay Events ---
const player = new Player64(world, audio, (type, ev) => {
  if (type === 'clean') {
    emitBurst(ev.x, ev.y, ev.z, 10, 0x8eff1a, 4.2);
    spawnShockRing(ev.x, ev.y - 0.35, ev.z, 1.8, 0xffe04a);
  } else if (type === 'enemy') {
    emitBurst(ev.x, ev.y, ev.z, 14, 0xff9f1a, 5.6);
    shake = Math.max(shake, 0.28);
  } else if (type === 'sweep') {
    spawnShockRing(ev.x, ev.y - 0.3, ev.z, ev.heavy ? 3.6 : 2.3, ev.heavy ? 0xffd438 : 0x8eff1a);
    if (ev.heavy) shake = Math.max(shake, 0.22);
  } else if (type === 'pound_land') {
    spawnShockRing(ev.x, ev.y, ev.z, 4.8, 0xffd438);
    emitBurst(ev.x, ev.y + 0.2, ev.z, 18, 0xffe04a, 6.2);
    shake = 0.55;
  } else if (type === 'bounce') {
    spawnShockRing(ev.x, ev.y, ev.z, 2.8, 0x39ff88);
    emitBurst(ev.x, ev.y, ev.z, 12, 0x39ff88, 5.0);
  } else if (type === 'jump' && ev.chain === 3) {
    emitBurst(ev.x, ev.y + 0.2, ev.z, 12, 0xffe04a, 4.5);
  } else if (type === 'red_coin') {
    emitBurst(ev.x, ev.y, ev.z, 12, 0xff3b52, 4.8);
    showToast(`🔴 Selo Vermelho ${ev.count}/8!`);
  } else if (type === 'star_spawn') {
    showToast(`⭐ Estrela apareceu: ${ev.name}!`, true);
    emitBurst(ev.x, ev.y, ev.z, 22, 0xffd438, 7.0);
  } else if (type === 'star') {
    emitBurst(ev.x, ev.y, ev.z, 28, 0xffd438, 8.0);
    spawnShockRing(ev.x, ev.y - 0.6, ev.z, 5.5, 0xffd438);
    showToast(`★ Estrela ${ev.total}/3: ${ev.name}!`, true);
    if (ev.total >= 3) {
      setTimeout(() => {
        if (uiState === 'PLAYING') {
          uiState = 'VICTORY';
          $('vic-score').textContent = player.score;
          $('vic-time').textContent = formatTime(player.elapsed);
          $('vic-clean').textContent = `${player.getCleanPct()}%`;
          $('victory-overlay').classList.remove('is-hidden');
        }
      }, 1500);
    }
  } else if (type === 'hurt') {
    shake = 0.4;
    emitBurst(ev.x, ev.y, ev.z, 10, 0xff5252, 4.2);
  } else if (type === 'splash') {
    showToast('💦 De volta à ilha!');
  }
});

// --- Material Helper ---
function makeMat(pbrKey, colorHex, rx = 1, ry = 1, rough = 0.85, metal = 0.0) {
  const set = pbrSets[pbrKey];
  const rep = (t) => {
    if (!t) return null;
    const c = t.clone();
    c.needsUpdate = true;
    c.repeat.set(rx, ry);
    return c;
  };
  if (set && set.diff) {
    return new THREE.MeshStandardMaterial({
      color: colorHex,
      map: rep(set.diff),
      normalMap: rep(set.nor),
      roughnessMap: rep(set.rough),
      roughness: rough,
      metalness: metal,
    });
  }
  return new THREE.MeshStandardMaterial({ color: colorHex, roughness: rough, metalness: metal });
}

function cloneModel(key, targetHeight = null, cast = true) {
  const src = models[key];
  if (!src) return null;
  const wrap = new THREE.Group();
  const clone = src.clone(true);
  clone.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = true;
    }
  });
  wrap.add(clone);
  if (targetHeight) {
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    if (sz.y > 0.001) clone.scale.setScalar(targetHeight / sz.y);
    clone.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(clone);
    const ctr = new THREE.Vector3();
    b2.getCenter(ctr);
    // Center XZ pivot cleanly AND rest base flush at local Y = 0!
    clone.position.set(-ctr.x, -b2.min.y, -ctr.z);
  }
  return wrap;
}

// --- Star & Red Coin Geometry Builders ---
function createPowerStarMesh() {
  const shape = new THREE.Shape();
  const outer = 0.92;
  const inner = 0.42;
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI * 0.5;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 2 });
  geo.center();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffd738,
    emissive: 0xffaa00,
    emissiveIntensity: 0.55,
    metalness: 0.45,
    roughness: 0.22,
  });
  const grp = new THREE.Group();
  const star = new THREE.Mesh(geo, mat);
  grp.add(star);

  // Cute Mario 64 dark eyes
  const eyeGeo = new THREE.SphereGeometry(0.065, 8, 6);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x16120c });
  for (const sx of [-0.14, 0.14]) {
    for (const sz of [0.24, -0.24]) {
      const e = new THREE.Mesh(eyeGeo, eyeMat);
      e.scale.set(0.8, 1.8, 0.5);
      e.position.set(sx, 0.06, sz);
      grp.add(e);
    }
  }

  // Tall subtle sky beacon so stars are unmistakable landmarks from anywhere!
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.95, 22, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
  );
  beacon.position.y = 9.0;
  grp.add(beacon);

  return grp;
}

function createRedCoinMesh() {
  const grp = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.14, 20),
    new THREE.MeshStandardMaterial({ color: 0xff2240, emissive: 0x880018, emissiveIntensity: 0.35, metalness: 0.35, roughness: 0.25 })
  );
  disc.rotation.x = Math.PI * 0.5;
  grp.add(disc);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.055, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xffd740, metalness: 0.65, roughness: 0.25 })
  );
  grp.add(rim);
  return grp;
}

// --- Dynamic Visual Refs ---
const trashMeshes = [];
const enemyMeshes = [];
const redCoinMeshes = [];
const starMeshes = [];
const cloudMeshes = [];
const padMeshes = [];

function buildWorldMeshes() {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const matPalette = {
    grass: makeMat(null, 0x4cc445, 1, 1, 0.88),
    pavement: makeMat('pavement', 0xd8dce0, 6, 6, 0.78),
    brick: makeMat('brick', 0xb86644, 10, 2, 0.85),
    wood: makeMat('wood', 0xa86f3c, 3, 2, 0.74),
    asphalt: makeMat('asphalt', 0x525b66, 2, 4, 0.86),
    stone: makeMat('pavement', 0xcbd2d8, 2, 2, 0.76),
    royal: new THREE.MeshStandardMaterial({ color: 0x0e56d8, roughness: 0.55 }),
    lime: new THREE.MeshStandardMaterial({ color: 0x8eff1a, emissive: 0x3da800, emissiveIntensity: 0.22, roughness: 0.45 }),
    roof_yellow: new THREE.MeshStandardMaterial({ color: 0xf4c542, roughness: 0.7 }),
    roof_blue: new THREE.MeshStandardMaterial({ color: 0x4aa3df, roughness: 0.7 }),
    roof_coral: new THREE.MeshStandardMaterial({ color: 0xe36f4c, roughness: 0.7 }),
  };

  // Discs / Tiers / Floating Islands
  for (const d of world.discs) {
    // Hide primitive fountain cylinders when real 3D fountain_plaza.glb is loaded (collision discs remain active!)
    if ((d.id === 'fountain_base' || d.id === 'fountain_core') && models.fountain_plaza) {
      continue;
    }
    if (d.visualOnly) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r, 0.08, 40), matPalette[d.mat] || matPalette.pavement);
      m.position.set(d.x, d.y - 0.03, d.z);
      m.receiveShadow = true;
      worldGroup.add(m);
      continue;
    }
    const h = Math.max(0.6, d.y - d.minY);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(d.r, d.r * (d.id === 'island' ? 0.94 : 1.03), h, 40),
      matPalette[d.edgeMat] || matPalette.brick
    );
    body.position.set(d.x, d.y - h * 0.5 - 0.08, d.z);
    body.receiveShadow = true;
    body.castShadow = d.id !== 'island';
    worldGroup.add(body);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(d.r + 0.06, d.r + 0.06, 0.26, 40),
      matPalette[d.mat] || matPalette.grass
    );
    cap.position.set(d.x, d.y - 0.13, d.z);
    cap.receiveShadow = true;
    worldGroup.add(cap);
  }

  // Skip plain blue fountain disc when real 3D fountain_plaza.glb loaded!
  if (!models.fountain_plaza) {
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(3.05, 3.05, 0.16, 32),
      new THREE.MeshStandardMaterial({ color: 0x35d6ff, emissive: 0x0a5a88, emissiveIntensity: 0.2, roughness: 0.15, metalness: 0.2 })
    );
    water.position.set(0, 1.18, -2);
    worldGroup.add(water);
  }

  // Solid boxes & Real 3D Houses / Bridges (hide primitive box if real 3D model covers it!)
  for (const b of world.boxes) {
    if (b.isHouse) {
      // Houses are now rendered with real 3D house_cottage / house_post / house_coastal props!
      continue;
    }
    if (b.id === 'east_bridge' && models.bridge_wood_real) {
      continue;
    }
    const h = b.yTop - b.yBot;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, h, b.d), matPalette[b.mat] || matPalette.wood);
    mesh.position.set(b.x, b.yBot + h * 0.5, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
  }

  // Spiral Mountain Inclined Ramps (oriented solid slabs matching exact analytical slope!)
  for (const r of world.ramps) {
    const dx = r.ex - r.sx;
    const dy = r.ey - r.sy;
    const dz = r.ez - r.sz;
    const slopeLen = Math.hypot(dx, dy, dz);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.asin(dy / slopeLen);
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(r.halfW * 2, 0.5, slopeLen + 0.5),
      matPalette[r.mat] || matPalette.asphalt
    );
    slab.position.set((r.sx + r.ex) * 0.5, (r.sy + r.ey) * 0.5 - 0.24, (r.sz + r.ez) * 0.5);
    slab.rotation.order = 'YXZ';
    slab.rotation.y = yaw;
    slab.rotation.x = pitch;
    slab.receiveShadow = true;
    slab.castShadow = true;
    worldGroup.add(slab);

    // Bright lime curb stripes along ramp edges so mountain path reads effortlessly!
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.22, slopeLen + 0.4),
        matPalette.lime
      );
      curb.position.set(side * (r.halfW - 0.08), 0.28, 0);
      slab.add(curb);
    }
  }

  // Glowing Emerald Jump Pads
  for (const pad of world.jumpPads) {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(pad.r, pad.r * 1.15, 0.34, 24),
      new THREE.MeshStandardMaterial({ color: 0x0e56d8, roughness: 0.4 })
    );
    base.position.set(pad.x, pad.y + 0.14, pad.z);
    worldGroup.add(base);

    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(pad.r * 0.78, pad.r * 0.78, 0.16, 24),
      new THREE.MeshStandardMaterial({ color: 0x39ff88, emissive: 0x15cc55, emissiveIntensity: 0.7, roughness: 0.25 })
    );
    ring.position.set(pad.x, pad.y + 0.34, pad.z);
    worldGroup.add(ring);
    padMeshes.push(ring);
  }

  // Scenic CC0 Props
  for (const pr of world.props) {
    const m = cloneModel(pr.model, pr.h, !pr.cloud);
    if (!m) continue;
    m.position.set(pr.x, pr.y, pr.z);
    m.rotation.y = pr.yaw || 0;
    worldGroup.add(m);
    if (pr.cloud) cloudMeshes.push({ mesh: m, baseX: pr.x, baseY: pr.y, speed: 0.4 + Math.random() * 0.5 });
  }

  // Real 3D Trash Clusters + 3DAssets.dev metal cans & bins mixed in!
  const clusterKeys = [
    'trash_cluster_1', 'trash_cluster_2', 'trash_cluster_3',
    'trash_metal_can', 'trash_cluster_4', 'trash_park_bin', 'trash_cluster_5',
  ].filter((k) => models[k]);
  for (let i = 0; i < world.trash.length; i++) {
    const d = world.trash[i];
    const k = clusterKeys[i % clusterKeys.length];
    const m = cloneModel(k, k.includes('bin') || k.includes('can') ? 1.05 : 0.88) || new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 0.55, 7),
      new THREE.MeshStandardMaterial({ color: 0x6b4b34 })
    );
    m.position.set(d.x, d.y, d.z);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.045, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.78 })
    );
    halo.rotation.x = Math.PI * 0.5;
    halo.position.y = 0.07;
    m.add(halo);
    scene.add(m);
    trashMeshes.push(m);
  }

  // Enemies (6)
  for (const e of world.enemies) {
    const key = e.type === 'imp' ? 'enemy_imp' : (e.type === 'smog' ? 'enemy_smog' : 'enemy_dustball');
    const m = cloneModel(key, e.type === 'imp' ? 1.55 : 1.15) || new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x6b4b34 })
    );
    m.position.set(e.x, e.y, e.z);
    scene.add(m);
    enemyMeshes.push(m);
  }

  // Red Coins (8)
  for (const c of world.redCoins) {
    const m = createRedCoinMesh();
    m.position.set(c.x, c.y, c.z);
    scene.add(m);
    redCoinMeshes.push(m);
  }

  // Power Stars (3)
  for (const st of world.stars) {
    const m = createPowerStarMesh();
    m.position.set(st.x, st.y, st.z);
    m.visible = st.unlocked && !st.collected;
    scene.add(m);
    starMeshes.push(m);
  }
}

async function loadAssets() {
  // 1. Load our rigged 3D Gari with fixed two-handed broom grip & sweeping!
  try {
    const gltf = await loader.loadAsync(`${ASSET_BASE}gari_rigged_game.glb`);
    const root = gltf.scene;
    const box = new THREE.Box3().setFromObject(root);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    const s = sz.y > 0.01 ? 2.02 / sz.y : 1.0;
    root.scale.setScalar(s);
    root.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(root);
    root.position.y -= b2.min.y;
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
      }
    });
    heroInner.clear();
    heroInner.add(root);
    mixer = new THREE.AnimationMixer(root);
    actions = {};
    for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
    playAnim('Idle', true);
    heroLoaded = true;
  } catch (e) {
    errors.push('hero:' + e);
  }

  // 2. Load shared manifest from ../remaster/assets/3d/manifest.json
  try {
    const manifest = await (await fetch(`${ASSET_BASE}manifest.json`)).json();

    if (manifest.env?.sunset_hdri) {
      try {
        const hdr = await rgbeLoader.loadAsync(`${ASSET_BASE}${manifest.env.sunset_hdri.replace(/^assets\/3d\//, '')}`);
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        const envRT = pmrem.fromEquirectangular(hdr);
        scene.environment = envRT.texture;
        scene.environmentIntensity = 0.76;
        hdr.dispose();
        hdriLoaded = true;
      } catch (e) { errors.push('hdri:' + e); }
    }

    const pbrEntries = Object.entries(manifest.pbr || {});
    await Promise.all(pbrEntries.map(async ([k, chs]) => {
      const set = {};
      for (const ch of ['diff', 'nor', 'rough']) {
        if (!chs[ch]) continue;
        try {
          const url = `${ASSET_BASE}${chs[ch].replace(/^assets\/3d\//, '')}`;
          const t = await texLoader.loadAsync(url);
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          if (ch === 'diff') t.colorSpace = THREE.SRGBColorSpace;
          set[ch] = t;
        } catch (_) {}
      }
      pbrSets[k] = set;
    }));

    const neededModels = [
      // Landmarks, clouds, enemies & composite trash
      'barreira_tower', 'q_cloud_1', 'q_cloud_2', 'q_cloud_3',
      'trash_cluster_1', 'trash_cluster_2', 'trash_cluster_3', 'trash_cluster_4', 'trash_cluster_5',
      'enemy_dustball', 'enemy_imp', 'enemy_smog',
      // 3DAssets.dev CC0 v2 pack — walls, bridge, cliffs, trash, trees, fountain, houses, cars, NPCs!
      'wall_terrace_mid', 'wall_terrace_steps', 'wall_brick_bay', 'wall_coastal_gate',
      'bridge_wood_real', 'fence_picket', 'fence_gate',
      'cliff_block', 'boulder_large', 'boulder_mossy', 'rock_pile',
      'trash_skip_loaded', 'trash_litter_bin', 'trash_park_bin', 'trash_bottle_bank',
      'trash_bag_trolley', 'trash_dumpster', 'trash_metal_can',
      'tree_palm_mature', 'tree_palm_leaning', 'tree_oak_mature', 'tree_apple',
      'bush_flowering_real', 'bush_round_real', 'flowers_red', 'flowers_yellow', 'grass_tuft', 'mushrooms',
      'fountain_plaza', 'house_cottage', 'house_post', 'market_awning', 'house_coastal',
      'park_bench_real', 'park_lamp_real', 'park_tower', 'park_slide',
      'car_city', 'car_pickup', 'rocket_gantry', 'rocket_blast_fence', 'npc_waving', 'npc_cleaner',
    ];
    await Promise.all(neededModels.map(async (k) => {
      const meta = manifest.models?.[k];
      if (!meta) return;
      try {
        const url = `${ASSET_BASE}${meta.path.replace(/^assets\/3d\//, '')}`;
        const g = await loader.loadAsync(url);
        models[k] = g.scene;
        loadedModels.push(k);
      } catch (_) {}
    }));
  } catch (e) {
    errors.push('manifest:' + e);
  }

  buildWorldMeshes();
}

// --- Camera Orbit via Pointer Drag ---
let dragging = false;
let lastPx = 0;
let lastPy = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 0 && uiState === 'PLAYING') {
    dragging = true;
    lastPx = e.clientX;
    lastPy = e.clientY;
  }
});
window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  camYaw -= (e.clientX - lastPx) * 0.007;
  camPitch = Math.max(0.08, Math.min(0.72, camPitch + (e.clientY - lastPy) * 0.0045));
  lastPx = e.clientX;
  lastPy = e.clientY;
});
window.addEventListener('pointerup', () => { dragging = false; });

function snapCameraBehind() {
  camYaw = player.yaw + Math.PI;
}

function toggleMute() {
  const m = audio.toggleMute();
  const btn = $('btn-mute');
  if (btn) btn.textContent = m ? '🔇' : '🔊';
}

function startGame() {
  audio.unlock();
  uiState = 'PLAYING';
  $('title-overlay').classList.add('is-hidden');
  $('victory-overlay').classList.add('is-hidden');
  $('help-overlay').classList.add('is-hidden');
  updateHud();
}

function restartGame() {
  world.trash.forEach((d) => { d.cleaned = false; d.pop = 0; });
  world.enemies.forEach((e) => { e.defeated = false; e.pop = 0; e.x = e.startX; e.y = e.startY; e.z = e.startZ; });
  world.redCoins.forEach((c) => { c.collected = false; });
  world.stars.forEach((s, i) => { s.collected = false; s.unlocked = (i === 0); });
  player.reset();
  camYaw = 0.0;
  camPitch = 0.28;
  startGame();
}

function updateHud() {
  $('star-val').textContent = `${player.starsCollected}/3`;
  $('red-val').textContent = `${player.redCoinsCollected}/8`;
  $('clean-val').textContent = `${player.getCleanPct()}%`;
  $('score-val').textContent = player.score;
  $('time-val').textContent = formatTime(player.elapsed);
  updatePowerWheel(player.hp, player.maxHp);
}

// --- Bind UI Buttons ---
$('btn-play').addEventListener('click', startGame);
$('btn-mute').addEventListener('click', toggleMute);
$('btn-cam').addEventListener('click', snapCameraBehind);
$('btn-restart').addEventListener('click', restartGame);
$('btn-help').addEventListener('click', () => $('help-overlay').classList.remove('is-hidden'));
$('btn-close-help').addEventListener('click', () => $('help-overlay').classList.add('is-hidden'));
$('btn-vic-continue').addEventListener('click', () => {
  $('victory-overlay').classList.add('is-hidden');
  uiState = 'PLAYING';
});
$('btn-vic-restart').addEventListener('click', restartGame);
$('fullscreen-button').addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) composer.setSize(w, h);
});

// --- Main Loop ---
let lastT = performance.now();
let accum = 0;
let clock = 0;
const FIXED = 1 / 60;

function tick(now) {
  const rawDt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  clock += rawDt;

  const inp = getInput();
  if (uiState === 'PLAYING') {
    if (inp.camLeft) camYaw += 2.0 * rawDt;
    if (inp.camRight) camYaw -= 2.0 * rawDt;
    accum += rawDt;
    while (accum >= FIXED) {
      player.step(FIXED, inp, camYaw);
      accum -= FIXED;
    }
    updateHud();
  } else if (uiState === 'TITLE') {
    camYaw = Math.sin(clock * 0.22) * 0.28;
  }

  // Update Hero visual transform & animation
  heroGroup.position.set(player.x, player.y, player.z);
  heroGroup.rotation.y = player.yaw + player.spinYawAdd;
  heroInner.rotation.x = player.flipAngle;
  heroGroup.visible = player.invuln > 0 ? Math.floor(player.invuln * 16) % 2 === 0 : true;
  playAnim(player.anim, false);
  if (mixer) mixer.update(rawDt);

  // Subtle golden sweeping dust while actively sweeping on ground!
  sweepDustTimer -= rawDt;
  if (uiState === 'PLAYING' && ((player.onGround && player.anim === 'AutoSweepRun') || player.autoSweepBurst > 0 || player.sweepTimer > 0) && sweepDustTimer <= 0) {
    const fx = Math.sin(player.yaw);
    const fz = Math.cos(player.yaw);
    emitBurst(player.x + fx * 1.15, player.y + 0.14, player.z + fz * 1.15, 2, 0xffe875, 2.2);
    sweepDustTimer = 0.10;
  }

  // Analytical Mario 64 Drop Shadow directly on surface below!
  const gInfo = world.getGroundAt(player.x, player.z, player.y + 0.35, 0.25);
  if (gInfo.y > -500) {
    const hAbove = Math.max(0, player.y - gInfo.y);
    blobShadow.visible = true;
    blobShadow.position.set(player.x, gInfo.y + 0.04, player.z);
    const sc = Math.max(0.35, 1.0 - hAbove * 0.055);
    blobShadow.scale.setScalar(sc);
    blobShadow.material.opacity = Math.max(0.14, 0.44 - hAbove * 0.025);
  } else {
    blobShadow.visible = false;
  }

  // Animate World Props & Collectibles
  trashMeshes.forEach((m, i) => {
    const d = world.trash[i];
    if (!d) return;
    if (d.cleaned) {
      const sc = Math.max(0, 1 - d.pop);
      m.scale.setScalar(sc);
      m.visible = sc > 0.02;
    } else {
      m.scale.setScalar(1 + Math.sin(clock * 3.6 + i) * 0.04);
      m.visible = true;
    }
  });
  enemyMeshes.forEach((m, i) => {
    const e = world.enemies[i];
    if (!e) return;
    if (e.defeated) {
      const sc = Math.max(0, 1 - e.pop);
      m.scale.setScalar(sc);
      m.rotation.y += rawDt * 14;
      m.visible = sc > 0.02;
    } else {
      m.position.set(e.x, e.y + (e.type === 'dustball' ? Math.abs(Math.sin(e.phase * 5)) * 0.18 : 0), e.z);
      m.rotation.y = e.patrolAxis === 'x' ? (e.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : (e.dir > 0 ? 0 : Math.PI);
      m.visible = true;
    }
  });
  redCoinMeshes.forEach((m, i) => {
    const c = world.redCoins[i];
    if (!c) return;
    m.visible = !c.collected;
    if (m.visible) {
      m.rotation.y = clock * 2.4 + i;
      m.position.y = c.y + Math.sin(clock * 3.2 + i) * 0.16;
    }
  });
  starMeshes.forEach((m, i) => {
    const st = world.stars[i];
    if (!st) return;
    m.visible = st.unlocked && !st.collected;
    if (m.visible) {
      m.rotation.y = clock * 1.9 + i;
      m.position.y = st.y + Math.sin(clock * 2.6 + i) * 0.25;
    }
  });
  padMeshes.forEach((m, i) => {
    m.scale.setScalar(1 + Math.sin(clock * 5.0 + i) * 0.05);
  });
  cloudMeshes.forEach((cl) => {
    cl.mesh.position.x = cl.baseX + Math.sin(clock * 0.18 * cl.speed) * 1.4;
  });

  // Particles & Shockwave Rings
  for (const p of particles) {
    if (!p.active) continue;
    p.age += rawDt;
    if (p.age >= p.life) { p.active = false; p.mesh.visible = false; continue; }
    p.vy -= 12.0 * rawDt;
    p.mesh.position.x += p.vx * rawDt;
    p.mesh.position.y += p.vy * rawDt;
    p.mesh.position.z += p.vz * rawDt;
    const s = 1 - p.age / p.life;
    p.mesh.scale.setScalar(s);
    p.mesh.material.opacity = s;
  }
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.age += rawDt;
    if (r.age >= r.life) { scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); rings.splice(i, 1); continue; }
    const t = r.age / r.life;
    r.mesh.scale.setScalar(0.5 + t * r.maxScale);
    r.mesh.material.opacity = (1 - t) * 0.85;
  }

  // Lakitu Spring-Follow Camera
  shake = Math.max(0, shake - rawDt * 2.4);
  const targetCamX = player.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const targetCamZ = player.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist;
  let targetCamY = player.y + Math.sin(camPitch) * camDist + 1.85;
  const camGround = world.getGroundAt(targetCamX, targetCamZ, 50, 0.2);
  if (camGround.y > -500) targetCamY = Math.max(targetCamY, camGround.y + 1.6);

  const lerpK = Math.min(1, rawDt * 7.5);
  camera.position.x += (targetCamX - camera.position.x) * lerpK;
  camera.position.y += (targetCamY - camera.position.y) * lerpK;
  camera.position.z += (targetCamZ - camera.position.z) * lerpK;
  const sx = (Math.random() - 0.5) * shake * 0.45;
  const sy = (Math.random() - 0.5) * shake * 0.45;
  camera.lookAt(player.x + sx, player.y + 1.75 + sy, player.z);

  // Follow directional shadow frustum cleanly around hero
  sun.position.set(player.x + 20, player.y + 32, player.z + 20);
  sun.target.position.set(player.x, player.y, player.z);

  if (composer) composer.render();
  else renderer.render(scene, camera);

  window.__VARREDOR_MUNDO3D__ = {
    uiState,
    ready: heroLoaded && hdriLoaded,
    heroLoaded,
    hdriLoaded,
    bloomActive,
    loadedModels,
    stars: player.starsCollected,
    redCoins: player.redCoinsCollected,
    cleanPct: player.getCleanPct(),
    score: player.score,
    hp: player.hp,
    anim: currentAnim,
    jumpChain: player.jumpChain,
    playerPos: { x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2) },
    camYaw: +camYaw.toFixed(3),
    errors,
    start: startGame,
    teleport: (x, y, z) => { player.x = x; player.y = y; player.z = z; player.vx = 0; player.vy = 0; player.vz = 0; },
  };

  requestAnimationFrame(tick);
}

(async function boot() {
  updateHud();
  await loadAssets();
  requestAnimationFrame(tick);
})();
