/** Mario 64-style 3D third-person character controller for Gari (fixed 60 Hz).
 *
 * Signature moveset:
 *   - Camera-relative 360° analog/WASD movement
 *   - Coyote time (0.12s), jump buffer (0.14s), variable jump height, apex hang
 *   - Triple Jump (chain 1 -> 2 -> 3 with somersault flip!)
 *   - Long Jump (running + C/Shift + Space)
 *   - Ground Pound (C/Shift in mid-air -> shockwave cleaning blast!)
 *   - Wall Kick (Space while touching a wall mid-air)
 *   - Automatic sweeping on trash contact + manual 3-hit 3D sweep (X) + Giro-Dash (C)
 */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export class Player64 {
  constructor(world, audio, onEvent) {
    this.world = world;
    this.audio = audio;
    this.onEvent = onEvent;
    this.reset();
  }

  reset() {
    const sp = this.world.spawn;
    this.x = sp.x;
    this.y = sp.y;
    this.z = sp.z;
    this.lastSafe = { x: sp.x, y: sp.y, z: sp.z };
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = sp.yaw; // facing North (-Z) toward fountain, mountain & tower!
    this.flipAngle = 0;
    this.spinYawAdd = 0;

    this.onGround = true;
    this.groundY = 0;
    this.coyote = 0;
    this.jumpBuf = 0;
    this.jumpChain = 0;
    this.chainTimer = 0;
    this.longJump = false;

    this.poundState = 0; // 0=none, 1=hang, 2=drop
    this.poundTimer = 0;

    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.sweepTimer = 0;
    this.sweepCombo = 0;
    this.sweepReset = 0;
    this.autoSweepBurst = 0;
    this.autoSweepToggle = 0;
    this.autoSweepCooldown = 0;

    this.wallHit = false;
    this.wallNx = 0;
    this.wallNz = 0;
    this.wallKickLock = 0;

    this.hp = 8;
    this.maxHp = 8;
    this.invuln = 0;
    this.hurtTimer = 0;

    this.starsCollected = 0;
    this.redCoinsCollected = 0;
    this.cleanedCount = 0;
    this.totalCleanables = this.world.trash.length + this.world.enemies.length;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.elapsed = 0;

    this.lastJump = false;
    this.lastSweep = false;
    this.lastAction = false;
    this.anim = 'Idle';
    this.celebrateTimer = 0;
    this.allStarsDone = false;
  }

  getCleanPct() {
    return this.totalCleanables > 0
      ? Math.round((this.cleanedCount / this.totalCleanables) * 100)
      : 100;
  }

  addCombo(pts = 120) {
    this.combo += 1;
    this.comboTimer = 3.2;
    this.score += pts * Math.min(5, Math.max(1, Math.ceil(this.combo / 2)));
  }

  cleanInRadius(cx, cy, cz, radius, heightTol = 2.0, defeatEnemies = false, isAuto = false) {
    let hit = 0;
    for (const d of this.world.trash) {
      if (d.cleaned) continue;
      if (Math.hypot(d.x - cx, d.z - cz) <= radius && Math.abs(d.y - cy) <= heightTol) {
        d.cleaned = true;
        this.cleanedCount += 1;
        this.addCombo(150);
        this.hp = Math.min(this.maxHp, this.hp + 1);
        this.audio.clean(this.combo);
        this.onEvent('clean', { x: d.x, y: d.y + 0.5, z: d.z, combo: this.combo, auto: isAuto });
        hit += 1;
      }
    }
    if (defeatEnemies) {
      for (const e of this.world.enemies) {
        if (e.defeated) continue;
        if (Math.hypot(e.x - cx, e.z - cz) <= radius + 0.4 && Math.abs(e.y - cy) <= heightTol + 0.6) {
          e.defeated = true;
          this.cleanedCount += 1;
          this.addCombo(300);
          this.audio.enemyPop();
          this.onEvent('enemy', { x: e.x, y: e.y + 0.9, z: e.z });
          hit += 1;
        }
      }
    }
    if (hit > 0 && this.getCleanPct() >= 100 && !this.world.stars[2].unlocked) {
      this.world.stars[2].unlocked = true;
      this.audio.starSpawn();
      this.onEvent('star_spawn', { name: this.world.stars[2].name, x: this.world.stars[2].x, y: this.world.stars[2].y, z: this.world.stars[2].z });
    }
    return hit;
  }

  step(dt, input, camYaw) {
    this.elapsed += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    this.chainTimer = Math.max(0, this.chainTimer - dt);
    if (this.chainTimer <= 0 && this.onGround) this.jumpChain = 0;
    this.dashTimer = Math.max(0, this.dashTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.sweepTimer = Math.max(0, this.sweepTimer - dt);
    this.sweepReset = Math.max(0, this.sweepReset - dt);
    if (this.sweepReset <= 0) this.sweepCombo = 0;
    this.autoSweepBurst = Math.max(0, this.autoSweepBurst - dt);
    this.autoSweepCooldown = Math.max(0, this.autoSweepCooldown - dt);
    this.wallKickLock = Math.max(0, this.wallKickLock - dt);
    this.celebrateTimer = Math.max(0, this.celebrateTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    const jumpPressed = input.jump && !this.lastJump;
    const jumpReleased = !input.jump && this.lastJump;
    const sweepPressed = input.sweep && !this.lastSweep;
    const actionPressed = input.action && !this.lastAction;
    this.lastJump = input.jump;
    this.lastSweep = input.sweep;
    this.lastAction = input.action;

    this.jumpBuf = jumpPressed ? 0.14 : Math.max(0, this.jumpBuf - dt);

    // Camera-relative movement direction
    const sinC = Math.sin(camYaw);
    const cosC = Math.cos(camYaw);
    const inLen = Math.hypot(input.mx, input.mz);
    const mag = Math.min(1, inLen);
    const mx = inLen > 0.01 ? input.mx / Math.max(1, inLen) : 0;
    const mz = inLen > 0.01 ? input.mz / Math.max(1, inLen) : 0;
    // Note: forward (-Z) corresponds to mz = -1 -> fwd vector (-sinC, -cosC)
    const dirX = mx * cosC + mz * sinC;
    const dirZ = -mx * sinC + mz * cosC;

    const hSpeed = Math.hypot(this.vx, this.vz);

    // --- MANUAL 3D POWER SWEEP (X) ---
    if (sweepPressed && this.poundState === 0) {
      this.sweepCombo = (this.sweepCombo % 3) + 1;
      this.sweepTimer = this.sweepCombo === 3 ? 0.34 : 0.24;
      this.sweepReset = 0.72;
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      this.vx += fx * 2.5;
      this.vz += fz * 2.5;
      this.audio.sweep(this.sweepCombo === 3);
      this.onEvent('sweep', { x: this.x + fx * 1.3, y: this.y + 0.7, z: this.z + fz * 1.3, heavy: this.sweepCombo === 3 });
      this.cleanInRadius(this.x + fx * 1.4, this.y, this.z + fz * 1.4, this.sweepCombo === 3 ? 3.8 : 3.0, 2.2, true, false);
    }

    // --- ACTION BUTTON (C / Shift): Ground Pound (air) or Giro-Dash (ground) ---
    if (actionPressed && this.hurtTimer <= 0) {
      if (!this.onGround && this.poundState === 0 && this.y > this.groundY + 0.75) {
        this.poundState = 1;
        this.poundTimer = 0.16;
        this.vx *= 0.2;
        this.vz *= 0.2;
        this.vy = 2.0;
        this.audio.poundStart();
      } else if (this.onGround && this.dashCooldown <= 0) {
        this.dashTimer = 0.30;
        this.dashCooldown = 0.42;
        const fx = mag > 0.1 ? dirX : Math.sin(this.yaw);
        const fz = mag > 0.1 ? dirZ : Math.cos(this.yaw);
        this.yaw = Math.atan2(fx, fz);
        this.vx = fx * 15.2;
        this.vz = fz * 15.2;
        this.audio.sweep(true);
        this.onEvent('dash', { x: this.x, y: this.y + 0.5, z: this.z });
      }
    }

    // --- GROUND POUND UPDATE ---
    if (this.poundState === 1) {
      this.poundTimer -= dt;
      this.spinYawAdd += dt * 18;
      if (this.poundTimer <= 0) {
        this.poundState = 2;
        this.vy = -26.0;
        this.spinYawAdd = 0;
      }
    } else if (this.poundState === 2) {
      this.vy = Math.min(this.vy, -25.0);
    }

    // --- HORIZONTAL LOCOMOTION ---
    if (this.poundState === 0 && this.hurtTimer <= 0) {
      const targetSpeed = (this.dashTimer > 0 ? 15.2 : (this.longJump ? 15.5 : 10.6)) * (this.dashTimer > 0 || this.longJump ? 1 : mag);
      if (this.wallKickLock <= 0) {
        if (this.dashTimer > 0) {
          this.spinYawAdd += dt * 20;
          this.cleanInRadius(this.x, this.y, this.z, 2.7, 2.0, true, false);
        } else {
          this.spinYawAdd *= Math.max(0, 1 - dt * 14);
          const accel = this.onGround ? (mag > 0.1 ? 38.0 : 28.0) : (mag > 0.1 ? 18.0 : 5.0);
          const tx = mag > 0.1 ? dirX * targetSpeed : 0;
          const tz = mag > 0.1 ? dirZ * targetSpeed : 0;
          this.vx += (tx - this.vx) * Math.min(1, accel * dt / Math.max(4, targetSpeed));
          this.vz += (tz - this.vz) * Math.min(1, accel * dt / Math.max(4, targetSpeed));
          if (mag < 0.08 && Math.hypot(this.vx, this.vz) < 0.25) {
            this.vx = 0;
            this.vz = 0;
          }
          if (mag > 0.15) {
            const wantYaw = Math.atan2(dirX, dirZ);
            this.yaw += wrapAngle(wantYaw - this.yaw) * Math.min(1, dt * 12.5);
          }
        }
      }
    }

    // --- JUMP / TRIPLE JUMP / LONG JUMP / WALL KICK ---
    if (this.jumpBuf > 0) {
      if (this.coyote > 0) {
        this.jumpBuf = 0;
        this.coyote = 0;
        this.onGround = false;
        this.poundState = 0;
        if (input.action && hSpeed > 4.2) {
          // Mario 64 Long Jump!
          this.longJump = true;
          const fx = Math.sin(this.yaw);
          const fz = Math.cos(this.yaw);
          this.vx = fx * 15.6;
          this.vz = fz * 15.6;
          this.vy = 9.8;
          this.jumpChain = 0;
          this.audio.longJump();
          this.onEvent('jump', { x: this.x, y: this.y, z: this.z, chain: 2 });
        } else {
          // Triple Jump chain!
          this.jumpChain = (this.chainTimer > 0 && hSpeed > 2.6) ? Math.min(3, this.jumpChain + 1) : 1;
          this.chainTimer = 0;
          const vs = [0, 12.0, 14.3, 17.8];
          this.vy = vs[this.jumpChain];
          if (this.jumpChain === 3) {
            this.vx *= 1.15;
            this.vz *= 1.15;
          }
          this.audio.jump(this.jumpChain);
          this.onEvent('jump', { x: this.x, y: this.y, z: this.z, chain: this.jumpChain });
        }
      } else if (this.wallHit && this.y > this.groundY + 0.45) {
        // Wall Kick!
        this.jumpBuf = 0;
        this.wallKickLock = 0.16;
        this.poundState = 0;
        this.vx = this.wallNx * 9.5;
        this.vz = this.wallNz * 9.5;
        this.vy = 13.4;
        this.yaw = Math.atan2(this.wallNx, this.wallNz);
        this.audio.jump(2);
        this.onEvent('jump', { x: this.x, y: this.y, z: this.z, chain: 2 });
      }
    }

    if (jumpReleased && this.vy > 5.0 && !this.longJump) {
      this.vy *= 0.56;
    }

    // --- GRAVITY (apex hang + snappy fall!) ---
    if (!this.onGround && this.poundState === 0) {
      let g = 30.0;
      if (input.jump && Math.abs(this.vy) < 3.2) g *= 0.56;
      else if (this.vy < 0) g *= 1.38;
      this.vy = Math.max(-28.0, this.vy - g * dt);
    }

    // Triple jump somersault visual pitch
    if (!this.onGround && (this.jumpChain === 3 || this.longJump) && this.poundState === 0) {
      this.flipAngle += dt * (this.jumpChain === 3 ? 11.5 : 4.2);
    } else {
      this.flipAngle *= Math.max(0, 1 - dt * 16);
      if (Math.abs(this.flipAngle) < 0.04) this.flipAngle = 0;
    }

    // --- INTEGRATE & COLLIDE ---
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    const wall = this.world.resolveHorizontal(this, 0.45, 1.9);
    this.wallHit = wall.hitWall;
    this.wallNx = wall.wallNx;
    this.wallNz = wall.wallNz;

    this.y += this.vy * dt;
    const gr = this.world.getGroundAt(this.x, this.z, this.y + Math.max(0, -this.vy * dt), 1.05);
    this.groundY = gr.y;

    if (gr.y > -500 && this.y <= gr.y && this.vy <= 0.1) {
      const wasAir = !this.onGround;
      const wasPound = this.poundState === 2;
      this.y = gr.y;
      this.vy = 0;
      this.onGround = true;
      this.coyote = 0.12;
      this.longJump = false;
      this.poundState = 0;
      if (wasAir) {
        this.chainTimer = 0.28;
        if (wasPound) {
          this.audio.poundLand();
          this.onEvent('pound_land', { x: this.x, y: this.y + 0.15, z: this.z });
          this.cleanInRadius(this.x, this.y, this.z, 4.4, 2.2, true, false);
        } else {
          this.onEvent('land', { x: this.x, y: this.y, z: this.z });
        }
      }
      if (gr.surface !== 'void' && gr.y >= 0) {
        this.lastSafe = { x: this.x, y: gr.y + 0.05, z: this.z };
      }
    } else if (gr.y > -500 && this.onGround && this.y - gr.y <= 0.85) {
      // Smoothly glue down gentle ramps!
      this.y = gr.y;
      this.coyote = 0.12;
      this.lastSafe = { x: this.x, y: gr.y + 0.05, z: this.z };
    } else {
      this.onGround = false;
    }

    // --- JUMP PADS ---
    for (const pad of this.world.jumpPads) {
      if (Math.hypot(this.x - pad.x, this.z - pad.z) <= pad.r && Math.abs(this.y - pad.y) <= 0.9 && this.vy <= 3.0) {
        this.vy = pad.vy;
        this.onGround = false;
        this.poundState = 0;
        this.jumpChain = 3;
        this.audio.bounce();
        this.onEvent('bounce', { x: pad.x, y: pad.y + 0.3, z: pad.z });
      }
    }

    // --- OCEAN FALL RECOVERY ---
    if (this.y < -4.2) {
      this.hp = Math.max(1, this.hp - 1);
      this.x = this.lastSafe.x;
      this.y = this.lastSafe.y + 1.2;
      this.z = this.lastSafe.z;
      this.vx = 0;
      this.vz = 0;
      this.vy = 0;
      this.invuln = 1.4;
      this.audio.hurt();
      this.onEvent('splash', { x: this.x, y: this.y, z: this.z });
    }

    // --- AUTOMATIC 3D BROOM SWEEPING WHILE MOVING ---
    const movingNow = Math.hypot(this.vx, this.vz) > 0.8 || this.dashTimer > 0;
    if (movingNow || this.autoSweepCooldown <= 0) {
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      const autoHits = this.cleanInRadius(this.x + fx * 1.15, this.y, this.z + fz * 1.15, 2.35, 1.9, this.dashTimer > 0 || Math.hypot(this.vx, this.vz) > 4.0, true);
      if (autoHits > 0 && this.autoSweepCooldown <= 0) {
        this.autoSweepBurst = 0.28;
        this.autoSweepToggle = (this.autoSweepToggle + 1) % 2;
        this.autoSweepCooldown = 0.16;
        this.onEvent('sweep', { x: this.x + fx * 1.15, y: this.y + 0.45, z: this.z + fz * 1.15, heavy: false, auto: true });
      }
    }

    // --- UPDATE ROAMING ENEMIES & COLLISIONS ---
    for (const e of this.world.enemies) {
      if (e.defeated) {
        e.pop = Math.min(1, e.pop + dt * 4.0);
        continue;
      }
      e.phase += dt;
      const offset = Math.sin(e.phase * (e.speed / Math.max(1.5, e.patrol))) * e.patrol;
      if (e.patrolAxis === 'x') {
        e.x = e.startX + offset;
        e.dir = Math.cos(e.phase * (e.speed / Math.max(1.5, e.patrol))) >= 0 ? 1 : -1;
      } else {
        e.z = e.startZ + offset;
        e.dir = Math.cos(e.phase * (e.speed / Math.max(1.5, e.patrol))) >= 0 ? 1 : -1;
      }
      if (e.type === 'smog') e.y = e.startY + Math.sin(e.phase * 2.6) * (e.bob || 0.4);

      const d = Math.hypot(this.x - e.x, this.z - e.z);
      const dy = (this.y + 0.85) - (e.y + 0.6);
      if (d < 1.25 && Math.abs(dy) < 1.35) {
        if (this.poundState === 2 || (this.vy < -2.0 && this.y > e.y + 0.35)) {
          e.defeated = true;
          this.cleanedCount += 1;
          this.addCombo(320);
          this.vy = 11.2;
          this.poundState = 0;
          this.audio.enemyPop();
          this.onEvent('enemy', { x: e.x, y: e.y + 0.8, z: e.z });
        } else if (this.dashTimer > 0 || this.sweepTimer > 0 || this.autoSweepBurst > 0) {
          e.defeated = true;
          this.cleanedCount += 1;
          this.addCombo(300);
          this.audio.enemyPop();
          this.onEvent('enemy', { x: e.x, y: e.y + 0.8, z: e.z });
        } else if (this.invuln <= 0) {
          this.hp = Math.max(1, this.hp - 2);
          this.invuln = 1.3;
          this.hurtTimer = 0.28;
          const kx = (this.x - e.x) || 1;
          const kz = (this.z - e.z) || 0;
          const kl = Math.hypot(kx, kz) || 1;
          this.vx = (kx / kl) * 9.0;
          this.vz = (kz / kl) * 9.0;
          this.vy = 7.5;
          this.onGround = false;
          this.combo = 0;
          this.audio.hurt();
          this.onEvent('hurt', { x: this.x, y: this.y + 0.9, z: this.z });
        }
      }
    }

    // --- TRASH POP ANIM ---
    for (const d of this.world.trash) {
      if (d.cleaned && d.pop < 1) d.pop = Math.min(1, d.pop + dt * 4.5);
    }

    // --- RED COINS (8 unlocks Power Star #2!) ---
    for (const c of this.world.redCoins) {
      if (c.collected) continue;
      if (Math.hypot(this.x - c.x, this.z - c.z) < 1.55 && Math.abs((this.y + 1.0) - c.y) < 1.85) {
        c.collected = true;
        this.redCoinsCollected += 1;
        this.score += 500;
        this.hp = Math.min(this.maxHp, this.hp + 1);
        this.audio.redCoin(this.redCoinsCollected);
        this.onEvent('red_coin', { x: c.x, y: c.y, z: c.z, count: this.redCoinsCollected });
        if (this.redCoinsCollected >= 8 && !this.world.stars[1].unlocked) {
          this.world.stars[1].unlocked = true;
          this.audio.starSpawn();
          this.onEvent('star_spawn', { name: this.world.stars[1].name, x: this.world.stars[1].x, y: this.world.stars[1].y, z: this.world.stars[1].z });
        }
      }
    }

    // --- POWER STARS ---
    for (const st of this.world.stars) {
      if (!st.unlocked || st.collected) continue;
      if (Math.hypot(this.x - st.x, this.z - st.z) < 1.95 && Math.abs((this.y + 1.0) - st.y) < 2.2) {
        st.collected = true;
        this.starsCollected += 1;
        this.score += 2000;
        this.hp = this.maxHp;
        this.celebrateTimer = 2.6;
        this.audio.star();
        this.onEvent('star', { id: st.id, name: st.name, total: this.starsCollected, x: st.x, y: st.y, z: st.z });
        if (this.starsCollected >= 3) this.allStarsDone = true;
      }
    }

    // --- ANIMATION STATE ---
    const spd = Math.hypot(this.vx, this.vz);
    if (this.celebrateTimer > 0) this.anim = 'Celebrate';
    else if (this.dashTimer > 0) this.anim = 'SpinDash';
    else if (this.poundState > 0) this.anim = 'Pogo';
    else if (this.sweepTimer > 0) this.anim = this.sweepCombo === 3 ? 'SweepHeavy' : (this.sweepCombo === 2 ? 'Sweep2' : 'Sweep1');
    else if (!this.onGround) this.anim = this.vy > 1.2 ? 'Jump' : 'Fall';
    else if (this.autoSweepBurst > 0) this.anim = this.autoSweepToggle === 0 ? 'Sweep1' : 'Sweep2';
    else if (spd > 3.6) this.anim = 'AutoSweepRun';
    else if (spd > 0.6) this.anim = 'Walk';
    else this.anim = 'Idle';
  }
}
