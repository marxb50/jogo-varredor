/** Analytical Mario 64-style open-world definition for "Colina da Barreira 64".
 *
 * Uses exact disc, axis-aligned box, and oriented inclined ramp colliders so:
 *   - ZERO mesh fall-throughs
 *   - Buttery-smooth climbing up the Spiral Mountain ("Morro da Barreira")
 *   - Accurate drop-shadow height projection directly below the player
 */

export function createWorldData() {
  const discs = [
    // Main sunlit Parnamirim island plateau
    { id: 'island', x: 0, z: 0, r: 42, y: 0, minY: -8, mat: 'grass', edgeMat: 'brick' },
    // Central cobblestone plaza decal disc (just above grass)
    { id: 'plaza', x: 0, z: 4, r: 15.5, y: 0.04, minY: -0.5, visualOnly: true, mat: 'pavement' },
    // Central fountain pedestal & inner spire (Star #2 spawns here!)
    { id: 'fountain_base', x: 0, z: -2, r: 3.4, y: 1.15, minY: -0.2, mat: 'stone', edgeMat: 'royal' },
    { id: 'fountain_core', x: 0, z: -2, r: 1.15, y: 2.55, minY: 1.0, mat: 'stone', edgeMat: 'lime' },

    // Spiral Mountain ("Morro da Barreira") terraced tiers centered at (0, -20)
    { id: 'mtn_t1', x: 0, z: -20, r: 15.0, y: 2.4, minY: -0.5, mat: 'grass', edgeMat: 'brick' },
    { id: 'mtn_t2', x: 0, z: -20, r: 12.2, y: 5.0, minY: 2.0, mat: 'grass', edgeMat: 'stone' },
    { id: 'mtn_t3', x: 0, z: -20, r: 9.8, y: 7.6, minY: 4.5, mat: 'grass', edgeMat: 'brick' },
    { id: 'mtn_t4', x: 0, z: -20, r: 8.6, y: 10.4, minY: 7.0, mat: 'grass', edgeMat: 'brick' },
    { id: 'mtn_summit', x: 0, z: -20, r: 8.0, y: 13.5, minY: 9.8, mat: 'pavement', edgeMat: 'stone' },

    // East Recycling Park terrace
    { id: 'east_island', x: 30, z: 6, r: 8.5, y: 1.4, minY: -0.5, mat: 'grass', edgeMat: 'brick' },

    // West Sky-Cloud Island ("Ilha das Nuvens 64")
    { id: 'sky_mid', x: -22, z: -1, r: 4.0, y: 5.2, minY: 4.2, mat: 'wood', edgeMat: 'lime' },
    { id: 'sky_island', x: -20, z: -10, r: 6.8, y: 10.5, minY: 9.2, mat: 'grass', edgeMat: 'lime' },
  ];

  // Solid boxes (houses with climbable roofs, bridges, steps)
  const boxes = [
    // East wooden palm bridge
    { id: 'east_bridge', x: 18.5, z: 6.0, w: 12.5, d: 4.4, yTop: 1.25, yBot: 0.4, mat: 'wood' },
    // West stepped crates leading onto West colonial roof
    { id: 'west_step1', x: -13.0, z: 12.0, w: 3.0, d: 3.0, yTop: 1.8, yBot: 0.0, mat: 'wood' },
    { id: 'west_step2', x: -15.8, z: 10.0, w: 3.0, d: 3.0, yTop: 3.2, yBot: 0.0, mat: 'wood' },
    // West colonial house roof platforms (solid walls + climbable flat roof!)
    { id: 'house_w1', x: -20.5, z: 11.5, w: 7.2, d: 6.2, yTop: 4.4, yBot: 0.0, mat: 'roof_yellow', isHouse: 'colonial_house_a', yaw: Math.PI * 0.5 },
    { id: 'house_w2', x: -20.5, z: 20.0, w: 7.2, d: 6.2, yTop: 4.4, yBot: 0.0, mat: 'roof_blue', isHouse: 'colonial_house_b', yaw: Math.PI * 0.5 },
    // East colonial house roof platforms
    { id: 'house_e1', x: 19.5, z: 17.5, w: 7.2, d: 6.2, yTop: 4.4, yBot: 0.0, mat: 'roof_coral', isHouse: 'colonial_house_c', yaw: -Math.PI * 0.5 },
    { id: 'east_step1', x: 13.5, z: 17.5, w: 2.8, d: 2.8, yTop: 2.1, yBot: 0.0, mat: 'wood' },
    // Sky-Island floating bridge crossing to upper Spiral Mountain
    { id: 'sky_bridge_1', x: -12.8, z: -14.8, w: 5.5, d: 3.2, yTop: 10.45, yBot: 9.75, mat: 'wood' },
    // East-side terrace step up to bridge
    { id: 'east_entry', x: 11.2, z: 6.0, w: 3.2, d: 4.4, yTop: 0.65, yBot: 0.0, mat: 'stone' },
  ];

  // Continuous walkable inclined ramps spiraling up "Morro da Barreira" (center 0, -20)
  // Helper: define ramp from start (sx, sy, sz) to end (ex, ey, ez) with half-width hw
  const makeRamp = (id, sx, sy, sz, ex, ey, ez, width = 4.6, mat = 'asphalt') => {
    const dx = ex - sx;
    const dz = ez - sz;
    const len = Math.hypot(dx, dz);
    return {
      id,
      sx, sy, sz,
      ex, ey, ez,
      ux: dx / len,
      uz: dz / len,
      len,
      halfW: width * 0.5,
      mat,
    };
  };

  const ramps = [
    // South Plaza up to Tier 1 (front visible ramp!)
    makeRamp('r_t1', -6.0, 0.0, -3.2, -13.2, 2.45, -13.2, 4.8, 'asphalt'),
    // West flank up to Tier 2
    makeRamp('r_t2', -12.6, 2.4, -14.5, -10.8, 5.05, -26.5, 4.6, 'asphalt'),
    // North flank up to Tier 3
    makeRamp('r_t3', -9.2, 5.0, -27.2, 6.2, 7.65, -28.0, 4.6, 'asphalt'),
    // East flank up to Tier 4
    makeRamp('r_t4', 7.4, 7.6, -26.2, 8.8, 10.45, -14.5, 4.6, 'asphalt'),
    // Front ridge final sprint to Summit Launchpad!
    makeRamp('r_t5', 5.8, 10.4, -13.0, -1.0, 13.52, -13.8, 4.4, 'asphalt'),
    // Short step ramp from Plaza up to West step crate shortcut
    makeRamp('r_east_park', 10.0, 0.0, 6.0, 13.3, 1.24, 6.0, 4.2, 'wood'),
  ];

  // Glowing emerald/gold Jump Pads (juicy Mario 64 bounce shortcuts!)
  const jumpPads = [
    { id: 'pad_west_1', x: -22.0, y: 0.05, z: 5.0, r: 1.5, vy: 18.5 },
    { id: 'pad_west_2', x: -22.0, y: 5.25, z: -1.0, r: 1.4, vy: 19.2 },
    { id: 'pad_east',   x: 30.0,  y: 1.45, z: 1.2, r: 1.5, vy: 21.0 },
  ];

  // 18 Composite 3D Trash Clusters
  const trash = [
    // Opening Plaza (first reward immediately visible on spawn!)
    { x: 0.0,   y: 0.05, z: 13.2, variant: 0 },
    { x: -4.2,  y: 0.05, z: 9.5,  variant: 1 },
    { x: 4.5,   y: 0.05, z: 9.8,  variant: 2 },
    { x: -6.8,  y: 0.05, z: 2.2,  variant: 3 },
    { x: 6.5,   y: 0.05, z: 2.0,  variant: 4 },
    { x: 0.0,   y: 0.05, z: 4.2,  variant: 0 },
    // West Colonial Houses & Rooftop
    { x: -13.5, y: 0.05, z: 18.0, variant: 1 },
    { x: -20.5, y: 4.45, z: 11.5, variant: 2 },
    // East Bridge & Recycling Park
    { x: 18.5,  y: 1.30, z: 6.0,  variant: 3 },
    { x: 28.0,  y: 1.45, z: 8.5,  variant: 4 },
    { x: 32.5,  y: 1.45, z: 5.0,  variant: 0 },
    // West Sky-Cloud Island
    { x: -22.0, y: 10.55, z: -8.5, variant: 1 },
    { x: -18.0, y: 10.55, z: -11.5, variant: 2 },
    // Spiral Mountain ("Morro da Barreira") Tiers & Summit
    { x: -9.8,  y: 1.25, z: -8.5,  variant: 3 },
    { x: -11.6, y: 3.75, z: -20.5, variant: 4 },
    { x: -2.0,  y: 6.35, z: -27.8, variant: 0 },
    { x: 8.2,   y: 9.10, z: -20.5, variant: 1 },
    { x: 2.2,   y: 13.55, z: -17.0, variant: 2 },
  ].map((d, i) => ({ ...d, id: i, cleaned: false, pop: 0 }));

  // 6 Roaming 3D Enemies
  const enemies = [
    { type: 'dustball', x: -7.5, y: 0.05, z: 6.5,   patrolAxis: 'x', patrol: 4.5, speed: 2.6 },
    { type: 'imp',      x: 8.0,  y: 0.05, z: 6.8,   patrolAxis: 'z', patrol: 4.0, speed: 2.8 },
    { type: 'smog',     x: 0.0,  y: 1.9,  z: 2.0,   patrolAxis: 'x', patrol: 5.2, speed: 3.2, bob: 0.45 },
    { type: 'dustball', x: 30.0, y: 1.45, z: 7.5,   patrolAxis: 'x', patrol: 3.5, speed: 3.0 },
    { type: 'imp',      x: -19.5,y: 10.55,z: -10.5, patrolAxis: 'x', patrol: 3.2, speed: 2.4 },
    { type: 'smog',     x: 0.0,  y: 14.9, z: -16.2, patrolAxis: 'x', patrol: 3.5, speed: 3.0, bob: 0.4 },
  ].map((e, i) => ({
    ...e,
    id: i,
    startX: e.x,
    startY: e.y,
    startZ: e.z,
    dir: i % 2 === 0 ? 1 : -1,
    phase: i * 1.15,
    defeated: false,
    pop: 0,
  }));

  // 8 Spinning Glossy Red Coins ("Selos Vermelhos") — unlocks Power Star #2!
  const redCoins = [
    { x: 0.0,   y: 2.1,  z: -2.0,  label: 'Fonte da Praça' },
    { x: -20.5, y: 5.6,  z: 11.5,  label: 'Telhado Colonial' },
    { x: 18.5,  y: 2.5,  z: 6.0,   label: 'Ponte Leste' },
    { x: 33.2,  y: 2.6,  z: 9.2,   label: 'Parque Reciclagem' },
    { x: -20.2, y: 11.8, z: -9.8,  label: 'Ilha das Nuvens' },
    { x: -11.5, y: 4.5,  z: -19.5, label: 'Curva Oeste do Morro' },
    { x: 7.8,   y: 9.8,  z: -20.2, label: 'Curva Leste do Morro' },
    { x: -4.2,  y: 14.7, z: -16.5, label: 'Portão da Barreira' },
  ].map((c, i) => ({ ...c, id: i, collected: false }));

  // 3 Collectible Golden Power Stars ("Estrelas 64")
  const stars = [
    { id: 0, name: 'Topo da Barreira',     x: 0.0, y: 15.6, z: -20.0, unlocked: true,  collected: false },
    { id: 1, name: '8 Selos Vermelhos',    x: 0.0, y: 4.2,  z: -2.0,  unlocked: false, collected: false },
    { id: 2, name: 'Mutirão 100% Limpo',   x: 0.0, y: 2.3,  z: 9.0,   unlocked: false, collected: false },
  ];

  // Scenic CC0 3D models (3DAssets.dev models_v2 + Barreira tower + clouds)
  const props = [
    // Landmark Barreira do Inferno rocket tower + real gantry (back-right flank!) & blast fence on Summit!
    { model: 'barreira_tower',     x: 1.4,   y: 13.5, z: -22.2, h: 14.2, yaw: 0.2 },
    { model: 'rocket_gantry',      x: 5.5,   y: 13.5, z: -23.8, h: 6.2,  yaw: -0.6 },
    { model: 'rocket_blast_fence', x: 0.0,   y: 13.5, z: -26.8, h: 2.2,  yaw: 0.0 },
    { model: 'rocket_blast_fence', x: -5.4,  y: 13.5, z: -24.5, h: 2.2,  yaw: 0.8 },
    { model: 'rocket_blast_fence', x: 5.4,   y: 13.5, z: -24.5, h: 2.2,  yaw: -0.8 },

    // Central Plaza Real 3D Fountain!
    { model: 'fountain_plaza', x: 0.0, y: 0.0, z: -2.0, h: 3.3, yaw: 0.0 },

    // Real 3D Arched Wooden Bridge spanning East Plaza -> Recycling Park
    { model: 'bridge_wood_real', x: 18.5, y: 0.45, z: 6.0, h: 2.8, yaw: Math.PI * 0.5 },

    // Real rocky cliffs & mossy boulders around the Spiral Mountain base!
    { model: 'cliff_block',   x: -14.8, y: 0.0, z: -18.5, h: 4.8, yaw: 0.4 },
    { model: 'cliff_block',   x: 14.5,  y: 0.0, z: -21.0, h: 5.2, yaw: 2.1 },
    { model: 'boulder_large', x: 11.5,  y: 0.0, z: -10.5, h: 2.6, yaw: 0.9 },
    { model: 'boulder_mossy', x: -12.2, y: 0.0, z: -5.5,  h: 2.2, yaw: 1.7 },
    { model: 'rock_pile',     x: -9.0,  y: 0.0, z: 22.8,  h: 1.6, yaw: 0.3 },
    { model: 'rock_pile',     x: 10.5,  y: 0.0, z: 22.5,  h: 1.7, yaw: 2.4 },
    { model: 'wall_terrace_steps', x: -5.5, y: 0.0, z: -4.2, h: 2.3, yaw: -0.6 },

    // Real 3D Town Houses, Brick/Coastal Walls & Fences around the Plaza!
    { model: 'house_cottage',     x: -19.5, y: 0.0, z: 12.2, h: 5.6, yaw: Math.PI * 0.5 },
    { model: 'house_post',        x: -19.5, y: 0.0, z: 21.0, h: 5.5, yaw: Math.PI * 0.5 },
    { model: 'house_coastal',     x: 19.5,  y: 0.0, z: 17.5, h: 5.4, yaw: -Math.PI * 0.5 },
    { model: 'market_awning',     x: 12.8,  y: 0.0, z: 12.8, h: 3.1, yaw: -Math.PI * 0.5 },
    { model: 'wall_brick_bay',    x: -10.8, y: 0.0, z: 26.2, h: 2.8, yaw: 0.1 },
    { model: 'wall_coastal_gate', x: 10.5,  y: 0.0, z: 25.8, h: 3.0, yaw: -0.15 },
    { model: 'fence_picket',      x: -7.5,  y: 0.0, z: 18.8, h: 1.1, yaw: 0.0 },
    { model: 'fence_picket',      x: 7.5,   y: 0.0, z: 18.8, h: 1.1, yaw: 0.0 },
    { model: 'fence_gate',        x: -14.2, y: 0.0, z: 16.5, h: 1.6, yaw: Math.PI * 0.5 },

    // Parked 3D Vehicles & Playground Props!
    { model: 'car_city',   x: -12.8, y: 0.0, z: 21.8, h: 1.85, yaw: 0.65 },
    { model: 'car_pickup', x: 13.8,  y: 0.0, z: 21.5, h: 2.05, yaw: -0.55 },
    { model: 'park_tower', x: -16.2, y: 0.0, z: 2.5,  h: 4.2,  yaw: 0.8 },
    { model: 'park_slide', x: -12.8, y: 0.0, z: 1.2,  h: 2.4,  yaw: -0.8 },

    // Real 3D Recycling Park Props (East Island)!
    { model: 'trash_skip_loaded', x: 27.8, y: 1.4, z: 11.2, h: 2.2, yaw: -0.3 },
    { model: 'trash_bottle_bank', x: 33.8, y: 1.4, z: 8.4,  h: 2.0, yaw: -1.2 },
    { model: 'trash_dumpster',    x: 32.5, y: 1.4, z: 3.2,  h: 1.8, yaw: -2.1 },
    { model: 'trash_bag_trolley', x: 26.8, y: 1.4, z: 3.4,  h: 1.4, yaw: 0.5 },
    { model: 'trash_litter_bin',  x: 11.5, y: 0.0, z: 1.8,  h: 1.2, yaw: 0.0 },

    // Cheering 3D NPCs!
    { model: 'npc_waving',  x: -4.2, y: 0.0, z: 16.5, h: 1.95, yaw: 0.5 },
    { model: 'npc_cleaner', x: 4.8,  y: 0.0, z: 16.2, h: 1.95, yaw: -0.6 },
    { model: 'npc_waving',  x: 29.0, y: 1.4, z: 4.8,  h: 1.95, yaw: -1.5 },

    // Real Stylized Palms, Oaks, Apple Trees, Flowering Bushes, Flowers & Mushrooms!
    { model: 'tree_palm_mature',  x: -10.5, y: 0,    z: 16.5, h: 6.8, yaw: 0.4 },
    { model: 'tree_palm_leaning', x: 10.5,  y: 0,    z: 16.5, h: 6.6, yaw: 1.9 },
    { model: 'tree_palm_mature',  x: -12.5, y: 0,    z: 4.2,  h: 6.4, yaw: 2.6 },
    { model: 'tree_palm_leaning', x: 12.8,  y: 0,    z: -0.8, h: 6.8, yaw: 0.9 },
    { model: 'tree_palm_mature',  x: 32.8,  y: 1.4,  z: 11.4, h: 6.8, yaw: 1.2 },
    { model: 'tree_palm_leaning', x: 25.8,  y: 1.4,  z: 1.4,  h: 6.2, yaw: 3.1 },
    { model: 'tree_palm_mature',  x: -23.5, y: 10.5, z: -13.2, h: 5.5, yaw: 0.7 },
    { model: 'tree_oak_mature',   x: -16.8, y: 0,    z: 27.5, h: 6.4, yaw: 0.2 },
    { model: 'tree_oak_mature',   x: 15.2,  y: 0,    z: 26.8, h: 6.2, yaw: 1.5 },
    { model: 'tree_apple',        x: 14.4,  y: 0,    z: -7.5, h: 5.6, yaw: 2.1 },
    { model: 'tree_apple',        x: -17.2, y: 10.5, z: -6.8, h: 4.8, yaw: 0.8 },
    { model: 'tree_oak_mature',   x: -11.0, y: 2.4,  z: -24.0, h: 4.6, yaw: 0.5 },
    { model: 'tree_apple',        x: 10.8,  y: 5.0,  z: -24.8, h: 4.4, yaw: 1.4 },

    { model: 'bush_flowering_real', x: -5.4, y: 0,    z: 18.0, h: 1.35, yaw: 0.0 },
    { model: 'bush_flowering_real', x: 5.4,  y: 0,    z: 18.0, h: 1.35, yaw: 1.2 },
    { model: 'bush_round_real',     x: -9.2, y: 0,    z: 13.5, h: 1.25, yaw: 0.6 },
    { model: 'bush_round_real',     x: 9.2,  y: 0,    z: 13.5, h: 1.25, yaw: 2.1 },
    { model: 'bush_flowering_real', x: 28.0, y: 1.4,  z: 12.2, h: 1.3,  yaw: 0.4 },
    { model: 'bush_flowering_real', x: -22.5, y: 10.5, z: -6.2, h: 1.25, yaw: 2.0 },
    { model: 'flowers_red',         x: -6.4, y: 0.0,  z: 14.5, h: 0.65, yaw: 0.4 },
    { model: 'flowers_yellow',      x: 6.4,  y: 0.0,  z: 14.5, h: 0.65, yaw: 1.8 },
    { model: 'flowers_red',         x: 2.8,  y: 0.0,  z: 14.8, h: 0.6,  yaw: 2.2 },
    { model: 'flowers_yellow',      x: -2.8, y: 0.0,  z: 14.8, h: 0.6,  yaw: 0.9 },
    { model: 'grass_tuft',          x: -8.0, y: 0.0,  z: 8.5,  h: 0.75, yaw: 0.3 },
    { model: 'grass_tuft',          x: 8.2,  y: 0.0,  z: 8.5,  h: 0.75, yaw: 1.6 },
    { model: 'mushrooms',           x: -14.8, y: 0.0, z: 7.5,  h: 0.75, yaw: 0.8 },
    { model: 'mushrooms',           x: -19.2, y: 10.5, z: -13.4, h: 0.75, yaw: 1.9 },

    // Real 3D Park Lamps & Benches!
    { model: 'park_lamp_real',  x: -7.5, y: 0,    z: 12.8, h: 4.6, yaw: 0 },
    { model: 'park_lamp_real',  x: 7.5,  y: 0,    z: 12.8, h: 4.6, yaw: 0 },
    { model: 'park_lamp_real',  x: -4.2, y: 13.5, z: -15.2, h: 4.2, yaw: 0.4 },
    { model: 'park_lamp_real',  x: 4.2,  y: 13.5, z: -15.2, h: 4.2, yaw: -0.4 },
    { model: 'park_bench_real', x: -6.8, y: 0,    z: -2.0, h: 1.05, yaw: Math.PI * 0.5 },
    { model: 'park_bench_real', x: 6.8,  y: 0,    z: -2.0, h: 1.05, yaw: -Math.PI * 0.5 },
    { model: 'park_bench_real', x: 31.8, y: 1.4,  z: 2.2,  h: 1.05, yaw: -0.5 },

    // Crisp pure-white clouds floating around island & beneath Sky Island
    { model: 'q_cloud_1', x: -20.0, y: 8.6,  z: -10.0, h: 3.4, yaw: 0.3, cloud: true },
    { model: 'q_cloud_2', x: -24.0, y: 9.0,  z: -8.0,  h: 2.9, yaw: 1.2, cloud: true },
    { model: 'q_cloud_3', x: -16.0, y: 8.9,  z: -12.0, h: 3.0, yaw: 2.4, cloud: true },
    { model: 'q_cloud_1', x: 18.0,  y: 22.0, z: -28.0, h: 4.5, yaw: 0.5, cloud: true },
    { model: 'q_cloud_2', x: -28.0, y: 24.0, z: -22.0, h: 5.0, yaw: 1.8, cloud: true },
    { model: 'q_cloud_3', x: 32.0,  y: 19.0, z: -8.0,  h: 4.0, yaw: 0.2, cloud: true },
    { model: 'q_cloud_1', x: -8.0,  y: 26.0, z: -38.0, h: 5.2, yaw: 2.7, cloud: true },
  ];

  // Exact analytical ground query (highest surface beneath feetY + stepUp tolerance)
  function getGroundAt(x, z, feetY = 999, stepTol = 1.05) {
    let bestY = -999;
    let bestType = 'void';

    for (const d of discs) {
      if (d.visualOnly) continue;
      const dist = Math.hypot(x - d.x, z - d.z);
      if (dist <= d.r && d.y <= feetY + stepTol && d.y > bestY) {
        bestY = d.y;
        bestType = d.id;
      }
    }

    for (const b of boxes) {
      if (
        Math.abs(x - b.x) <= b.w * 0.5 &&
        Math.abs(z - b.z) <= b.d * 0.5 &&
        b.yTop <= feetY + stepTol &&
        b.yTop > bestY
      ) {
        bestY = b.yTop;
        bestType = b.id;
      }
    }

    for (const r of ramps) {
      const rx = x - r.sx;
      const rz = z - r.sz;
      const along = rx * r.ux + rz * r.uz;
      if (along < -0.4 || along > r.len + 0.4) continue;
      const side = Math.abs(-rx * r.uz + rz * r.ux);
      if (side <= r.halfW) {
        const t = Math.max(0, Math.min(1, along / r.len));
        const ry = r.sy + (r.ey - r.sy) * t;
        if (ry <= feetY + stepTol + 0.35 && ry > bestY) {
          bestY = ry;
          bestType = r.id;
        }
      }
    }

    return { y: bestY, surface: bestType };
  }

  // Horizontal cylinder/box push-out (returns wall normal if touching a vertical face for Wall Kick!)
  function resolveHorizontal(pos, radius = 0.45, height = 1.95) {
    let wallNx = 0;
    let wallNz = 0;
    let hitWall = false;

    // 1. Mountain tiers (only block if hero is BELOW tier top - stepTol)
    for (const d of discs) {
      if (d.visualOnly || d.id === 'island' || d.id === 'sky_island' || d.id === 'sky_mid' || d.id === 'east_island') continue;
      if (pos.y < d.y - 0.85 && pos.y + height > d.minY) {
        const dx = pos.x - d.x;
        const dz = pos.z - d.z;
        const dist = Math.hypot(dx, dz);
        const minD = d.r + radius;
        if (dist < minD && dist > 1e-4) {
          // Allow climbing ramps smoothly without tier rim pushing player off!
          let onRamp = false;
          for (const r of ramps) {
            const rx = pos.x - r.sx;
            const rz = pos.z - r.sz;
            const along = rx * r.ux + rz * r.uz;
            if (along >= -0.6 && along <= r.len + 0.6) {
              const side = Math.abs(-rx * r.uz + rz * r.ux);
              if (side <= r.halfW + 0.4) {
                const t = Math.max(0, Math.min(1, along / r.len));
                const ry = r.sy + (r.ey - r.sy) * t;
                if (Math.abs(pos.y - ry) < 1.2) {
                  onRamp = true;
                  break;
                }
              }
            }
          }
          if (!onRamp) {
            const nx = dx / dist;
            const nz = dz / dist;
            pos.x = d.x + nx * minD;
            pos.z = d.z + nz * minD;
            wallNx = nx;
            wallNz = nz;
            hitWall = true;
          }
        }
      }
    }

    // 2. Solid boxes (houses & crates)
    for (const b of boxes) {
      if (pos.y >= b.yTop - 0.78 || pos.y + height <= b.yBot + 0.1) continue;
      const hx = b.w * 0.5 + radius;
      const hz = b.d * 0.5 + radius;
      const dx = pos.x - b.x;
      const dz = pos.z - b.z;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
        const ox = hx - Math.abs(dx);
        const oz = hz - Math.abs(dz);
        if (ox < oz) {
          const sx = dx >= 0 ? 1 : -1;
          pos.x = b.x + sx * hx;
          wallNx = sx;
          wallNz = 0;
        } else {
          const sz = dz >= 0 ? 1 : -1;
          pos.z = b.z + sz * hz;
          wallNx = 0;
          wallNz = sz;
        }
        hitWall = true;
      }
    }

    return { hitWall, wallNx, wallNz };
  }

  return {
    spawn: { x: 0, y: 0.05, z: 19.0, yaw: Math.PI },
    discs,
    boxes,
    ramps,
    jumpPads,
    trash,
    enemies,
    redCoins,
    stars,
    props,
    getGroundAt,
    resolveHorizontal,
  };
}
