import type { AudioSettings, RadioMode, SurfaceType, WeatherType } from './types';

function createNoiseBuffer(ctx: AudioContext, seconds = 2.5): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

// Nostalgic Soviet minor-key melodies (frequencies in Hz, zero external MP3s!)
const CASSETTE_ARP = [
  220, 261.63, 329.63, 261.63, 196, 246.94, 293.66, 246.94,
  174.61, 220, 261.63, 220, 164.81, 196, 246.94, 196,
];
const RETRO_CHORDS: number[][] = [
  [220, 261.63, 329.63], // Am
  [174.61, 220, 261.63], // F
  [196, 246.94, 293.66], // G
  [164.81, 196, 246.94], // Em
];

export class TaigaAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private snowGain: GainNode | null = null;
  private snowFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private chainGain: GainNode | null = null;
  private chainFilter: BiquadFilterNode | null = null;
  private winchGain: GainNode | null = null;
  private winchOsc: OscillatorNode | null = null;

  // Retro Car Radio / Cassette deck nodes
  private radioStaticGain: GainNode | null = null;
  private radioStaticFilter: BiquadFilterNode | null = null;
  private radioNoteTimer = 0;
  private radioStep = 0;
  private radioMode: RadioMode = 'off';

  private noiseBuf: AudioBuffer | null = null;
  private settings: AudioSettings = {
    muted: false,
    masterVolume: 0.75,
    engineVolume: 0.8,
    sfxVolume: 0.85,
  };
  private lastBoost = 0;
  private limiterPhase = 0;
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return;
      const ctx = new AudioCtor();
      this.ctx = ctx;
      this.noiseBuf = createNoiseBuffer(ctx, 3.0);

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.ratio.value = 6;
      compressor.connect(ctx.destination);

      const master = ctx.createGain();
      master.gain.value = this.settings.muted ? 0 : this.settings.masterVolume;
      master.connect(compressor);
      this.masterGain = master;

      // Engine synth
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 340;
      engFilter.Q.value = 2.4;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;
      engFilter.connect(engGain);
      engGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 46;
      osc1.connect(engFilter);
      osc1.start();

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 92;
      const o2g = ctx.createGain();
      o2g.gain.value = 0.45;
      osc2.connect(o2g);
      o2g.connect(engFilter);
      osc2.start();

      const oscSub = ctx.createOscillator();
      oscSub.type = 'sine';
      oscSub.frequency.value = 23;
      const subG = ctx.createGain();
      subG.gain.value = 0.35;
      oscSub.connect(subG);
      subG.connect(engGain);
      oscSub.start();

      this.engineFilter = engFilter;
      this.engineGain = engGain;
      this.osc1 = osc1;
      this.osc2 = osc2;
      this.oscSub = oscSub;

      // Turbo whine
      const tOsc = ctx.createOscillator();
      tOsc.type = 'sine';
      tOsc.frequency.value = 2400;
      const tGain = ctx.createGain();
      tGain.gain.value = 0;
      tOsc.connect(tGain);
      tGain.connect(master);
      tOsc.start();
      this.turboOsc = tOsc;
      this.turboGain = tGain;

      // Tire snow crunch loop
      const snowSrc = ctx.createBufferSource();
      snowSrc.buffer = this.noiseBuf;
      snowSrc.loop = true;
      const snowFilter = ctx.createBiquadFilter();
      snowFilter.type = 'bandpass';
      snowFilter.frequency.value = 950;
      snowFilter.Q.value = 0.9;
      const snowGain = ctx.createGain();
      snowGain.gain.value = 0;
      snowSrc.connect(snowFilter);
      snowFilter.connect(snowGain);
      snowGain.connect(master);
      snowSrc.start();
      this.snowFilter = snowFilter;
      this.snowGain = snowGain;

      // Wind howl loop
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = this.noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 260;
      windFilter.Q.value = 2.2;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Tire chain clatter loop
      const chainSrc = ctx.createBufferSource();
      chainSrc.buffer = this.noiseBuf;
      chainSrc.loop = true;
      const chainFilter = ctx.createBiquadFilter();
      chainFilter.type = 'highpass';
      chainFilter.frequency.value = 2600;
      const chainGain = ctx.createGain();
      chainGain.gain.value = 0;
      chainSrc.connect(chainFilter);
      chainFilter.connect(chainGain);
      chainGain.connect(master);
      chainSrc.start();
      this.chainFilter = chainFilter;
      this.chainGain = chainGain;

      // Winch electric motor whine
      const wOsc = ctx.createOscillator();
      wOsc.type = 'sawtooth';
      wOsc.frequency.value = 195;
      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'bandpass';
      wFilter.frequency.value = 540;
      const wGain = ctx.createGain();
      wGain.gain.value = 0;
      wOsc.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(master);
      wOsc.start();
      this.winchOsc = wOsc;
      this.winchGain = wGain;

      // Retro radio static / tape hiss loop
      const rSrc = ctx.createBufferSource();
      rSrc.buffer = this.noiseBuf;
      rSrc.loop = true;
      const rFilter = ctx.createBiquadFilter();
      rFilter.type = 'bandpass';
      rFilter.frequency.value = 1450;
      rFilter.Q.value = 0.8;
      const rGain = ctx.createGain();
      rGain.gain.value = 0;
      rSrc.connect(rFilter);
      rFilter.connect(rGain);
      rGain.connect(master);
      rSrc.start();
      this.radioStaticFilter = rFilter;
      this.radioStaticGain = rGain;

      this.initialized = true;
    } catch {
      // Ignore audio failures in restricted browsers
    }
  }

  public setSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        settings.muted ? 0 : settings.masterVolume,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public setRadioMode(mode: RadioMode): void {
    this.radioMode = mode;
    this.radioNoteTimer = 0;
  }

  private playRadioNote(freq: number, dur: number, vol: number, type: OscillatorType): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    // Warm analog tape flutter
    osc.frequency.linearRampToValueAtTime(freq * (1 + (Math.random() - 0.5) * 0.008), t + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 980;
    filter.Q.value = 0.9;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  public update(params: {
    dt: number;
    engineRunning: boolean;
    rpm: number;
    redlineRpm: number;
    throttle: number;
    speedKmh: number;
    slip: number;
    surface: SurfaceType;
    hasTurbo: boolean;
    turboBoost: number;
    chainsEquipped: boolean;
    winchActive: boolean;
    weather: WeatherType;
    paused: boolean;
    cockpit: boolean;
    isDiesel?: boolean;
  }): void {
    if (!this.initialized || !this.ctx || !this.engineGain) return;
    const t = this.ctx.currentTime;
    const muteFactor = params.paused || this.settings.muted ? 0 : 1;
    const engVol = this.settings.engineVolume * muteFactor;
    const sfxVol = this.settings.sfxVolume * muteFactor;
    const cabinMuffle = params.cockpit ? 0.62 : 1.0;

    // Engine pitch & rev limiter stutter (deep heavy growl for Soviet diesel trucks!)
    const rpmNorm = Math.max(0.12, Math.min(1.08, params.rpm / params.redlineRpm));
    let limiterCut = 1;
    if (params.engineRunning && params.rpm > params.redlineRpm * 0.96 && params.throttle > 0.3) {
      this.limiterPhase += params.dt * (params.isDiesel ? 18 : 28);
      limiterCut = Math.sin(this.limiterPhase) > 0 ? 1 : 0.15;
    }
    const baseFreq = params.isDiesel
      ? 18 + rpmNorm * 78
      : 26 + rpmNorm * 145;
    this.osc1?.frequency.setTargetAtTime(baseFreq, t, 0.03);
    this.osc2?.frequency.setTargetAtTime(baseFreq * (params.isDiesel ? 1.5 : 2.01), t, 0.03);
    this.oscSub?.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.03);
    this.engineFilter?.frequency.setTargetAtTime(
      ((params.isDiesel ? 165 : 220) + rpmNorm * (params.isDiesel ? 520 : 950) + params.throttle * 420) * cabinMuffle,
      t,
      0.04
    );
    const targetEng = params.engineRunning
      ? (0.08 + params.throttle * 0.12 + rpmNorm * 0.08) * engVol * limiterCut
      : 0;
    this.engineGain.gain.setTargetAtTime(targetEng, t, 0.04);

    // Turbo spool whine + blow-off
    if (params.hasTurbo && params.engineRunning) {
      const boost = Math.max(0, Math.min(1.2, params.turboBoost));
      this.turboOsc?.frequency.setTargetAtTime(1900 + boost * 2400, t, 0.05);
      this.turboGain?.gain.setTargetAtTime(boost * 0.045 * engVol * cabinMuffle, t, 0.05);
      if (this.lastBoost > 0.52 && boost < this.lastBoost - 0.14 && params.throttle < 0.25) {
        this.playBlowOff(Math.min(1, this.lastBoost));
      }
      this.lastBoost = boost;
    } else {
      this.turboGain?.gain.setTargetAtTime(0, t, 0.05);
      this.lastBoost = 0;
    }

    // Tire crunch / ice hiss
    const speedNorm = Math.min(1, Math.abs(params.speedKmh) / 70);
    const slipBoost = Math.min(1, params.slip * 0.9);
    const snowFreq =
      params.surface === 'ice'
        ? 2200 + speedNorm * 1400
        : params.surface === 'asphalt'
        ? 820 + speedNorm * 680
        : params.surface === 'gravel'
        ? 680 + speedNorm * 520
        : params.surface === 'deep_snow'
        ? 520 + speedNorm * 400
        : 920 + speedNorm * 650;
    this.snowFilter?.frequency.setTargetAtTime(snowFreq * cabinMuffle, t, 0.06);
    const snowVol = Math.min(0.28, (speedNorm * 0.09 + slipBoost * 0.18) * sfxVol);
    this.snowGain?.gain.setTargetAtTime(snowVol, t, 0.06);

    // Chains clatter
    const chainAmp =
      params.chainsEquipped && Math.abs(params.speedKmh) > 2
        ? Math.min(0.08, speedNorm * 0.065) * sfxVol * cabinMuffle
        : 0;
    this.chainGain?.gain.setTargetAtTime(chainAmp, t, 0.06);
    this.chainFilter?.frequency.setTargetAtTime(1900 + speedNorm * 1600, t, 0.06);

    // Wind howl + Need for Speed high-speed air rush surge (> 65 km/h)
    const weatherWind =
      params.weather === 'blizzard' ? 1.0 : params.weather === 'snow' ? 0.38 : 0.14;
    const nfsRush = Math.max(0, Math.min(1, (Math.abs(params.speedKmh) - 65) / 85));
    const windLevel =
      (weatherWind * 0.14 + speedNorm * 0.09 + nfsRush * nfsRush * 0.2) * sfxVol * cabinMuffle;
    this.windFilter?.frequency.setTargetAtTime(
      190 + weatherWind * 290 + speedNorm * 240 + nfsRush * 680,
      t,
      0.12
    );
    this.windGain?.gain.setTargetAtTime(windLevel, t, 0.12);

    // Winch motor
    if (params.winchActive) {
      this.winchOsc?.frequency.setTargetAtTime(180 + Math.sin(t * 24) * 14, t, 0.03);
      this.winchGain?.gain.setTargetAtTime(0.09 * sfxVol, t, 0.04);
    } else {
      this.winchGain?.gain.setTargetAtTime(0, t, 0.05);
    }

    // Retro Car Radio / Cassette deck
    if (this.radioStaticGain && this.radioStaticFilter) {
      const radioActive = this.radioMode !== 'off' && muteFactor > 0;
      const staticLvl =
        !radioActive
          ? 0
          : this.radioMode === 'static'
          ? 0.055 * sfxVol
          : 0.012 * sfxVol;
      this.radioStaticGain.gain.setTargetAtTime(staticLvl, t, 0.1);
      this.radioStaticFilter.frequency.setTargetAtTime(
        this.radioMode === 'static' ? 1100 + Math.sin(t * 1.7) * 520 : 2800,
        t,
        0.15
      );

      if (radioActive && (this.radioMode === 'cassette' || this.radioMode === 'retro')) {
        this.radioNoteTimer -= params.dt;
        if (this.radioNoteTimer <= 0) {
          if (this.radioMode === 'cassette') {
            const freq = CASSETTE_ARP[this.radioStep % CASSETTE_ARP.length];
            this.playRadioNote(freq, 0.36, 0.055 * sfxVol, 'triangle');
            if (this.radioStep % 4 === 0) {
              this.playRadioNote(freq * 0.5, 0.72, 0.045 * sfxVol, 'sawtooth');
            }
            this.radioNoteTimer = 0.28;
          } else {
            const chord = RETRO_CHORDS[this.radioStep % RETRO_CHORDS.length];
            for (const cf of chord) {
              this.playRadioNote(cf, 1.85, 0.025 * sfxVol, 'sine');
            }
            this.radioNoteTimer = 1.65;
          }
          this.radioStep++;
        }
      }
    }
  }

  public playBranchSnap(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const vol = this.settings.sfxVolume;
    // 3 quick dry wooden snaps
    for (let i = 0; i < 3; i++) {
      const start = t + i * 0.055 + Math.random() * 0.02;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1600 + Math.random() * 1400;
      f.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24 * vol, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.065);
      src.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      src.start(start);
      src.stop(start + 0.075);
    }
  }

  public playImpact(strength01: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.settings.muted) return;
    const s = Math.max(0.15, Math.min(1, strength01)) * this.settings.sfxVolume;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45 * s, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.27);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 950;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.28 * s, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    n.connect(f);
    f.connect(ng);
    ng.connect(this.masterGain);
    n.start(t);
    n.stop(t + 0.2);
  }

  public playGearShift(): void {
    if (!this.ctx || !this.masterGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.06);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11 * this.settings.sfxVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  public playClick(high = false): void {
    if (!this.ctx || !this.masterGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(high ? 520 : 280, t);
    osc.frequency.exponentialRampToValueAtTime(high ? 320 : 160, t + 0.05);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12 * this.settings.sfxVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playStall(): void {
    if (!this.ctx || !this.masterGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(78, t);
    osc.frequency.exponentialRampToValueAtTime(18, t + 0.35);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 240;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22 * this.settings.engineVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(f);
    f.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  public playStarter(): void {
    if (!this.ctx || !this.masterGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.linearRampToValueAtTime(195, t + 0.14);
    osc.frequency.linearRampToValueAtTime(150, t + 0.24);
    osc.frequency.linearRampToValueAtTime(240, t + 0.4);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 460;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14 * this.settings.engineVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(f);
    f.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.48);
  }

  public playBlowOff(strength: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(3400, t);
    f.frequency.exponentialRampToValueAtTime(1400, t + 0.26);
    f.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14 * strength * this.settings.engineVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    src.connect(f);
    f.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.3);
  }

  public playDeliverySuccess(): void {
    if (!this.ctx || !this.masterGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.085);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.085);
      g.gain.linearRampToValueAtTime(0.16 * this.settings.sfxVolume, t + i * 0.085 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.085 + 0.36);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t + i * 0.085);
      osc.stop(t + i * 0.085 + 0.4);
    });
  }

  public dispose(): void {
    try {
      this.osc1?.stop();
      this.osc2?.stop();
      this.oscSub?.stop();
      this.turboOsc?.stop();
      this.winchOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
