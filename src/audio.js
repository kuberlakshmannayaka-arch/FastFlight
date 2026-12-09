/**
 * Procedural Web Audio synthesizer for soft, soothing ambient drone rotor hum
 * and gentle wind rush modulated by airspeed and climb rate.
 */
export class DroneAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.initialized = false;

    this.masterGain = null;
    this.rotorGain = null;
    this.rotorFilter = null;
    this.oscA = null;
    this.oscB = null;
    this.oscSub = null;

    this.windGain = null;
    this.windFilter = null;
    this.windSource = null;
    this.profile = 'rotor';
  }

  setProfile(profile) {
    this.profile = profile || 'rotor';
    if (!this.initialized || !this.oscA || !this.oscB) return;
    if (this.profile === 'jet') {
      this.oscA.type = 'sine';
      this.oscB.type = 'triangle';
    } else if (this.profile === 'prop') {
      this.oscA.type = 'sawtooth';
      this.oscB.type = 'triangle';
    } else {
      this.oscA.type = 'triangle';
      this.oscB.type = 'triangle';
    }
  }

  _initGraph() {
    if (this.initialized) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master output gain (starts silent for click-free fade-in)
    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.masterGain.connect(ctx.destination);

    // Warm low-pass filter for rotor oscillators
    this.rotorFilter = ctx.createBiquadFilter();
    this.rotorFilter.type = 'lowpass';
    this.rotorFilter.frequency.setValueAtTime(280, ctx.currentTime);
    this.rotorFilter.Q.setValueAtTime(0.7, ctx.currentTime);

    this.rotorGain = ctx.createGain();
    this.rotorGain.gain.setValueAtTime(0.24, ctx.currentTime);
    this.rotorFilter.connect(this.rotorGain);
    this.rotorGain.connect(this.masterGain);

    // Dual slightly detuned triangle oscillators + warm sine sub-octave
    const oscAGain = ctx.createGain();
    oscAGain.gain.value = 0.22;
    this.oscA = ctx.createOscillator();
    this.oscA.type = 'triangle';
    this.oscA.frequency.setValueAtTime(92, ctx.currentTime);
    this.oscA.connect(oscAGain);
    oscAGain.connect(this.rotorFilter);

    const oscBGain = ctx.createGain();
    oscBGain.gain.value = 0.18;
    this.oscB = ctx.createOscillator();
    this.oscB.type = 'triangle';
    this.oscB.frequency.setValueAtTime(93.8, ctx.currentTime);
    this.oscB.connect(oscBGain);
    oscBGain.connect(this.rotorFilter);

    const subGain = ctx.createGain();
    subGain.gain.value = 0.38;
    this.oscSub = ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.setValueAtTime(46, ctx.currentTime);
    this.oscSub.connect(subGain);
    subGain.connect(this.rotorFilter);

    this.oscA.start();
    this.oscB.start();
    this.oscSub.start();

    // Soft procedural pink-filtered noise for ambient air rush
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08;
    }

    this.windSource = ctx.createBufferSource();
    this.windSource.buffer = noiseBuffer;
    this.windSource.loop = true;

    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.setValueAtTime(220, ctx.currentTime);
    this.windFilter.Q.setValueAtTime(0.5, ctx.currentTime);

    this.windGain = ctx.createGain();
    this.windGain.gain.setValueAtTime(0.06, ctx.currentTime);

    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    this.windSource.start();

    this.initialized = true;
  }

  async setEnabled(nextEnabled) {
    this.enabled = Boolean(nextEnabled);

    if (this.enabled) {
      this._initGraph();
      if (!this.ctx) {
        this.enabled = false;
        return false;
      }
      if (this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          // Ignore resume errors outside user gesture
        }
      }
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(0.28, now, 0.14);
    } else if (this.initialized && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.09);
    }

    return this.enabled;
  }

  async toggle() {
    return this.setEnabled(!this.enabled);
  }

  update(speed, climbRate) {
    if (!this.enabled || !this.initialized || !this.ctx) return;

    const now = this.ctx.currentTime;
    const speedNorm = Math.min(speed / 26, 1.3);
    const climbLoad = Math.max(-0.4, Math.min(climbRate / 12, 1.0));

    let baseFreq = 88 + speedNorm * 28 + Math.max(0, climbLoad) * 20 + climbLoad * 5;
    let rotorCutoff = 230 + speedNorm * 190 + Math.max(0, climbLoad) * 140;
    let rotorVol = 0.2 + speedNorm * 0.08 + Math.max(0, climbLoad) * 0.06;
    let windCutoff = 180 + speedNorm * 460;
    let windVol = 0.04 + speedNorm * 0.24;

    if (this.profile === 'jet') {
      baseFreq = 135 + speedNorm * 85 + Math.max(0, climbLoad) * 26;
      rotorCutoff = 320 + speedNorm * 360;
      rotorVol = 0.14 + speedNorm * 0.12;
      windCutoff = 260 + speedNorm * 620;
      windVol = 0.08 + speedNorm * 0.28;
    } else if (this.profile === 'prop') {
      baseFreq = 54 + speedNorm * 24 + Math.max(0, climbLoad) * 12;
      rotorCutoff = 175 + speedNorm * 150;
      rotorVol = 0.22 + speedNorm * 0.09;
      windCutoff = 200 + speedNorm * 380;
    }

    this.oscA.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.oscB.frequency.setTargetAtTime(baseFreq * 1.018, now, 0.08);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.08);

    this.rotorFilter.frequency.setTargetAtTime(rotorCutoff, now, 0.1);
    this.rotorGain.gain.setTargetAtTime(rotorVol, now, 0.1);

    this.windFilter.frequency.setTargetAtTime(windCutoff, now, 0.12);
    this.windGain.gain.setTargetAtTime(windVol, now, 0.12);
  }

  playRingChime() {
    if (!this.enabled || !this.initialized || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const notes = [523.25, 783.99]; // C5 + G5 airy fifth

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
      gain.gain.linearRampToValueAtTime(0.09, now + idx * 0.045 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.95);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 1.0);
    });
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
