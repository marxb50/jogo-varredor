/** Web Audio procedural SFX for Colina da Barreira 64 (Mario 64-inspired chimes & fanfare). */
export class Audio64 {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, freqEnd, dur, type = 'triangle', gainPeak = 0.14, delay = 0) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (freqEnd && freqEnd !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur = 0.12, gainPeak = 0.08, delay = 0) {
    if (this.muted || !this.ctx) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1400;
    const g = this.ctx.createGain();
    const t0 = this.ctx.currentTime + delay;
    g.gain.setValueAtTime(gainPeak, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.ctx.destination);
    src.start(t0);
  }

  jump(chain = 1) {
    this.unlock();
    if (chain === 1) {
      this.tone(260, 520, 0.14, 'triangle', 0.14);
    } else if (chain === 2) {
      this.tone(330, 680, 0.16, 'triangle', 0.15);
      this.tone(495, 880, 0.14, 'sine', 0.08, 0.03);
    } else {
      // Triple Jump joyful yahoo-style triad!
      this.tone(392, 784, 0.18, 'triangle', 0.16);
      this.tone(523, 1046, 0.22, 'sine', 0.12, 0.04);
      this.tone(784, 1318, 0.20, 'sine', 0.08, 0.08);
    }
  }

  longJump() {
    this.unlock();
    this.tone(240, 660, 0.22, 'sawtooth', 0.06);
    this.tone(360, 740, 0.22, 'triangle', 0.13);
  }

  poundStart() {
    this.unlock();
    this.tone(580, 220, 0.18, 'sine', 0.12);
  }

  poundLand() {
    this.unlock();
    this.tone(150, 48, 0.28, 'triangle', 0.22);
    this.noise(0.18, 0.13);
  }

  sweep(heavy = false) {
    this.unlock();
    this.noise(heavy ? 0.18 : 0.10, heavy ? 0.12 : 0.07);
    this.tone(heavy ? 320 : 420, heavy ? 160 : 240, heavy ? 0.16 : 0.09, 'triangle', 0.06);
  }

  clean(combo = 1) {
    this.unlock();
    const base = 520 + Math.min(combo, 10) * 45;
    this.tone(base, base * 1.25, 0.12, 'sine', 0.11);
    this.tone(base * 1.5, base * 1.5, 0.10, 'triangle', 0.05, 0.04);
  }

  redCoin(count = 1) {
    this.unlock();
    const scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5];
    const f = scale[Math.min(scale.length - 1, Math.max(0, count - 1))];
    this.tone(f, f * 1.01, 0.18, 'square', 0.05);
    this.tone(f * 1.5, f * 1.5, 0.24, 'sine', 0.10, 0.05);
  }

  starSpawn() {
    this.unlock();
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone(f, f * 1.01, 0.26, 'triangle', 0.11, i * 0.07);
    });
  }

  star() {
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5, 1567.98];
    const delays = [0, 0.09, 0.18, 0.28, 0.42, 0.50, 0.60, 0.72];
    notes.forEach((f, i) => {
      this.tone(f, f * 1.005, i === notes.length - 1 ? 0.65 : 0.22, 'triangle', 0.14, delays[i]);
      this.tone(f * 0.5, f * 0.5, 0.22, 'sine', 0.07, delays[i]);
    });
  }

  bounce() {
    this.unlock();
    this.tone(220, 880, 0.24, 'sine', 0.15);
    this.tone(330, 1100, 0.18, 'triangle', 0.08, 0.04);
  }

  enemyPop() {
    this.unlock();
    this.tone(300, 740, 0.12, 'square', 0.06);
    this.noise(0.08, 0.06);
  }

  hurt() {
    this.unlock();
    this.tone(220, 95, 0.26, 'sawtooth', 0.12);
  }
}
