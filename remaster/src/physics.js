/**
 * Upgraded Switch 2-Feel Acrobatic & Automatic Sweeping Physics Engine
 * for Faxineiro Acrobático — Remaster.
 *
 * Key Upgrade: CONTINUOUS AUTOMATIC SWEEPING while moving/running/sliding/wall-running!
 * Pressing X/K triggers an extra-wide golden Power Sweep (3-hit combo with hitstop punch).
 */

export class GameSimulation {
  constructor(stage, onEvent = () => {}) {
    this.stage = stage;
    this.onEvent = onEvent;
    this.reset();
  }

  reset() {
    const s = this.stage;
    this.mode = 'PLAYING'; // PLAYING | STAGE_CLEAR
    this.elapsed = 0;
    this.hitstop = 0;
    this.shake = 0;

    this.player = {
      x: s.spawn.x,
      y: s.spawn.y,
      w: 44,
      h: 84,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: false,
      onSlope: false,
      slopeAng: 0,
      coyote: 0,
      jumpBuf: 0,
      airJumps: 1,
      // Parkour
      wallSide: 0,
      wallCling: false,
      wallRun: false,
      wallLedgeHover: 0,
      ceilingCling: false,
      ceilingRun: false,
      // Automatic + Manual Sweeping
      autoSweepCooldown: 0,
      autoSweepBurst: 0,
      autoSweepToggle: 0,
      sweepTimer: 0,
      sweepCooldown: 0,
      sweepCombo: 0,
      sweepResetTimer: 0,
      spinTimer: 0,
      spinCharges: 2,
      pogoActive: false,
      diveActive: false,
      sliding: false,
      superTimer: 0,
      hurtTimer: 0,
      invuln: 0,
      underLowPlatform: false,
      anim: 'Idle',
    };

    this.dirt = s.dirt.map((d, i) => ({
      id: i,
      variant: i % 5, // selects trash_cluster_1..5!
      x: d.x,
      y: d.y,
      surf: d.surf || 'floor',
      ang: d.ang || 0,
      cleaned: false,
      pop: 0,
    }));

    this.enemies = s.enemies.map((e, i) => ({
      id: i,
      type: e.type,
      x: e.x,
      y: e.y,
      startX: e.x,
      startY: e.y,
      patrol: e.patrol || 120,
      speed: e.speed || 100,
      bob: e.bob || 0,
      dir: 1,
      phase: i * 1.1,
      defeated: false,
      pop: 0,
      radius: e.type === 'imp' ? 30 : 28,
    }));

    this.totalCleanables = this.dirt.length + this.enemies.length;
    this.cleanedCount = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.superCharge = 0;
    this.score = 0;
    this.rank = 'B';
    this.lastJumpDown = false;
    this.lastSweepDown = false;
    this.lastSpinDown = false;
    this.lastSuperDown = false;
    this.goalReached = false;
    this.slashes = [];
  }

  getCleanPct() {
    if (this.totalCleanables <= 0) return 100;
    return Math.min(100, Math.round((this.cleanedCount / this.totalCleanables) * 100));
  }

  computeRank() {
    const pct = this.getCleanPct();
    if (pct >= 100 && this.maxCombo >= 8) return 'SS';
    if (pct >= 90) return 'S';
    if (pct >= 65) return 'A';
    return 'B';
  }

  addCombo(pts = 100, charge = 9) {
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.comboTimer = 3.6;
    this.score += pts * Math.min(8, 1 + Math.floor(this.combo / 3));
    this.superCharge = Math.min(100, this.superCharge + charge);
    this.rank = this.computeRank();
  }

