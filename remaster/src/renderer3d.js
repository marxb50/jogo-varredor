/**
 * Nintendo Switch 2-Grade 2.5D WebGL Renderer for Faxineiro Acrobático — Remaster.
 * Features:
 *   - Real Poly Haven Sunset HDRI IBL (RGBELoader + PMREMGenerator)
 *   - Selective UnrealBloomPass + OutputPass via EffectComposer (with graceful fallback)
 *   - Real Poly Haven PBR texture sets (Diffuse + Normal + Roughness) on roads, sidewalks, brick, wood
 *   - Real downloaded CC0 Quaternius buildings, streetlights, traffic lights, palms, bushes, clouds
 *   - 5 varied composite 3D trash clusters (bags, crushed cans, PET/glass bottles, boxes, leaves)
 *   - Open steel-lattice Barreira do Inferno (CLBI) rocket gantry & geodesic radar dome
 *   - Tapered additive neon-lime/gold crescent broom-slash ribbons & ambient sun motes
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { RGBELoader } from '../vendor/three/RGBELoader.js';
import { EffectComposer } from '../vendor/three/EffectComposer.js';
import { RenderPass } from '../vendor/three/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/UnrealBloomPass.js';
import { OutputPass } from '../vendor/three/OutputPass.js';
import { SCALE, toWorldX, toWorldY } from './levels.js';

const FOG_COLORS = {
  sunset: 0xf4a56f,
  golden: 0xeea162,
  twilight: 0x8d5b7a,
};

function createCrescentGeometry(innerR = 0.72, outerR = 1.68, arc = Math.PI * 1.15, segs = 28) {
  const positions = [];
  const colors = [];
  const indices = [];
  const cLime = new THREE.Color(0x8eff1a);
  const cGold = new THREE.Color(0xffe14d);
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = u * arc;
    // Taper thickness smoothly at head and tail!
    const taper = Math.sin(u * Math.PI);
    const mid = (innerR + outerR) * 0.5;
    const half = ((outerR - innerR) * 0.5) * (0.18 + 0.82 * taper);
    const r0 = mid - half;
    const r1 = mid + half;
    const ca = Math.cos(a), sa = Math.sin(a);
    positions.push(ca * r0, sa * r0, 0, ca * r1, sa * r1, 0);
    const col = cLime.clone().lerp(cGold, u);
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
    if (i < segs) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

export class Renderer25D {
  constructor(canvas) {
    this.canvas = canvas;
    this.errors = [];
    this.webglReady = false;
    this.heroLoaded = false;
    this.hdriLoaded = false;
    this.bloomActive = false;
    this.loadedModels = [];
    this.models = {};
    this.pbrSets = {};
    this.textures = {};
    this.heroGroup = new THREE.Group();
    this.heroInner = new THREE.Group();
    this.heroGroup.add(this.heroInner);
    this.mixer = null;
    this.actions = {};
    this.currentAnim = '';
    this.heroYaw = Math.PI * 0.36;
    this.levelGroup = new THREE.Group();
    this.sceneryGroup = new THREE.Group();
    this.entityGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.clouds = [];
    this.lampLights = [];

    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.92;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.webglReady = true;
    } catch (e) {
      this.errors.push(String(e));
      return;
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x5280b8);
    this.scene.fog = new THREE.FogExp2(0xcfe4f5, 0.0065);
    this.camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.2, 240);
    this.camera.position.set(6, 4.4, 15.8);
    this.scene.add(this.levelGroup, this.sceneryGroup, this.entityGroup, this.heroGroup, this.fxGroup);

    this.setupLights();
    this.setupComposer();
    this.setupContactShadow();
    this.setupParticlePool();
    this.setupAmbientMotes();
    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.loader = new GLTFLoader();
    this.texLoader = new THREE.TextureLoader();
    this.rgbeLoader = new RGBELoader();
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.dirtMeshes = [];
    this.enemyMeshes = [];
    this.slashPool = [];
    this.clock = 0;
  }

  setupComposer() {
    try {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(320, window.innerWidth), Math.max(240, window.innerHeight)),
        0.15,  // crisp subtle Switch 2 bloom with rich color saturation
        0.48,
        0.90
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.bloomActive = true;
    } catch (e) {
      this.composer = null;
      this.bloomActive = false;
      this.errors.push('bloom_fallback:' + e);
    }
  }

  resize() {
    if (!this.webglReady) return;
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.resolution.set(w, h);
  }

  setupLights() {
    // Crisp vibrant tropical coastal sky dome (real HDRI drives IBL reflections cleanly without Venice buildings!)
    const skyGeo = new THREE.SphereGeometry(160, 28, 18);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x1f6fd9) },
        uMid: { value: new THREE.Color(0x74bdf2) },
        uBot: { value: new THREE.Color(0xffe1a6) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop, uMid, uBot;
        varying vec3 vPos;
        void main() {
          float h = clamp((normalize(vPos).y + 0.04) * 1.45, 0.0, 1.0);
          vec3 col = h < 0.32 ? mix(uBot, uMid, h / 0.32) : mix(uMid, uTop, (h - 0.32) / 0.68);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);

    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x485866, 0.96);
    this.scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff0cc, 2.55);
    this.sunLight.position.set(16, 22, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 16;
    this.sunLight.shadow.camera.bottom = -12;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.90);
    this.rimLight.position.set(-14, 10, -14);
    this.scene.add(this.rimLight);

    // 2 warm leapfrogging streetlight pools for golden street bounce
    for (let i = 0; i < 2; i++) {
      const pl = new THREE.PointLight(0xffcb7a, 3.8, 11, 1.5);
      pl.position.set(0, 3.2, -2.5);
      this.scene.add(pl);
      this.lampLights.push(pl);
    }
  }

  setupContactShadow() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(6,12,22,0.68)');
    grad.addColorStop(1, 'rgba(6,12,22,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    this.blobShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 0.82),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
    );
    this.blobShadow.rotation.x = -Math.PI * 0.5;
    this.scene.add(this.blobShadow);
  }

  setupParticlePool() {
    this.particles = [];
    const geo = new THREE.IcosahedronGeometry(0.10, 0);
    const maxP = 160;
    this.particleMesh = new THREE.InstancedMesh(
      geo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }),
      maxP
    );
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.dummy = new THREE.Object3D();
    this.tmpCol = new THREE.Color();
    for (let i = 0; i < maxP; i++) {
      this.particles.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.5, scale: 1, col: 0x8eff1a });
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.particleMesh.setColorAt(i, new THREE.Color(0x8eff1a));
    }
    this.fxGroup.add(this.particleMesh);
  }

  setupAmbientMotes() {
    const count = 90;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = Math.random() * 110 - 5;
      pos[i * 3 + 1] = Math.random() * 9 + 0.5;
      pos[i * 3 + 2] = (Math.random() - 0.35) * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.motes = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xfff3b8, size: 0.14, transparent: true, opacity: 0.65, depthWrite: false })
    );
    this.fxGroup.add(this.motes);
  }

  emitBurst(wx, wy, count = 12, colorHex = 0x8eff1a, speed = 4.2, spreadZ = 1.0) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.x = wx;
      p.y = wy;
      p.z = (Math.random() - 0.5) * 0.5;
      const ang = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.85) * speed;
      p.vx = Math.cos(ang) * sp;
      p.vy = Math.sin(ang) * sp + 1.5;
      p.vz = (Math.random() - 0.5) * spreadZ * 2.0;
      p.age = 0;
      p.life = 0.28 + Math.random() * 0.36;
      p.scale = 0.6 + Math.random() * 1.15;
      p.col = colorHex;
      if (++spawned >= count) break;
    }
  }

  async loadAssets() {
    // 1. Load rigged 3D Gari with hand-locked broom!
    try {
      const gltf = await this.loader.loadAsync('assets/3d/gari_rigged_game.glb');
      const root = gltf.scene;
      const box = new THREE.Box3().setFromObject(root);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      const s = sz.y > 0.01 ? 2.08 / sz.y : 1.0;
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
      this.heroInner.clear();
      this.heroInner.add(root);
      this.mixer = new THREE.AnimationMixer(root);
      this.actions = {};
      for (const clip of gltf.animations) {
        this.actions[clip.name] = this.mixer.clipAction(clip);
      }
      this.playAnim('Idle', true);
      this.heroLoaded = true;
    } catch (e) {
      this.errors.push('hero:' + e);
    }

    // 2. Load manifest (HDRI + PBR texture sets + 49+ GLBs)
    try {
      const manifest = await (await fetch('assets/3d/manifest.json')).json();

      // Real Poly Haven Sunset HDRI for true IBL reflections (clean sky dome provides backdrop!)
      if (manifest.env?.sunset_hdri) {
        try {
          const hdrTex = await this.rgbeLoader.loadAsync(manifest.env.sunset_hdri);
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          const envRT = this.pmrem.fromEquirectangular(hdrTex);
          this.scene.environment = envRT.texture;
          this.scene.environmentIntensity = 0.82;
          hdrTex.dispose();
          this.hdriLoaded = true;
        } catch (e) {
          this.errors.push('hdri:' + e);
        }
      }

      // Poly Haven PBR triples (diff + nor + rough)
      const pbrEntries = Object.entries(manifest.pbr || {});
      await Promise.all(pbrEntries.map(async ([key, paths]) => {
        const set = {};
        for (const ch of ['diff', 'nor', 'rough']) {
          if (!paths[ch]) continue;
          try {
            const t = await this.texLoader.loadAsync(paths[ch]);
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            if (ch === 'diff') t.colorSpace = THREE.SRGBColorSpace;
            set[ch] = t;
          } catch (e) { this.errors.push(`pbr:${key}.${ch}`); }
        }
        this.pbrSets[key] = set;
      }));

      // Fallback textures
      const texEntries = Object.entries(manifest.textures || {});
      await Promise.all(texEntries.map(async ([k, url]) => {
        try {
          const t = await this.texLoader.loadAsync(url);
          t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          this.textures[k] = t;
        } catch (_) {}
      }));

      // Load all GLB models cleanly in parallel
      const modEntries = Object.entries(manifest.models || {});
      await Promise.all(modEntries.map(async ([k, meta]) => {
        try {
          const g = await this.loader.loadAsync(meta.path);
          this.models[k] = g.scene;
          this.loadedModels.push(k);
        } catch (_) { /* optional model skipped gracefully */ }
      }));
    } catch (e) {
      this.errors.push('manifest:' + e);
    }
  }

  playAnim(name, immediate = false) {
    if (!this.mixer || !this.actions) return;
    let action = this.actions[name];
    if (!action) {
      const key = Object.keys(this.actions).find((k) => k.toLowerCase() === name.toLowerCase());
      action = key ? this.actions[key] : this.actions.Idle;
      if (key) name = key;
    }
    if (!action || this.currentAnim === name) return;
    const prev = this.actions[this.currentAnim];
    const oneShot = ['Sweep1', 'Sweep2', 'SweepHeavy', 'Jump'].includes(name);
    const isSweep = ['Sweep1', 'Sweep2', 'SweepHeavy'].includes(name);
    action.reset();
    action.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
    action.clampWhenFinished = oneShot;
    action.timeScale = isSweep ? 1.25 : (name === 'AutoSweepRun' ? 1.15 : 1.0);
    const fade = isSweep ? 0.05 : 0.08;
    action.fadeIn(immediate ? 0 : fade).play();
    if (prev && prev !== action) prev.fadeOut(immediate ? 0 : fade);
    this.currentAnim = name;
  }

  cloneModel(key, targetHeight = null, cast = true) {
    const src = this.models[key];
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
      clone.position.set(-ctr.x, -b2.min.y, -ctr.z);
    }
    return wrap;
  }

  makePBRMat(pbrKey, fallbackTexKey, colorHex, rx = 1, ry = 1, rough = 0.85, metal = 0.0) {
    const set = this.pbrSets[pbrKey];
    const rep = (tex) => {
      if (!tex) return null;
      const c = tex.clone();
      c.needsUpdate = true;
      c.repeat.set(rx, ry);
      return c;
    };
    if (set && set.diff) {
      return new THREE.MeshStandardMaterial({
        color: colorHex,
        map: rep(set.diff),
        normalMap: rep(set.nor),
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: rep(set.rough),
        roughness: rough,
        metalness: metal,
      });
    }
    return new THREE.MeshStandardMaterial({
      color: colorHex,
      map: rep(this.textures[fallbackTexKey]),
      roughness: rough,
      metalness: metal,
    });
  }

  buildStage(sim) {
    const stage = sim.stage;
    this.levelGroup.clear();
    this.sceneryGroup.clear();
    this.entityGroup.clear();
    this.dirtMeshes = [];
    this.enemyMeshes = [];
    this.clouds = [];

    // Vibrant sky palette with rich Switch 2 saturation (zero washed-out haze!)
    this.skyMat.uniforms.uTop.value.setHex(stage.skyTheme === 'twilight' ? 0x162b68 : 0x1b6fe0);
    this.skyMat.uniforms.uMid.value.setHex(stage.skyTheme === 'twilight' ? 0x9a4f7e : (stage.skyTheme === 'golden' ? 0xf7a25c : 0x62bcf5));
    this.skyMat.uniforms.uBot.value.setHex(stage.skyTheme === 'twilight' ? 0xffb47a : 0xffe6ad);
    this.scene.fog.color.setHex(stage.skyTheme === 'twilight' ? 0xb06e85 : (stage.skyTheme === 'golden' ? 0xeec196 : 0xbce0f7));
    this.scene.environmentIntensity = stage.skyTheme === 'twilight' ? 0.55 : 0.62;

    // --- PLAYABLE ROADS (Real Poly Haven Asphalt + Pavement + Red Brick!), WALLS & CEILINGS ---
    for (const b of stage.solids) {
      const w = b.w * SCALE;
      const h = b.h * SCALE;
      const cx = toWorldX(b.x + b.w * 0.5);
      const cy = toWorldY(b.y + b.h * 0.5);
      if (b.kind === 'road') {
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, 3.8),
          this.makePBRMat('brick', 'brick', 0xb68a78, Math.max(1, w * 0.5), Math.max(1, h * 0.45), 0.90)
        );
        wall.position.set(cx, cy - 0.14, -0.3);
        wall.receiveShadow = true;
        this.levelGroup.add(wall);

        const asphalt = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.1, 0.28, 3.95),
          this.makePBRMat('asphalt', 'cobblestone', 0xb0b6c0, Math.max(1, w * 0.45), 1.4, 0.72, 0.06)
        );
        asphalt.position.set(cx, toWorldY(b.y) - 0.14, -0.3);
        asphalt.receiveShadow = true;
        this.levelGroup.add(asphalt);

        // Raised stone sidewalk lip along back edge
        const sidewalk = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.12, 0.14, 1.35),
          this.makePBRMat('pavement', 'cobblestone', 0xdcd7cf, Math.max(1, w * 0.55), 0.6, 0.80)
        );
        sidewalk.position.set(cx, toWorldY(b.y) + 0.03, -1.72);
        sidewalk.receiveShadow = true;
        this.levelGroup.add(sidewalk);

        // Dashed glowing road stripe + clean lime curb edge
        for (let sx = -w * 0.45; sx < w * 0.45; sx += 2.2) {
          const dash = new THREE.Mesh(
            new THREE.BoxGeometry(1.15, 0.03, 0.14),
            new THREE.MeshStandardMaterial({ color: 0xffd438, emissive: 0x664800, roughness: 0.45 })
          );
          dash.position.set(cx + sx, toWorldY(b.y) + 0.012, 0.92);
          this.levelGroup.add(dash);
        }
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.16, 0.16, 0.24),
          new THREE.MeshStandardMaterial({ color: 0x8eff1a, roughness: 0.42 })
        );
        curb.position.set(cx, toWorldY(b.y) - 0.08, 1.66);
        this.levelGroup.add(curb);
      } else if (b.kind === 'wall') {
        const wMesh = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, 1.9),
          this.makePBRMat('brick', 'brick', 0x5c8fb8, 1, Math.max(1, h * 0.45), 0.72)
        );
        wMesh.position.set(cx, cy, -0.15);
        wMesh.castShadow = true;
        wMesh.receiveShadow = true;
        this.levelGroup.add(wMesh);

        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, h - 0.18, 2.02),
          new THREE.MeshStandardMaterial({ color: b.accent || 0x8eff1a, emissive: b.accent || 0x8eff1a, emissiveIntensity: 0.95 })
        );
        strip.position.set(toWorldX(b.x) + 0.02, cy, -0.15);
        this.levelGroup.add(strip);
      } else if (b.kind === 'ceiling') {
        const beam = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, 1.65),
          new THREE.MeshStandardMaterial({ color: 0x263850, roughness: 0.42, metalness: 0.58 })
        );
        beam.position.set(cx, cy, -0.15);
        beam.castShadow = true;
        beam.receiveShadow = true;
        this.levelGroup.add(beam);

        const glow = new THREE.Mesh(
          new THREE.BoxGeometry(w - 0.22, 0.14, 1.76),
          new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.15 })
        );
        glow.position.set(cx, toWorldY(b.y + b.h) + 0.05, -0.15);
        this.levelGroup.add(glow);
      }
    }

    // --- BOOST SLOPES (Poly Haven Wood/Asphalt + Chevron Arrows!) ---
    for (const sl of stage.slopes) {
      const x1 = toWorldX(sl.x1), y1 = toWorldY(sl.y1);
      const x2 = toWorldX(sl.x2), y2 = toWorldY(sl.y2);
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const ramp = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.42, 3.85),
        this.makePBRMat('asphalt', 'cobblestone', 0xa8aeb8, len * 0.4, 1.2, 0.68, 0.08)
      );
      ramp.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 0.18, -0.3);
      ramp.rotation.z = ang;
      ramp.receiveShadow = true;
      this.levelGroup.add(ramp);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.12, 0.24),
        new THREE.MeshStandardMaterial({ color: 0xffd438, emissive: 0xffa800, emissiveIntensity: 0.72 })
      );
      trim.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5 + 0.02, 1.56);
      trim.rotation.z = ang;
      this.levelGroup.add(trim);
    }

    // --- SLEEK ONE-WAY FLOATING PLATFORMS (Poly Haven Wood Planks + Lime Trim!) ---
    for (const pl of stage.platforms) {
      const w = pl.w * SCALE;
      const cx = toWorldX(pl.x + pl.w * 0.5);
      const topY = toWorldY(pl.y);
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.34, 1.28),
        this.makePBRMat('wood', 'wood_planks', 0xd8b48e, Math.max(1, w * 0.55), 1, 0.72)
      );
      deck.position.set(cx, topY - 0.17, -0.25);
      deck.castShadow = true;
      deck.receiveShadow = true;
      this.levelGroup.add(deck);

      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.08, 0.11, 1.35),
        new THREE.MeshStandardMaterial({ color: 0x8eff1a, emissive: 0x4ca600, emissiveIntensity: 0.45 })
      );
      lip.position.set(cx, topY - 0.04, -0.25);
      this.levelGroup.add(lip);
    }

    // --- RICH PARNAMIRIM + QUATERNIUS 3D DIORAMA SCENERY ---
    const stageW = stage.width * SCALE;

    // Shimmering coastal Atlantic ocean reflecting the HDRI sunset!
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(stageW + 160, 42),
      new THREE.MeshStandardMaterial({ color: 0x1e88b8, roughness: 0.14, metalness: 0.55 })
    );
    ocean.rotation.x = -Math.PI * 0.5;
    ocean.position.set(stageW * 0.5, -3.5, -42);
    this.sceneryGroup.add(ocean);

    // Sculpted drifting crisp white Nintendo Switch 2 clouds!
    const cloudKeys = ['q_cloud_1', 'q_cloud_2', 'q_cloud_3'].filter((k) => this.models[k]);
    const brightCloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdceeff, emissiveIntensity: 0.25, roughness: 0.72 });
    for (let cx = -12; cx < stageW + 30; cx += 11) {
      const ck = cloudKeys.length ? cloudKeys[Math.floor(Math.abs(cx)) % cloudKeys.length] : null;
      const cl = ck ? this.cloneModel(ck, 2.3 + (Math.abs(cx) % 3) * 0.6, false) : null;
      if (cl) {
        cl.traverse((o) => { if (o.isMesh) o.material = brightCloudMat; });
        cl.position.set(cx, 8.6 + (Math.abs(cx * 7) % 4), -22 - (Math.abs(cx) % 10));
        cl.userData.baseX = cx;
        cl.userData.speed = 0.25 + (Math.abs(cx) % 4) * 0.08;
        this.sceneryGroup.add(cl);
        this.clouds.push(cl);
      }
    }

    // Layered rolling coastal hills
    for (let hx = -14; hx < stageW + 40; hx += 14) {
      const hm = new THREE.Mesh(
        new THREE.SphereGeometry(10 + (hx % 4), 16, 12),
        new THREE.MeshStandardMaterial({ color: hx % 28 < 14 ? 0x2c6e4e : 0x3b8456, roughness: 0.88 })
      );
      hm.scale.set(1.65, 0.52, 0.85);
      hm.position.set(hx, -2.9, -26 - (hx % 6));
      this.sceneryGroup.add(hm);
    }

    // Upgraded Open-Lattice Barreira do Inferno (CLBI) rocket gantry & geodesic radome!
    for (const tx of [18.5, stageW * 0.60]) {
      const tower = this.cloneModel('barreira_tower', 14.5, false);
      if (tower) {
        tower.position.set(tx, -1.4, -22);
        this.sceneryGroup.add(tower);
      }
    }

    // Midground stone promenade aligned cleanly behind the sidewalk curb across all stages
    const lowestRoadPx = Math.max(520, ...stage.solids.filter((s) => s.kind === 'road').map((s) => s.y));
    const promTop = toWorldY(lowestRoadPx) - 0.06;
    const prom = new THREE.Mesh(
      new THREE.BoxGeometry(stageW + 30, 0.5, 11),
      this.makePBRMat('pavement', 'cobblestone', 0x9b9ba2, stageW * 0.28, 1.4, 0.82)
    );
    prom.position.set(stageW * 0.5, promTop - 0.25, -7.9);
    prom.receiveShadow = true;
    this.sceneryGroup.add(prom);

    // Upgraded CC0 3DAssets.dev + Parnamirim houses, walls, lush trees, cars & recycling props!
    const bldgPool = ['house_cottage', 'house_post', 'house_coastal', 'colonial_house_a', 'colonial_house_b', 'colonial_house_c'].filter((k) => this.models[k]);
    const treePool = ['tree_palm_mature', 'tree_palm_leaning', 'tree_oak_mature', 'tree_apple', 'palm_tree', 'leafy_tree'].filter((k) => this.models[k]);
    const bushPool = ['bush_flowering_real', 'bush_round_real', 'flowering_bush'].filter((k) => this.models[k]);
    const lampPool = ['park_lamp_real', 'q_lamp_single', 'q_lamp_double'].filter((k) => this.models[k]);
    const propPool = ['car_city', 'car_pickup', 'trash_dumpster', 'trash_litter_bin', 'trash_bag_trolley', 'park_bench_real'].filter((k) => this.models[k]);
    let idx = 0;
    for (let x = 1; x < stageW + 14; x += 6.2) {
      const bk = bldgPool[idx % bldgPool.length];
      const bh = 4.95 + (idx % 3) * 0.35;
      const bldg = this.cloneModel(bk, bh);
      if (bldg) {
        bldg.position.set(x, promTop, -8.2 - (idx % 2) * 0.9);
        this.sceneryGroup.add(bldg);
      }

      // Lush tropical palms & stylized canopy trees
      const tk = treePool[idx % treePool.length];
      const tree = this.cloneModel(tk, 5.4 + (idx % 3) * 0.7);
      if (tree) {
        tree.position.set(x + 2.9, promTop, -4.3 - (idx % 2) * 0.5);
        this.sceneryGroup.add(tree);
      }
      const bsk = bushPool[idx % bushPool.length];
      const bush = this.cloneModel(bsk, 1.2);
      if (bush) {
        bush.position.set(x + 1.4, promTop, -3.4);
        this.sceneryGroup.add(bush);
      }

      // Street furniture: cars, recycling dumpsters, brick walls, lamps & benches
      if (propPool.length > 0 && idx % 3 === 0) {
        const pk = propPool[Math.floor(idx / 3) % propPool.length];
        const isCar = pk.startsWith('car_');
        const pm = this.cloneModel(pk, isCar ? 2.05 : (pk.includes('dumpster') ? 1.55 : 1.15));
        if (pm) {
          pm.position.set(x + 0.5, promTop, isCar ? -4.8 : -3.8);
          if (isCar) pm.rotation.y = Math.PI * 0.5;
          this.sceneryGroup.add(pm);
        }
      }

      // Streetlamps, traffic lights, benches, recycle bins & road signs
      if (idx % 2 === 0) {
        const lamp = this.cloneModel(lampPool[idx % lampPool.length], 4.2);
        if (lamp) {
          lamp.position.set(x + 2.5, promTop, -2.9);
          this.sceneryGroup.add(lamp);
          // Warm blooming bulb halo
          const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 10, 8),
            new THREE.MeshBasicMaterial({ color: 0xffe49e })
          );
          bulb.position.set(x + 2.5, promTop + 4.05, -2.9);
          this.sceneryGroup.add(bulb);
        }
      } else if (this.models.q_traffic_light) {
        const tl = this.cloneModel('q_traffic_light', 4.0);
        tl.position.set(x + 2.4, promTop, -2.9);
        this.sceneryGroup.add(tl);
      }

      if (idx % 3 === 1 && this.models.recycle_bin) {
        const bin = this.cloneModel('recycle_bin', 1.05);
        bin.position.set(x + 0.6, promTop, -3.0);
        this.sceneryGroup.add(bin);
      }
      if (idx % 4 === 2 && this.models.q_sign_stop) {
        const sg = this.cloneModel('q_sign_stop', 2.6);
        sg.position.set(x - 1.2, promTop, -2.6);
        this.sceneryGroup.add(sg);
      }
      idx++;
    }

    // Subtle foreground parallax framing (bottom palms & rocks far enough to never block player!)
    for (let fx = 8; fx < stageW + 6; fx += 19) {
      const rock = this.cloneModel('q_rock_1', 0.85, false);
      if (rock) {
        rock.position.set(fx, -1.9, 3.6);
        this.sceneryGroup.add(rock);
      }
    }

    // --- GOAL PORTAL ('Ponto Limpo') ---
    const gx = toWorldX(stage.goal.x);
    const gy = toWorldY(stage.goal.y);
    const portal = this.cloneModel('goal_portal', 5.2) || new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 4.4, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x8eff1a, emissive: 0x4ca600 })
    );
    portal.position.set(gx, gy, -0.2);
    this.entityGroup.add(portal);

    // --- 5 VARIED REAL 3D TRASH CLUSTERS ---
    const clusterKeys = ['trash_cluster_1', 'trash_cluster_2', 'trash_cluster_3', 'trash_cluster_4', 'trash_cluster_5'];
    for (const d of sim.dirt) {
      const wx = toWorldX(d.x);
      const wy = toWorldY(d.y);
      const ck = clusterKeys[d.variant % clusterKeys.length];
      const mesh = this.cloneModel(ck, 0.78) || this.cloneModel('dirt_pile', 0.65) || new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.45, 7),
        new THREE.MeshStandardMaterial({ color: 0x6b4b34 })
      );
      mesh.position.set(wx, wy, 0.08);
      if (d.surf === 'wall_left') {
        mesh.rotation.z = Math.PI * 0.5;
        mesh.position.x -= 0.05;
      } else if (d.surf === 'ceiling') {
        mesh.rotation.z = Math.PI;
        mesh.position.y += 0.05;
      } else if (d.surf === 'slope') {
        mesh.rotation.z = -d.ang;
      }
      // Subtle neon-gold ground halo ring so sweepables pop cleanly!
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.04, 8, 22),
        new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.72 })
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 0.06;
      mesh.add(ring);
      this.entityGroup.add(mesh);
      this.dirtMeshes.push(mesh);
    }

    // --- 3D ENEMIES ---
    for (const e of sim.enemies) {
      const key = e.type === 'imp' ? 'enemy_imp' : (e.type === 'smog' ? 'enemy_smog' : 'enemy_dustball');
      const h = e.type === 'imp' ? 1.55 : 1.18;
      const mesh = this.cloneModel(key, h) || new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x6b4b34 })
      );
      mesh.position.set(toWorldX(e.x), toWorldY(e.y), 0.08);
      this.entityGroup.add(mesh);
      this.enemyMeshes.push(mesh);
    }
  }

  spawnSlashMesh(sl) {
    const isSuper = sl.kind === 'super';
    const isSpin = sl.kind === 'spin';
    const isAuto = sl.kind === 'auto';
    const isHeavy = sl.kind === 'sweep3';
    const r0 = isSuper ? 2.6 : (isSpin ? 1.1 : (isAuto ? 0.55 : 0.75));
    const r1 = isSuper ? 4.4 : (isHeavy ? 2.55 : (isSpin ? 2.05 : (isAuto ? 1.48 : 1.90)));
    const arc = (isSuper || isSpin) ? Math.PI * 1.9 : Math.PI * 1.15;
    const geo = createCrescentGeometry(r0, r1, arc, 28);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: isAuto ? 0.78 : 0.96,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(toWorldX(sl.x), toWorldY(sl.y), 0.55);
    if (isSpin || isSuper) {
      mesh.rotation.x = Math.PI * 0.44;
    } else {
      mesh.rotation.z = sl.dir > 0 ? -0.6 : Math.PI - 0.6;
      if (sl.kind === 'sweep2') mesh.rotation.z += 0.7;
    }
    this.fxGroup.add(mesh);
    return { mesh, sl };
  }

  projectToScreen(wx, wy) {
    const v = new THREE.Vector3(wx, wy, 0.2).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  render(dt, sim) {
    if (!this.webglReady) return;
    this.clock += dt;

    // Hero transform & animation
    const p = sim.player;
    const hx = toWorldX(p.x);
    const hy = toWorldY(p.y);
    const targetZ = p.underLowPlatform ? 0.65 : 0.0;
    this.heroGroup.position.x = hx;
    this.heroGroup.position.y = hy;
    this.heroGroup.position.z += (targetZ - this.heroGroup.position.z) * Math.min(1, dt * 12);

    const targetYaw = p.facing > 0 ? Math.PI * 0.36 : -Math.PI * 0.36;
    this.heroYaw += (targetYaw - this.heroYaw) * Math.min(1, dt * 14);
    this.heroGroup.rotation.y = this.heroYaw;
    if (p.ceilingCling || p.ceilingRun) this.heroGroup.rotation.z = Math.PI;
    else if (p.wallRun) this.heroGroup.rotation.z = p.wallSide > 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
    else if (p.onSlope) this.heroGroup.rotation.z = -p.slopeAng * 0.55;
    else this.heroGroup.rotation.z *= Math.max(0, 1 - dt * 14);

    this.heroGroup.visible = p.invuln > 0 ? Math.floor(p.invuln * 18) % 2 === 0 : true;
    this.playAnim(sim.mode === 'STAGE_CLEAR' ? 'Celebrate' : p.anim, false);
    if (this.mixer) this.mixer.update(dt);

    // Subtle golden broom-bristle dust/sparkles along the asphalt during active sweeps!
    this.sweepDustTimer = (this.sweepDustTimer || 0) - dt;
    const activelySweeping = sim.mode === 'PLAYING' && (
      (p.onGround && p.anim === 'AutoSweepRun') || p.autoSweepBurst > 0 || p.sweepTimer > 0
    );
    if (activelySweeping && this.sweepDustTimer <= 0) {
      const burst = p.sweepTimer > 0 || p.autoSweepBurst > 0;
      this.emitBurst(hx + p.facing * 1.12, hy + 0.14, burst ? 4 : 2, burst ? 0xffe04a : 0xfff0a0, burst ? 2.6 : 1.5, 0.35);
      this.sweepDustTimer = burst ? 0.055 : 0.12;
    }

    // Contact shadow
    this.blobShadow.position.set(hx, Math.max(-0.5, hy + 0.03), this.heroGroup.position.z);
    this.blobShadow.visible = !p.ceilingCling && !p.wallRun;

    // Drift sculpted clouds gently
    for (const cl of this.clouds) {
      cl.position.x = cl.userData.baseX + Math.sin(this.clock * 0.12 * cl.userData.speed) * 2.2;
    }
    if (this.motes) this.motes.position.y = Math.sin(this.clock * 0.4) * 0.35;

    // Update trash clusters
    sim.dirt.forEach((d, i) => {
      const m = this.dirtMeshes[i];
      if (!m) return;
      if (d.cleaned) {
        const sc = Math.max(0, 1 - d.pop);
        m.scale.setScalar(sc);
        m.visible = sc > 0.02;
      } else {
        m.scale.setScalar(1 + Math.sin(this.clock * 3.8 + i) * 0.04);
        m.visible = true;
      }
    });

    // Update enemies (upright YXZ rotation!)
    sim.enemies.forEach((e, i) => {
      const m = this.enemyMeshes[i];
      if (!m) return;
      if (e.defeated) {
        const sc = Math.max(0, 1 - e.pop);
        m.scale.setScalar(sc);
        m.rotation.y += dt * 14;
        m.visible = sc > 0.02;
      } else {
        m.position.set(toWorldX(e.x), toWorldY(e.y), 0.08);
        m.rotation.order = 'YXZ';
        m.rotation.y = e.dir > 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
        if (e.type === 'dustball') {
          m.rotation.z = Math.sin(e.phase * 7.5) * 0.14;
          m.position.y += Math.abs(Math.sin(e.phase * 6.0)) * 0.16;
        } else {
          m.rotation.z = 0;
          m.position.y += Math.abs(Math.sin(e.phase * 5.2)) * (e.type === 'imp' ? 0.22 : 0.08);
        }
        m.visible = true;
      }
    });

    // Update tapered crescent broom slash ribbons
    const alive = new Set(sim.slashes);
    this.slashPool = this.slashPool.filter((entry) => {
      if (!alive.has(entry.sl)) {
        this.fxGroup.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        entry.mesh.material.dispose();
        return false;
      }
      const t = entry.sl.age / entry.sl.maxAge;
      entry.mesh.material.opacity = (1 - t) * (entry.sl.kind === 'auto' ? 0.78 : 0.96);
      if (entry.sl.kind === 'spin' || entry.sl.kind === 'super') {
        entry.mesh.position.set(hx, hy + 0.95, 0.55);
        entry.mesh.rotation.z += dt * 20;
      } else {
        entry.mesh.position.set(toWorldX(entry.sl.x), toWorldY(entry.sl.y), 0.55);
        entry.mesh.rotation.z += (entry.sl.dir > 0 ? -1 : 1) * dt * 4.5;
      }
      entry.mesh.scale.setScalar(0.88 + t * 0.38);
      return true;
    });
    for (const sl of sim.slashes) {
      if (!this.slashPool.some((e) => e.sl === sl)) {
        this.slashPool.push(this.spawnSlashMesh(sl));
      }
    }

    // Update pooled particles
    let dirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      dirty = true;
      pt.age += dt;
      if (pt.age >= pt.life) {
        pt.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      pt.vy -= 9.5 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      const sc = pt.scale * (1 - pt.age / pt.life);
      this.dummy.position.set(pt.x, pt.y, pt.z);
      this.dummy.rotation.set(pt.age * 5, pt.age * 4, 0);
      this.dummy.scale.setScalar(Math.max(0.01, sc));
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.tmpCol.setHex(pt.col);
      this.particleMesh.setColorAt(i, this.tmpCol);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Camera follow
    const camTargetX = hx + (p.vx * SCALE) * 0.34 + (p.facing * 1.45);
    const camTargetY = Math.max(2.6, hy + 2.55);
    const isPortrait = window.innerWidth < window.innerHeight;
    this.camera.position.x += (camTargetX - this.camera.position.x) * Math.min(1, dt * 6.5);
    this.camera.position.y += (camTargetY - this.camera.position.y) * Math.min(1, dt * 5.0);
    this.camera.position.z = isPortrait ? 20.8 : 15.6;
    const sx = (Math.random() - 0.5) * sim.shake * 0.42;
    const sy = (Math.random() - 0.5) * sim.shake * 0.42;
    this.camera.lookAt(this.camera.position.x + sx, this.camera.position.y - 0.8 + sy, 0);

    // Move sky dome, shadows + leapfrogging streetlight point lights
    if (this.skyDome) this.skyDome.position.x = this.camera.position.x;
    this.sunLight.position.set(this.camera.position.x + 14, 21, 14);
    this.sunLight.target.position.set(this.camera.position.x, 0, 0);
    if (this.lampLights.length >= 2) {
      const snap = Math.floor(this.camera.position.x / 13.2) * 13.2;
      this.lampLights[0].position.set(snap + 3.5, 3.0, -2.5);
      this.lampLights[1].position.set(snap + 16.7, 3.0, -2.5);
    }

    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  getDebugInfo(sim) {
    return {
      webglReady: this.webglReady,
      heroLoaded: this.heroLoaded,
      hdriLoaded: this.hdriLoaded,
      bloomActive: this.bloomActive,
      animName: this.currentAnim,
      availableAnims: Object.keys(this.actions || {}),
      loadedModels: this.loadedModels,
      stageIndex: sim.stage.id,
      cleanlinessPct: sim.getCleanPct(),
      combo: sim.combo,
      superCharge: sim.superCharge,
      score: sim.score,
      mode: sim.mode,
      playerPos: { x: Math.round(sim.player.x), y: Math.round(sim.player.y), z: +this.heroGroup.position.z.toFixed(2) },
      errors: this.errors,
    };
  }
}
