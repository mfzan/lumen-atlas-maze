// Tiny WebAudio synth: no audio files, every sound is a few oscillators.
// A soft bell for the rotating walls, plucks for star-ink, a dawn chord.

export class BellSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  wake() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }

  tone(freq, seconds, type = "sine", gain = 0.08, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  step() { this.tone(190 + Math.random() * 40, 0.05, "triangle", 0.015); }
  ink(combo) { this.tone(660 * Math.pow(1.059, Math.min(combo, 12)), 0.16, "sine", 0.06); }
  key() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.22, "triangle", 0.06, i * 0.07)); }
  relic() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, "sine", 0.055, i * 0.08)); }
  bellWarning() { this.tone(392, 0.5, "sine", 0.05); this.tone(587, 0.5, "sine", 0.03); }
  bellToll() { this.tone(196, 1.4, "sine", 0.11); this.tone(294, 1.1, "sine", 0.05); this.tone(392, 0.8, "sine", 0.03); }
  hurt() { this.tone(220, 0.28, "sawtooth", 0.05, 0, 110); }
  portal() { this.tone(330, 0.35, "sine", 0.06, 0, 990); }
  thorn() { this.tone(140, 0.18, "square", 0.04, 0, 90); }
  gateLocked() { this.tone(164, 0.2, "square", 0.04); this.tone(155, 0.25, "square", 0.04, 0.12); }
  floorClear() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.45, "triangle", 0.06, i * 0.1)); }
  dawnChord() { [262, 330, 392, 523, 659].forEach((f, i) => this.tone(f, 1.6, "sine", 0.06, i * 0.14)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, "triangle", 0.06, i * 0.18)); }
  upgrade() { this.tone(784, 0.25, "triangle", 0.06); this.tone(1046, 0.35, "triangle", 0.05, 0.09); }
}