  step(dt, input) {
    if (this.mode !== 'PLAYING') {
      this.slashes = this.slashes.filter((sl) => (sl.age += dt) < sl.maxAge);
      this.dirt.forEach((d) => { if (d.cleaned && d.pop < 1) d.pop = Math.min(1, d.pop + dt * 4.5); });
      this.enemies.forEach((e) => { if (e.defeated && e.pop < 1) e.pop = Math.min(1, e.pop + dt * 4.0); });
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      this.shake = Math.max(0, this.shake - dt * 2.2);
      return;
    }

    this.elapsed += dt;
    this.shake = Math.max(0, this.shake - dt * 3.0);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    const p = this.player;
    const s = this.stage;
    const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const jumpPressed = input.jump && !this.lastJumpDown;
    const jumpReleased = !input.jump && this.lastJumpDown;
    const sweepPressed = input.sweep && !this.lastSweepDown;
    const spinPressed = input.spin && !this.lastSpinDown;
    const superPressed = input.super && !this.lastSuperDown;
    this.lastJumpDown = input.jump;
    this.lastSweepDown = input.sweep;
    this.lastSpinDown = input.spin;
    this.lastSuperDown = input.super;

    // Timers
    p.coyote = Math.max(0, p.coyote - dt);
    p.jumpBuf = jumpPressed ? 0.16 : Math.max(0, p.jumpBuf - dt);
    p.autoSweepCooldown = Math.max(0, p.autoSweepCooldown - dt);
    p.autoSweepBurst = Math.max(0, p.autoSweepBurst - dt);
    p.sweepTimer = Math.max(0, p.sweepTimer - dt);
    p.sweepCooldown = Math.max(0, p.sweepCooldown - dt);
    p.sweepResetTimer = Math.max(0, p.sweepResetTimer - dt);
    if (p.sweepResetTimer <= 0) p.sweepCombo = 0;
    p.spinTimer = Math.max(0, p.spinTimer - dt);
    p.wallLedgeHover = Math.max(0, p.wallLedgeHover - dt);
    p.superTimer = Math.max(0, p.superTimer - dt);
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    p.invuln = Math.max(0, p.invuln - dt);

    if (move !== 0 && !p.wallRun && p.spinTimer <= 0) p.facing = move;

    // --- SUPER LIMPEZA (V / E when 100%) ---
    if (superPressed && this.superCharge >= 100) {
      this.superCharge = 0;
      p.superTimer = 0.55;
      p.spinTimer = 0.45;
      this.shake = 0.9;
      this.hitstop = 0.045;
      this.onEvent('super', { x: p.x, y: p.y - 42 });
      this.slashes.push({ x: p.x, y: p.y - 42, kind: 'super', dir: p.facing, age: 0, maxAge: 0.55 });
      this.sweepArea(p.x, p.y - 40, 310, 240, true);
    }

    // --- POGO (Down + X in air) ---
    p.pogoActive = !p.onGround && !p.wallCling && !p.ceilingCling && input.down && (input.sweep || (this.lastSweepDown && p.pogoActive));
    if (sweepPressed && !p.onGround && input.down) {
      p.pogoActive = true;
      p.vy = Math.max(p.vy, 240);
      this.onEvent('sweep', { x: p.x, y: p.y, hit: 2, dir: p.facing });
    }

    // --- MANUAL POWER SWEEP (X / K) — extra-wide golden 3-hit combo! ---
    const triggerSweep = (isAuto = false, customHit = null) => {
      const nextHit = customHit ?? (isAuto ? 1 : (p.sweepCombo % 3) + 1);
      if (!isAuto) {
        p.sweepCombo = nextHit;
        p.sweepTimer = nextHit === 3 ? 0.34 : 0.24;
        p.sweepCooldown = nextHit === 3 ? 0.22 : 0.14;
        p.sweepResetTimer = 0.68;
        p.vx += p.facing * (nextHit === 3 ? 135 : 65);
      }
      const rx = isAuto ? 86 : (nextHit === 3 ? 152 : 114);
      const ry = nextHit === 2 ? 112 : (nextHit === 3 ? 102 : 76);
      const cx = p.x + p.facing * (isAuto ? 44 : (nextHit === 3 ? 38 : 56));
      const cy = p.y - 36;
      this.slashes.push({
        x: cx,
        y: cy,
        kind: isAuto ? 'auto' : `sweep${nextHit}`,
        dir: p.facing,
        age: 0,
        maxAge: isAuto ? 0.20 : (nextHit === 3 ? 0.34 : 0.24),
      });
      this.onEvent('sweep', { x: cx, y: cy, hit: nextHit, dir: p.facing, auto: isAuto });
      return this.sweepArea(cx, cy, rx, ry, nextHit === 3, false, isAuto);
    };

    if (sweepPressed && p.sweepCooldown <= 0 && !input.down) {
      triggerSweep(false);
    }

    // --- GIRO-DASH (C / L) + DIVE (Down+C) ---
    if (spinPressed) {
      if (!p.onGround && input.down && p.spinCharges > 0) {
        p.diveActive = true;
        p.spinTimer = 0.40;
        p.spinCharges -= 1;
        p.vx = p.facing * 240;
        p.vy = 860;
        this.onEvent('spin', { x: p.x, y: p.y - 40, dive: true });
      } else if (p.spinCharges > 0 && (p.spinTimer <= 0 || p.spinTimer < 0.16)) {
        p.spinCharges -= 1;
        p.spinTimer = 0.34;
        p.wallCling = false;
        p.ceilingCling = false;
        p.wallRun = false;
        const dashDir = move !== 0 ? move : (p.wallSide !== 0 ? -p.wallSide : p.facing);
        p.facing = dashDir;
        p.vx = dashDir * Math.max(Math.abs(p.vx), 600);
        p.vy = Math.min(p.vy, -75);
        this.slashes.push({ x: p.x, y: p.y - 44, kind: 'spin', dir: dashDir, age: 0, maxAge: 0.36 });
        this.onEvent('spin', { x: p.x, y: p.y - 40, dive: false });
      }
    }

    // --- HORIZONTAL ACCELERATION & SLIDE ---
    const maxSpeed = input.sprint ? 470 : 355;
    p.sliding = p.onSlope && input.down && !p.wallRun;
    if (p.spinTimer <= 0 && p.hurtTimer <= 0) {
      if (p.sliding) {
        const slopeDir = Math.sin(p.slopeAng) >= 0 ? 1 : -1;
        p.vx += (slopeDir * 420) * dt;
        p.vx = Math.max(-720, Math.min(720, p.vx));
        this.comboTimer = Math.max(this.comboTimer, 1.2);
      } else if (p.ceilingRun) {
        p.vx += (move * 1900 - p.vx * 3.8) * dt;
      } else {
        const accel = p.onGround ? 2450 : 1480;
        const drag = p.onGround ? 6.8 : 2.1;
        if (move !== 0) {
          if (Math.abs(p.vx) > maxSpeed && Math.sign(p.vx) === move) {
            p.vx -= Math.sign(p.vx) * 260 * dt;
          } else {
            p.vx += move * accel * dt;
            if (Math.abs(p.vx) > maxSpeed && Math.sign(p.vx) === move) {
              p.vx = move * maxSpeed;
            }
          }
        } else {
          p.vx -= p.vx * Math.min(1, drag * dt);
          if (Math.abs(p.vx) < 8) p.vx = 0;
        }
      }
    }

    // --- WALL / CEILING PARKOUR ---
    const prevWall = p.wallSide;
    p.wallSide = this.findNearbyWall(p, 12);
    p.wallCling = false;
    p.wallRun = false;
    p.ceilingCling = false;
    p.ceilingRun = false;

    if (!p.onGround && p.wallSide !== 0 && p.spinTimer <= 0) {
      if (input.up && (move === p.wallSide || move === 0)) {
        p.wallRun = true;
        p.facing = p.wallSide;
        p.vy = -345;
        this.comboTimer = Math.max(this.comboTimer, 1.0);
        this.sweepArea(p.x + p.wallSide * 26, p.y - 42, 54, 68, false);
      } else if (move === p.wallSide) {
        p.wallCling = true;
        p.vy = Math.min(p.vy, input.down ? 360 : 95);
        p.airJumps = 1;
        p.spinCharges = 2;
      }
    } else if (!p.onGround && prevWall !== 0 && p.wallSide === 0 && input.up && p.vy < 0) {
      p.wallLedgeHover = 0.24;
      p.vy = -120;
    }

    const nearCeil = this.findOverheadCeiling(p);
    if (!p.onGround && nearCeil && input.up && p.spinTimer <= 0) {
      p.y = nearCeil.y + nearCeil.h + p.h;
      p.vy = 0;
      p.ceilingCling = true;
      p.ceilingRun = move !== 0;
      p.airJumps = 1;
      p.spinCharges = 2;
      this.comboTimer = Math.max(this.comboTimer, 1.0);
      this.sweepArea(p.x, p.y - p.h, 60, 50, false);
    }

    // --- JUMP (with automatic sweep burst!) ---
    if (p.jumpBuf > 0) {
      const magWall = this.findNearbyWall(p, 48);
      if (p.coyote > 0 || p.onGround || p.onSlope) {
        p.vy = -575;
        p.onGround = false;
        p.onSlope = false;
        p.coyote = 0;
        p.jumpBuf = 0;
        this.onEvent('jump', { x: p.x, y: p.y, isDouble: false });
        triggerSweep(true, 1);
      } else if (magWall !== 0 || p.wallCling || p.wallRun) {
        const away = -(magWall || p.wallSide || p.facing);
        p.vx = away * 410;
        p.vy = -560;
        p.facing = away;
        p.wallCling = false;
        p.wallRun = false;
        p.airJumps = 1;
        p.spinCharges = 2;
        p.jumpBuf = 0;
        this.onEvent('jump', { x: p.x, y: p.y, isDouble: false });
        triggerSweep(true, 1);
      } else if (p.airJumps > 0) {
        p.airJumps -= 1;
        p.vy = -530;
        p.jumpBuf = 0;
        this.onEvent('jump', { x: p.x, y: p.y, isDouble: true });
        triggerSweep(true, 2);
      }
    }

    if (jumpReleased && p.vy < -220 && !p.pogoActive) p.vy *= 0.56;

    // --- GRAVITY ---
    if (!p.wallRun && !p.ceilingCling && p.spinTimer <= 0) {
      p.vy = Math.min(920, p.vy + (p.wallLedgeHover > 0 ? 520 : 1480) * dt);
    } else if (p.spinTimer > 0 && !p.diveActive) {
      p.vy += 320 * dt;
    }

    // --- INTEGRATE & COLLIDE ---
    const oldY = p.y;
    p.x += p.vx * dt;
    p.x = Math.max(24, Math.min(s.width - 24, p.x));
    this.resolveHorizontal(p);
    p.y += p.vy * dt;
    p.onGround = false;
    p.onSlope = false;
    this.resolveVertical(p, oldY);
    this.resolveSlopes(p);

    if (p.onGround) {
      p.coyote = 0.12;
      p.airJumps = 1;
      p.spinCharges = 2;
      if (p.diveActive) {
        p.diveActive = false;
        this.shake = 0.65;
        this.hitstop = 0.035;
        this.slashes.push({ x: p.x, y: p.y - 16, kind: 'sweep3', dir: p.facing, age: 0, maxAge: 0.34 });
        this.sweepArea(p.x, p.y - 24, 175, 96, true);
        this.onEvent('dive_land', { x: p.x, y: p.y });
      }
    }

    // --- CONTINUOUS AUTOMATIC SWEEPING ("varra automaticamente"!) ---
    const isMoving = Math.abs(p.vx) > 22 || Math.abs(p.vy) > 30 || p.sliding || p.wallRun || p.ceilingRun;
    if (isMoving || p.autoSweepCooldown <= 0) {
      const cx = p.x + p.facing * 42;
      const cy = p.y - 34;
      const rx = 86;
      const ry = 66;
      // Check dirt & enemies automatically!
      let autoHit = false;
      for (const d of this.dirt) {
        if (d.cleaned) continue;
        if (Math.abs(d.x - cx) <= rx && Math.abs(d.y - cy) <= ry) {
          d.cleaned = true;
          this.cleanedCount += 1;
          this.addCombo(120, 10);
          autoHit = true;
          this.onEvent('clean', { x: d.x, y: d.y - 10, combo: this.combo, auto: true });
        }
      }
      // Also auto-sweep nearby enemies when moving forward with active broom!
      if (Math.abs(p.vx) > 40 || p.sliding) {
        for (const e of this.enemies) {
          if (e.defeated) continue;
          if (Math.abs(e.x - cx) <= rx && Math.abs((e.y - 24) - cy) <= ry) {
            this.defeatEnemy(e, true);
            autoHit = true;
          }
        }
      }
      if (autoHit && p.autoSweepCooldown <= 0) {
        p.autoSweepBurst = 0.28;
        p.autoSweepToggle = (p.autoSweepToggle + 1) % 2;
        p.autoSweepCooldown = 0.16;
        this.slashes.push({ x: cx, y: cy, kind: 'auto', dir: p.facing, age: 0, maxAge: 0.22 });
        this.onEvent('sweep', { x: cx, y: cy, hit: 1, dir: p.facing, auto: true });
      }
    }

    // Active SpinDash & Pogo hitboxes
    if (p.spinTimer > 0 && !p.superTimer) {
      this.sweepArea(p.x, p.y - 42, 82, 66, false);
    }
    if (p.pogoActive) {
      const hitPogo = this.sweepArea(p.x, p.y + 8, 60, 52, false, true);
      if (hitPogo) {
        p.vy = -590;
        p.airJumps = 1;
        p.spinCharges = 2;
        this.onEvent('pogo', { x: p.x, y: p.y });
      }
    }

    p.underLowPlatform = s.platforms.some(
      (pl) => p.x + 18 > pl.x && p.x - 18 < pl.x + pl.w && p.y > pl.y + 10 && p.y - p.h < pl.y + 28
    );

    if (p.y > 760) {
      p.x = Math.max(s.spawn.x, p.x - 240);
      p.y = 320;
      p.vx = 0;
      p.vy = 0;
      this.combo = 0;
      this.onEvent('hurt', { x: p.x, y: p.y });
    }

    // --- UPDATE ENEMIES ---
    for (const e of this.enemies) {
      if (e.defeated) {
        e.pop = Math.min(1, e.pop + dt * 4.0);
        continue;
      }
      e.phase += dt;
      e.x += e.dir * e.speed * dt;
      if (e.x > e.startX + e.patrol) e.dir = -1;
      if (e.x < e.startX - e.patrol) e.dir = 1;
      if (e.type === 'smog') e.y = e.startY + Math.sin(e.phase * 2.8) * e.bob;

      const dx = Math.abs(p.x - e.x);
      const dy = Math.abs((p.y - 42) - (e.y - 26));
      if (dx < 36 && dy < 44) {
        if (p.pogoActive && p.vy >= 0) {
          this.defeatEnemy(e);
          p.vy = -590;
          p.airJumps = 1;
          p.spinCharges = 2;
          this.onEvent('pogo', { x: e.x, y: e.y });
        } else if (p.spinTimer > 0 || p.sweepTimer > 0 || p.superTimer > 0 || p.autoSweepBurst > 0 || Math.abs(p.vx) > 40) {
          this.defeatEnemy(e, true);
        } else if (p.invuln <= 0) {
          p.invuln = 1.1;
          p.hurtTimer = 0.28;
          p.vx = (p.x < e.x ? -1 : 1) * 260;
          p.vy = -290;
          this.combo = 0;
          this.shake = 0.45;
          this.onEvent('hurt', { x: p.x, y: p.y - 40 });
        }
      }
    }

    for (const d of this.dirt) {
      if (d.cleaned && d.pop < 1) d.pop = Math.min(1, d.pop + dt * 4.5);
    }
    this.slashes = this.slashes.filter((sl) => (sl.age += dt) < sl.maxAge);

    // --- CHECK GOAL ---
    if (!this.goalReached && Math.abs(p.x - s.goal.x) < 75 && Math.abs(p.y - s.goal.y) < 120) {
      this.goalReached = true;
      this.mode = 'STAGE_CLEAR';
      this.rank = this.computeRank();
      p.vx = 0;
      p.vy = 0;
      this.onEvent('victory', { x: p.x, y: p.y - 42, rank: this.rank, pct: this.getCleanPct() });
    }

    // --- ANIMATION STATE (bold AutoSweepRun while moving + snappy Sweep1/Sweep2 on contact!) ---
    if (p.superTimer > 0 || p.spinTimer > 0) p.anim = 'SpinDash';
    else if (p.pogoActive) p.anim = 'Pogo';
    else if (p.sweepTimer > 0) p.anim = p.sweepCombo === 3 ? 'SweepHeavy' : (p.sweepCombo === 2 ? 'Sweep2' : 'Sweep1');
    else if (p.wallRun || p.ceilingRun) p.anim = 'WallRun';
    else if (p.sliding) p.anim = 'Slide';
    else if (!p.onGround) p.anim = p.vy < -40 ? 'Jump' : 'Fall';
    else if (p.autoSweepBurst > 0) p.anim = p.autoSweepToggle === 0 ? 'Sweep1' : 'Sweep2';
    else if (Math.abs(p.vx) > 35) p.anim = 'AutoSweepRun';
    else p.anim = 'Idle';
  }

