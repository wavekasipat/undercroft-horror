// audio.js — procedural WebAudio: the drone, the creaks, the heartbeat, the sting.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.droneNodes = null;
    this.lastCreak = 0;
    this.nextCreakIn = 7;
    this.lastBeat = 0;
  }

  // Called on the first user gesture; browsers refuse audio before one.
  init() {
    if (this.ctx || this.muted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);
    this.startDrone();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.7;
  }

  startDrone() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    gain.connect(this.master);
    for (const [freq, detune] of [[46, 0], [46.7, 4], [92.5, -3]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(gain);
      osc.start();
    }
    // Air: filtered noise, barely there.
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    const nGain = ctx.createGain();
    nGain.gain.value = 0.014;
    noise.connect(filter).connect(nGain).connect(this.master);
    noise.start();
    this.droneNodes = { gain };
  }

  burst(duration, freqStart, freqEnd, type, volume) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  creak(tNow) {
    if (tNow - this.lastCreak < this.nextCreakIn) return;
    this.lastCreak = tNow;
    this.nextCreakIn = 5 + Math.random() * 12;
    this.burst(0.6 + Math.random() * 0.8, 180 + Math.random() * 240, 60, 'sawtooth', 0.02);
  }

  heartbeatFor(tNow, dist, nearDist, farDist) {
    const closeness = 1 - Math.min(1, Math.max(0, dist - nearDist) / (farDist - nearDist));
    if (closeness <= 0.02) return;
    const interval = 1.15 - closeness * 0.7;
    if (tNow - this.lastBeat < interval) return;
    this.lastBeat = tNow;
    this.burst(0.09, 58, 40, 'sine', 0.05 + closeness * 0.14);
    setTimeout(() => this.burst(0.08, 52, 36, 'sine', 0.04 + closeness * 0.11), 140);
  }

  creatureSeen() {
    this.burst(0.5, 1200, 210, 'sawtooth', 0.06);
    this.burst(0.4, 660, 118, 'square', 0.03);
  }

  playerHurt() {
    this.burst(0.35, 300, 90, 'square', 0.1);
    this.burst(0.2, 90, 40, 'sine', 0.12);
  }

  pickupFuse() { this.burst(0.18, 520, 780, 'triangle', 0.06); }
  pickupBattery() { this.burst(0.14, 300, 470, 'triangle', 0.05); }
  breakerRefuse() { this.burst(0.22, 140, 90, 'square', 0.05); }
  powerRestored() {
    this.burst(1.4, 60, 240, 'sawtooth', 0.08);
    this.burst(0.9, 240, 480, 'sine', 0.05);
  }
  torchDies() { this.burst(0.5, 500, 60, 'triangle', 0.05); }
  escapeSting() {
    this.burst(1.2, 240, 720, 'sine', 0.07);
    this.burst(1.6, 120, 360, 'triangle', 0.05);
  }
}

import { TUNING } from './config.js';
