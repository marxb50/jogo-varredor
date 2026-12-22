/**
 * Three.js 2.5D Diorama Renderer for Faxineiro Acrobático — Remaster.
 * Loads rigged 3D Gari + Parnamirim sunset vista + Barreira do Inferno (CLBI) +
 * 3D enemies, dirt mounds, glowing neon-lime/gold broom slash ribbons & pooled particles.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { SCALE, toWorldX, toWorldY } from './levels.js';

const SKY_PALETTES = {
  sunset:   { top: 0x2462b8, mid: 0xffa65e, bot: 0xffe09a, sun: 0xfff3b8, fog: 0xffbe7d, light: 0xffe5b8 },
  golden:   { top: 0x1d4f9e, mid: 0xff8c42, bot: 0xffd166, sun: 0xffefa8, fog: 0xf7a86b, light: 0xffd599 },
  twilight: { top: 0x182b68, mid: 0xb0537a, bot: 0xffa463, sun: 0xffd28a, fog: 0x9b5a78, light: 0xffc49c },
};

export class Renderer25D {
  constructor(canvas) {
    this.canvas = canvas;
    this.errors = [];
    this.webglReady = false;
    this.heroLoaded = false;
    this.loadedModels = [];
    this.models = {};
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

    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.webglReady = true;
    } catch (e) {
      this.errors.push(String(e));
      return;
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.2, 220);
    this.camera.position.set(6, 4.4, 16.5);
    this.scene.add(this.levelGroup, this.sceneryGroup, this.entityGroup, this.heroGroup, this.fxGroup);

    this.setupLightsAndSky();
    this.setupContactShadow();
    this.setupParticlePool();
    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.loader = new GLTFLoader();
    this.texLoader = new THREE.TextureLoader();
    this.dirtMeshes = [];
    this.enemyMeshes = [];
    this.slashPool = [];
    this.clock = 0;
  }

  resize() {
    if (!this.webglReady) return;
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setupLightsAndSky() {
    // Gradient sunset sky dome
    const skyGeo = new THREE.SphereGeometry(140, 24, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x2462b8) },
        uMid: { value: new THREE.Color(0xffa65e) },
        uBot: { value: new THREE.Color(0xffe09a) },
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
          float h = clamp((normalize(vPos).y + 0.08) * 1.35, 0.0, 1.0);
          vec3 col = h < 0.35 ? mix(uBot, uMid, h / 0.35) : mix(uMid, uTop, (h - 0.35) / 0.65);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);

    // Radiant sunset sun disc
    this.sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(6.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff3b8, fog: false })
    );
    this.sunDisc.position.set(34, 18, -82);
    this.scene.add(this.sunDisc);

    // Atmospheric distance fog
    this.scene.fog = new THREE.Fog(0xffbe7d, 38, 125);

    // Hemisphere + directional key light with crisp shadows + cool rim light
    this.hemi = new THREE.HemisphereLight(0xffe8c8, 0x2f435a, 1.05);
    this.scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight(0xffe5b8, 2.1);
    this.sunLight.position.set(14, 22, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 16;
    this.sunLight.shadow.camera.bottom = -12;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x6ecbff, 0.72);
    this.rimLight.position.set(-12, 8, -14);
    this.scene.add(this.rimLight);
  }

  setupContactShadow() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(8,14,24,0.62)');
    grad.addColorStop(1, 'rgba(8,14,24,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    this.blobShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.78),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    this.blobShadow.rotation.x = -Math.PI * 0.5;
    this.blobShadow.position.y = 0.03;
    this.scene.add(this.blobShadow);
  }

  setupParticlePool() {
    this.particles = [];
    const geo = new THREE.IcosahedronGeometry(0.11, 0);
    const maxP = 140;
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
      p.vy = Math.sin(ang) * sp + 1.4;
      p.vz = (Math.random() - 0.5) * spreadZ * 2.0;
      p.age = 0;
      p.life = 0.28 + Math.random() * 0.36;
      p.scale = 0.65 + Math.random() * 1.1;
      p.col = colorHex;
      if (++spawned >= count) break;
    }
  }

  async loadAssets() {
    // Load rigged 3D Gari first!
    try {
      const gltf = await this.loader.loadAsync('assets/3d/gari_rigged_game.glb');
      const root = gltf.scene;
      // Auto-normalize height to ~2.05 world units, feet grounded at local Y=0
      const box = new THREE.Box3().setFromObject(root);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      const s = sz.y > 0.01 ? 2.05 / sz.y : 1.0;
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
      this.errors.push('hero: ' + e);
    }

    // Load manifest textures & world/enemy GLBs
    try {
      const resp = await fetch('assets/3d/manifest.json');
      const manifest = await resp.json();
      const texEntries = Object.entries(manifest.textures || {});
      await Promise.all(texEntries.map(async ([k, url]) => {
        try {
          const t = await this.texLoader.loadAsync(url);
          t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          this.textures[k] = t;
        } catch (e) { this.errors.push(`tex:${k}:${e}`); }
      }));

      const modEntries = Object.entries(manifest.models || {});
      await Promise.all(modEntries.map(async ([k, meta]) => {
        try {
          const g = await this.loader.loadAsync(meta.path);
          this.models[k] = g.scene;
          this.loadedModels.push(k);
        } catch (e) { this.errors.push(`mod:${k}:${e}`); }
      }));
    } catch (e) {
      this.errors.push('manifest: ' + e);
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
    action.reset();
    action.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
    action.clampWhenFinished = oneShot;
    action.fadeIn(immediate ? 0 : 0.09).play();
    if (prev && prev !== action) prev.fadeOut(immediate ? 0 : 0.09);
    this.currentAnim = name;
  }

  cloneModel(key, targetHeight = null) {
    const src = this.models[key];
    if (!src) return null;
    const clone = src.clone(true);
    clone.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    if (targetHeight) {
      const box = new THREE.Box3().setFromObject(clone);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      if (sz.y > 0.001) clone.scale.setScalar(targetHeight / sz.y);
      clone.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(clone);
      clone.position.y -= b2.min.y;
    }
    return clone;
  }

  buildStage(sim) {
    const stage = sim.stage;
    this.levelGroup.clear();
    this.sceneryGroup.clear();
    this.entityGroup.clear();
    this.dirtMeshes = [];
    this.enemyMeshes = [];

    // Apply sky palette
    const pal = SKY_PALETTES[stage.skyTheme] || SKY_PALETTES.sunset;
    this.skyMat.uniforms.uTop.value.setHex(pal.top);
    this.skyMat.uniforms.uMid.value.setHex(pal.mid);
    this.skyMat.uniforms.uBot.value.setHex(pal.bot);
    this.sunDisc.material.color.setHex(pal.sun);
    this.scene.fog.color.setHex(pal.fog);
    this.sunLight.color.setHex(pal.light);

    const makeTexMat = (key, color, rx = 1, ry = 1, rough = 0.85) => {
      const base = this.textures[key];
      let map = null;
      if (base) {
        map = base.clone();
        map.needsUpdate = true;
        map.repeat.set(rx, ry);
      }
      return new THREE.MeshStandardMaterial({ color, map, roughness: rough });
    };

    // --- ROADS, WALLS, CEILING BEAMS ---
    for (const b of stage.solids) {
      const w = b.w * SCALE;
      const h = b.h * SCALE;
      const cx = toWorldX(b.x + b.w * 0.5);
      const cy = toWorldY(b.y + b.h * 0.5);
      if (b.kind === 'road') {
        const road = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, 3.8),
          makeTexMat('cobblestone', 0x626b78, Math.max(1, w * 0.5), Math.max(1, h * 0.5), 0.82)
        );
        road.position.set(cx, cy, -0.3);
        road.receiveShadow = true;
        this.levelGroup.add(road);

        // Crisp asphalt top slab + yellow center stripe + green curb lip
        const top = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.08, 0.24, 3.96),
          new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.78 })
        );
        top.position.set(cx, toWorldY(b.y) - 0.12, -0.3);
        top.receiveShadow = true;
        this.levelGroup.add(top);

        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(w, 0.04, 0.18),
          new THREE.MeshStandardMaterial({ color: 0xffd438, emissive: 0x443300, roughness: 0.55 })
        );
        stripe.position.set(cx, toWorldY(b.y) + 0.015, 0.95);
        this.levelGroup.add(stripe);

        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.12, 0.16, 0.28),
          new THREE.MeshStandardMaterial({ color: 0x8eff1a, roughness: 0.58 })
        );
        curb.position.set(cx, toWorldY(b.y) - 0.08, 1.66);
        this.levelGroup.add(curb);
      } else if (b.kind === 'wall') {
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, 1.9),
          makeTexMat('brick', 0x265985, 1, Math.max(1, h * 0.55), 0.65)
        );
        wall.position.set(cx, cy, -0.15);
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.levelGroup.add(wall);

        const accent = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, h - 0.16, 2.02),
          new THREE.MeshStandardMaterial({ color: b.accent || 0x8eff1a, emissive: b.accent || 0x8eff1a, emissiveIntensity: 0.35 })
        );
        accent.position.set(toWorldX(b.x) + 0.02, cy, -0.15);
        this.levelGroup.add(accent);
      } else if (b.kind === 'ceiling') {
        const beam = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, 1.6),
          new THREE.MeshStandardMaterial({ color: 0x21354f, roughness: 0.52, metalness: 0.35 })
        );
        beam.position.set(cx, cy, -0.15);
        beam.castShadow = true;
        beam.receiveShadow = true;
        this.levelGroup.add(beam);

        const glow = new THREE.Mesh(
          new THREE.BoxGeometry(w - 0.2, 0.14, 1.72),
          new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 0.45 })
        );
        glow.position.set(cx, toWorldY(b.y + b.h) + 0.05, -0.15);
        this.levelGroup.add(glow);
      }
    }

    // --- SLOPES (boost ramps!) ---
    for (const sl of stage.slopes) {
      const x1 = toWorldX(sl.x1), y1 = toWorldY(sl.y1);
      const x2 = toWorldX(sl.x2), y2 = toWorldY(sl.y2);
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const ramp = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.42, 3.85),
        new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.72 })
      );
      ramp.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 0.18, -0.3);
      ramp.rotation.z = ang;
      ramp.receiveShadow = true;
      this.levelGroup.add(ramp);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.11, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xffd438, emissive: 0xffa800, emissiveIntensity: 0.35 })
      );
      trim.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5 + 0.02, 1.56);
      trim.rotation.z = ang;
      this.levelGroup.add(trim);
    }

    // --- ONE-WAY FLOATING PLATFORMS (sleek & recessed Z=-0.25) ---
    for (const pl of stage.platforms) {
      const w = pl.w * SCALE;
      const cx = toWorldX(pl.x + pl.w * 0.5);
      const topY = toWorldY(pl.y);
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.34, 1.25),
        makeTexMat('wood_planks', 0x99653a, Math.max(1, w * 0.6), 1, 0.72)
      );
      deck.position.set(cx, topY - 0.17, -0.25);
      deck.castShadow = true;
      deck.receiveShadow = true;
      this.levelGroup.add(deck);

      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.06, 0.12, 1.32),
        new THREE.MeshStandardMaterial({ color: 0x8eff1a, roughness: 0.45 })
      );
      lip.position.set(cx, topY - 0.04, -0.25);
      this.levelGroup.add(lip);
    }

    // --- PARNAMIRIM SCENERY + BARREIRA DO INFERNO HORIZON ---
    const stageW = stage.width * SCALE;
    // Ocean strip far back
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(stageW + 140, 28),
      new THREE.MeshStandardMaterial({ color: 0x1d7ca8, roughness: 0.25, metalness: 0.2, emissive: 0x0a2e44 })
    );
    ocean.rotation.x = -Math.PI * 0.5;
    ocean.position.set(stageW * 0.5, -3.5, -36);
    this.sceneryGroup.add(ocean);

    // Distant lush rolling hills
    for (let hx = -10; hx < stageW + 30; hx += 15) {
      const hMesh = new THREE.Mesh(
        new THREE.SphereGeometry(9 + (hx % 4), 14, 10),
        new THREE.MeshStandardMaterial({ color: hx % 30 < 15 ? 0x2d6e4e : 0x3b7d53, roughness: 0.92 })
      );
      hMesh.scale.set(1.6, 0.58, 0.85);
      hMesh.position.set(hx, -2.5, -24 - (hx % 5));
      this.sceneryGroup.add(hMesh);
    }

    // Iconic Barreira do Inferno (CLBI) rocket tower & white radar dome!
    const tower = this.cloneModel('barreira_tower', 13.5);
    if (tower) {
      tower.position.set(17.5, -1.2, -23);
      this.sceneryGroup.add(tower);
    }
    const tower2 = this.cloneModel('barreira_tower', 14.5);
    if (tower2) {
      tower2.position.set(stageW * 0.62, -1.2, -25);
      this.sceneryGroup.add(tower2);
    }

    // Midground promenade behind playable lane
    const prom = new THREE.Mesh(
      new THREE.BoxGeometry(stageW + 24, 0.5, 9),
      makeTexMat('cobblestone', 0x7b7f88, stageW * 0.25, 1, 0.88)
    );
    prom.position.set(stageW * 0.5, -1.6, -6.5);
    prom.receiveShadow = true;
    this.sceneryGroup.add(prom);

    // Colorful colonial houses, palms, streetlamps & bins
    const houseKeys = ['colonial_house_a', 'colonial_house_b', 'colonial_house_c'];
    let hIdx = 0;
    for (let x = 2; x < stageW + 10; x += 6.2) {
      const house = this.cloneModel(houseKeys[hIdx++ % 3], 4.6 + (hIdx % 2) * 0.55);
      if (house) {
        house.position.set(x, -1.35, -7.8 - (hIdx % 2) * 0.7);
        this.sceneryGroup.add(house);
      }
      if (hIdx % 2 === 0) {
        const palm = this.cloneModel('palm_tree', 5.8 + (hIdx % 3) * 0.6);
        if (palm) {
          palm.position.set(x + 2.8, -1.35, -4.1);
          this.sceneryGroup.add(palm);
        }
      } else {
        const lamp = this.cloneModel('street_lamp', 3.9);
        if (lamp) {
          lamp.position.set(x + 2.6, -1.35, -3.4);
          this.sceneryGroup.add(lamp);
        }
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

    // --- DIRT PILES ---
    for (const d of sim.dirt) {
      const wx = toWorldX(d.x);
      const wy = toWorldY(d.y);
      const mesh = this.cloneModel('dirt_pile', 0.62) || new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.45, 7),
        new THREE.MeshStandardMaterial({ color: 0x6b4b34 })
      );
      mesh.position.set(wx, wy, 0.05);
      if (d.surf === 'wall_left') {
        mesh.rotation.z = Math.PI * 0.5;
        mesh.position.x -= 0.05;
      } else if (d.surf === 'ceiling') {
        mesh.rotation.z = Math.PI;
        mesh.position.y += 0.05;
      } else if (d.surf === 'slope') {
        mesh.rotation.z = -d.ang;
      }
      // Glowing indicator ring so players read grime instantly
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.045, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0xffd438, transparent: true, opacity: 0.72 })
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 0.08;
      mesh.add(ring);
      this.entityGroup.add(mesh);
      this.dirtMeshes.push(mesh);
    }

    // --- ENEMIES ---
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
    const isHeavy = sl.kind === 'sweep3';
    const radius = isSuper ? 4.4 : (isHeavy ? 2.45 : (isSpin ? 1.65 : 1.75));
    const arc = (isSuper || isSpin) ? Math.PI * 2 : Math.PI * 1.15;
    const col = (isSuper || isHeavy) ? 0xffd438 : 0x8eff1a;
    const geo = new THREE.TorusGeometry(radius, isSuper ? 0.24 : 0.14, 6, 28, arc);
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(toWorldX(sl.x), toWorldY(sl.y), 0.45);
    if (isSpin || isSuper) {
      mesh.rotation.x = Math.PI * 0.44;
    } else {
      mesh.rotation.z = sl.dir > 0 ? -0.45 : Math.PI - 0.65;
      if (sl.kind === 'sweep2') mesh.rotation.z += 0.7;
    }
    this.fxGroup.add(mesh);
    return { mesh, sl };
  }

  render(dt, sim) {
    if (!this.webglReady) return;
    this.clock += dt;

    // Update Hero 3D Transform & Mixer
    const p = sim.player;
    const hx = toWorldX(p.x);
    const hy = toWorldY(p.y);
    const targetZ = p.underLowPlatform ? 0.62 : 0.0;
    this.heroGroup.position.x = hx;
    this.heroGroup.position.y = hy;
    this.heroGroup.position.z += (targetZ - this.heroGroup.position.z) * Math.min(1, dt * 12);

    // Rotation for facing, slopes, wall-run, ceiling-run
    const targetYaw = p.facing > 0 ? Math.PI * 0.36 : -Math.PI * 0.36;
    this.heroYaw += (targetYaw - this.heroYaw) * Math.min(1, dt * 14);
    this.heroGroup.rotation.y = this.heroYaw;
    if (p.ceilingCling || p.ceilingRun) {
      this.heroGroup.rotation.z = Math.PI;
    } else if (p.wallRun) {
      this.heroGroup.rotation.z = p.wallSide > 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
    } else if (p.onSlope) {
      this.heroGroup.rotation.z = -p.slopeAng * 0.55;
    } else {
      this.heroGroup.rotation.z *= Math.max(0, 1 - dt * 14);
    }

    // Invuln blink
    this.heroGroup.visible = p.invuln > 0 ? Math.floor(p.invuln * 18) % 2 === 0 : true;

    const anim = sim.mode === 'STAGE_CLEAR' ? 'Celebrate' : p.anim;
    this.playAnim(anim, false);
    if (this.mixer) this.mixer.update(dt);

    // Ground contact shadow
    this.blobShadow.position.set(hx, Math.max(-0.5, hy + 0.03), this.heroGroup.position.z);
    this.blobShadow.visible = !p.ceilingCling && !p.wallRun;

    // Update Dirt Piles
    sim.dirt.forEach((d, i) => {
      const m = this.dirtMeshes[i];
      if (!m) return;
      if (d.cleaned) {
        const sc = Math.max(0, 1 - d.pop);
        m.scale.setScalar(sc);
        m.visible = sc > 0.02;
      } else {
        m.scale.setScalar(1 + Math.sin(this.clock * 4 + i) * 0.05);
        m.visible = true;
      }
    });

    // Update Enemies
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
        if (e.type === 'dustball') {
          m.rotation.y = e.dir > 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
          m.rotation.z = Math.sin(e.phase * 7.5) * 0.16;
          m.position.y += Math.abs(Math.sin(e.phase * 6.0)) * 0.16;
        } else {
          m.rotation.y = e.dir > 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
          m.rotation.z = 0;
          m.position.y += Math.abs(Math.sin(e.phase * 5.2)) * (e.type === 'imp' ? 0.22 : 0.08);
        }
        m.visible = true;
      }
    });

    // Sync active broom slash ribbons
    const alive = new Set(sim.slashes);
    this.slashPool = this.slashPool.filter((entry) => {
      if (!alive.has(entry.sl)) {
        this.fxGroup.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        entry.mesh.material.dispose();
        return false;
      }
      const t = entry.sl.age / entry.sl.maxAge;
      entry.mesh.material.opacity = (1 - t) * 0.92;
      if (entry.sl.kind === 'spin' || entry.sl.kind === 'super') {
        entry.mesh.position.set(hx, hy + 0.95, 0.45);
        entry.mesh.rotation.z += dt * 18;
      } else {
        entry.mesh.position.set(toWorldX(entry.sl.x), toWorldY(entry.sl.y), 0.45);
      }
      entry.mesh.scale.setScalar(0.85 + t * 0.42);
      return true;
    });
    for (const sl of sim.slashes) {
      if (!this.slashPool.some((e) => e.sl === sl)) {
        this.slashPool.push(this.spawnSlashMesh(sl));
      }
    }

    // Update particle pool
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

    // Smooth cinematic 2.5D camera tracking player + velocity look-ahead + shake
    const camTargetX = hx + (p.vx * SCALE) * 0.35 + (p.facing * 1.4);
    const camTargetY = Math.max(2.6, hy + 2.55);
    const isPortrait = window.innerWidth < window.innerHeight;
    const camZ = isPortrait ? 20.5 : 15.8;
    this.camera.position.x += (camTargetX - this.camera.position.x) * Math.min(1, dt * 6.5);
    this.camera.position.y += (camTargetY - this.camera.position.y) * Math.min(1, dt * 5.0);
    this.camera.position.z = camZ;
    const sx = (Math.random() - 0.5) * sim.shake * 0.45;
    const sy = (Math.random() - 0.5) * sim.shake * 0.45;
    this.camera.lookAt(this.camera.position.x + sx, this.camera.position.y - 0.8 + sy, 0);

    // Keep sky, sun & directional shadows centered on camera
    this.skyDome.position.x = this.camera.position.x;
    this.sunDisc.position.x = this.camera.position.x + 26;
    this.sunLight.position.set(this.camera.position.x + 12, 22, 16);
    this.sunLight.target.position.set(this.camera.position.x, 0, 0);

    this.renderer.render(this.scene, this.camera);
  }

  getDebugInfo(sim) {
    return {
      webglReady: this.webglReady,
      heroLoaded: this.heroLoaded,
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