  defeatEnemy(e, isAuto = false) {
    if (e.defeated) return;
    e.defeated = true;
    this.cleanedCount += 1;
    this.addCombo(isAuto ? 220 : 280, isAuto ? 14 : 18);
    this.hitstop = isAuto ? 0.018 : 0.032;
    this.shake = Math.max(this.shake, isAuto ? 0.22 : 0.38);
    this.onEvent('enemy_hit', { x: e.x, y: e.y - 26, type: e.type, combo: this.combo, auto: isAuto });
  }

  sweepArea(cx, cy, rx, ry, heavy = false, returnHitOnly = false, isAuto = false) {
    let any = false;
    for (const d of this.dirt) {
      if (d.cleaned) continue;
      if (Math.abs(d.x - cx) <= rx && Math.abs(d.y - cy) <= ry) {
        d.cleaned = true;
        this.cleanedCount += 1;
        this.addCombo(120, 10);
        this.onEvent('clean', { x: d.x, y: d.y - 10, combo: this.combo, auto: isAuto });
        any = true;
      }
    }
    for (const e of this.enemies) {
      if (e.defeated) continue;
      if (Math.abs(e.x - cx) <= rx && Math.abs((e.y - 24) - cy) <= ry) {
        this.defeatEnemy(e, isAuto);
        any = true;
      }
    }
    if (heavy && any) {
      this.hitstop = 0.038;
      this.shake = Math.max(this.shake, 0.45);
    }
    return any;
  }

