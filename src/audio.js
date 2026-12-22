/**
 * Procedural Web Audio synthesizer for Faxineiro Acrobático — Remaster.
 * Upbeat groove music + ascending combo chimes + juicy broom sweep whooshes.
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.musicTimer = null;
    this.step = 0;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.28;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.startMusic();
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  noiseBuffer(dur = 0.2) {
    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  tone(freq, dur, type = 'triangle', vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  whoosh(fStart, fEnd, dur = 0.16, vol = 0.24) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(dur + 0.05);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 1.6;
    flt.frequency.setValueAtTime(fStart, t0);
    flt.frequency.exponentialRampToValueAtTime(Math.max(80, fEnd), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.04);
  }

  playJump(isDouble = false) {
    this.tone(isDouble ? 330 : 220, 0.14, 'triangle', 0.22, isDouble ? 680 : 480);
  }

  playSweep(hit = 1) {
    const pitch = [520, 680, 920][Math.min(2, hit - 1)];
    this.whoosh(pitch * 0.45, pitch * 2.1, hit === 3 ? 0.24 : 0.15, hit === 3 ? 0.30 : 0.22);
    if (hit === 3) this.tone(240, 0.16, 'sawtooth', 0.12, 110);
  }

  playSpinDash() {
    this.whoosh(360, 1900, 0.24, 0.28);
    this.tone(392, 0.22, 'sawtooth', 0.10, 784);
  }

  playPogo() {
    this.tone(180, 0.18, 'sine', 0.26, 620);
    this.whoosh(400, 1200, 0.10, 0.14);
  }

  playClean(combo = 1) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const base = scale[(Math.max(1, combo) - 1) % scale.length];
    this.tone(base, 0.12, 'sine', 0.18, base * 1.06);
    this.tone(base * 1.5, 0.14, 'triangle', 0.10, null, 0.03);
  }

  playEnemyHit() {
    this.whoosh(900, 220, 0.14, 0.25);
    this.tone(190, 0.16, 'square', 0.14, 70);
  }

  playSuper() {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.28, 'triangle', 0.18, n * 1.02, i * 0.045));
    this.whoosh(240, 2400, 0.45, 0.30);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.1, 0.2, 0.32, 0.46, 0.56];
    notes.forEach((n, i) => this.tone(n, 0.24, 'triangle', 0.20, null, times[i]));
  }

  playHurt() {
    this.tone(240, 0.22, 'sawtooth', 0.16, 95);
  }

  startMusic() {
    if (this.musicTimer) return;
    const bass = [130.81, 0, 146.83, 0, 164.81, 0, 196.0, 0, 174.61, 0, 164.81, 0, 146.83, 0, 110.0, 123.47];
    const lead = [523.25, 0, 659.25, 0, 783.99, 659.25, 0, 587.33, 523.25, 0, 440, 523.25, 587.33, 0, 493.88, 0];
    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
      const i = this.step++ % 16;
      if (bass[i]) this.tone(bass[i], 0.17, 'triangle', 0.055);
      if (lead[i]) this.tone(lead[i], 0.13, 'square', 0.022);
      if (i % 4 === 2) this.whoosh(2400, 3800, 0.04, 0.03);
    }, 155);
  }
}

export const sound = new SoundEngine();
