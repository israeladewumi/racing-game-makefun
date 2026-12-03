// Synthesized WebAudio: engine note tied to revs, tyre skid noise, countdown
// beeps and a finish jingle. No audio files; everything is oscillators and noise.

export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a low-pass filter.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
    // Skid: looped filtered noise.
    const len = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 1.4;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.skidGain);
    this.skidGain.connect(this.master);
    noise.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  /** revs 0..1, skidAmount 0..1, racing whether the engine should be audible. */
  update(revs, skidAmount, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 55 + revs * 215;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + revs * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + revs * 0.045 : 0, t, 0.1);
    this.skidGain.gain.setTargetAtTime(Math.min(0.16, skidAmount * 0.16), t, 0.06);
  }

  beep(freq, seconds, type = 'sine', gain = 0.16) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  countdownTick(final) {
    this.beep(final ? 880 : 440, final ? 0.4 : 0.16, 'square', 0.12);
  }

  scrape() {
    this.beep(180, 0.08, 'sawtooth', 0.07);
  }

  lapChime() {
    this.beep(660, 0.12, 'sine', 0.14);
    setTimeout(() => this.beep(990, 0.18, 'sine', 0.14), 110);
  }

  finishJingle() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => setTimeout(() => this.beep(n, 0.3, 'triangle', 0.16), i * 140));
  }
}