  findNearbyWall(p, margin = 12) {
    const hw = p.w * 0.5;
    for (const solid of this.stage.solids) {
      if (solid.kind !== 'wall' && solid.kind !== 'road') continue;
      if (p.y <= solid.y + 8 || p.y - p.h >= solid.y + solid.h - 8) continue;
      if (Math.abs((p.x + hw) - solid.x) <= margin) return 1;
      if (Math.abs((p.x - hw) - (solid.x + solid.w)) <= margin) return -1;
    }
    return 0;
  }

  findOverheadCeiling(p) {
    const hw = p.w * 0.5;
    for (const solid of this.stage.solids) {
      if (solid.kind !== 'ceiling') continue;
      if (p.x + hw < solid.x + 6 || p.x - hw > solid.x + solid.w - 6) continue;
      const bottom = solid.y + solid.h;
      if (p.y - p.h <= bottom + 14 && p.y - p.h >= solid.y) return solid;
    }
    return null;
  }

  resolveHorizontal(p) {
    const hw = p.w * 0.5;
    for (const b of this.stage.solids) {
      if (p.y <= b.y + 10 || p.y - p.h >= b.y + b.h - 6) continue;
      if (p.x + hw > b.x && p.x - hw < b.x + b.w) {
        const overlapL = (p.x + hw) - b.x;
        const overlapR = (b.x + b.w) - (p.x - hw);
        if (overlapL < overlapR) { p.x = b.x - hw; if (p.vx > 0) p.vx = 0; }
        else { p.x = b.x + b.w + hw; if (p.vx < 0) p.vx = 0; }
      }
    }
  }

  resolveVertical(p, oldY) {
    const hw = p.w * 0.5;
    for (const b of this.stage.solids) {
      if (p.x + hw <= b.x + 2 || p.x - hw >= b.x + b.w - 2) continue;
      if (p.vy >= 0 && oldY <= b.y + 14 && p.y >= b.y) { p.y = b.y; p.vy = 0; p.onGround = true; }
      else if (p.vy < 0 && oldY - p.h >= b.y + b.h - 14 && p.y - p.h <= b.y + b.h) { p.y = b.y + b.h + p.h; p.vy = 0; }
    }
    if (p.vy >= 0) {
      for (const pl of this.stage.platforms) {
        if (p.x + hw <= pl.x + 4 || p.x - hw >= pl.x + pl.w - 4) continue;
        if (oldY <= pl.y + 14 && p.y >= pl.y) { p.y = pl.y; p.vy = 0; p.onGround = true; }
      }
    }
  }

  resolveSlopes(p) {
    for (const sl of this.stage.slopes) {
      if (p.x < sl.x1 - 8 || p.x > sl.x2 + 8) continue;
      const t = Math.max(0, Math.min(1, (p.x - sl.x1) / Math.max(1, sl.x2 - sl.x1)));
      const sy = sl.y1 + (sl.y2 - sl.y1) * t;
      if (p.y >= sy - 10 && p.y <= sy + 28 && p.vy >= -40) {
        p.y = sy; p.vy = 0; p.onGround = true; p.onSlope = true;
        p.slopeAng = Math.atan2(sl.y2 - sl.y1, sl.x2 - sl.x1);
      }
    }
  }
}
