import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { MathUtils } from 'three';
import { useGameStore } from '../../state/gameStore';
import { isGameKey } from '../input/movement';
import type { GameRuntime } from '../runtime';

// Audio runs on its own clock. Trigger transients from the same contacts
// that launch the spray, never from a timer tied to a particular replay.
class Soundscape {
  readonly ctx = new AudioContext();
  private master = this.ctx.createGain();
  private surface = this.ctx.createBiquadFilter();
  private surf = this.ctx.createGain();
  private rain = this.ctx.createGain();
  private lastThunder = -100;
  private deep = this.ctx.createGain();
  private song = this.ctx.createGain();
  private whale = this.ctx.createStereoPanner();
  private noise = this.ctx.createBuffer(
    1,
    this.ctx.sampleRate * 5,
    this.ctx.sampleRate,
  );
  private lastImpact = 0;
  private start = -1;
  private crash = -10;
  private nextClick = 0;
  private ringHit = -100;
  private playerCall = -100;
  private whistle = -100;
  private pulse = -10;
  private breath = 0;
  private stroke = 0;
  private foot = 0;
  private leaves = this.ctx.createGain();
  private spring = this.ctx.createGain();
  private below = false;
  private whoosh = 0;

  constructor() {
    const ctx = this.ctx;
    this.master.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 5;
    this.master.connect(limiter).connect(ctx.destination);
    this.surface.type = 'lowpass';
    this.surface.connect(this.master);
    this.song.gain.value = this.surf.gain.value = this.deep.gain.value = 0;
    this.song.connect(this.whale).connect(this.master);
    this.surf.connect(this.surface);
    this.deep.connect(this.master);
    this.rain.gain.value = 0;
    this.rain.connect(this.surface);
    this.spring.gain.value = 0;
    this.spring.connect(this.surface);
    this.wind(this.spring, 2400, -0.17);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.leaves.gain.value = 0;
    this.leaves.connect(this.surface);
    this.wind(this.leaves, 3600, -0.8);
    this.wind(this.leaves, 4600, 0.8);
    this.wind(this.surf, 650, -0.73);
    this.wind(this.surf, 960, 0.71);
    this.wind(this.deep, 137, 0);
    this.wind(this.rain, 4700, -0.69);
    this.wind(this.rain, 6100, 0.64);
    void this.loadSong();
  }
  private async loadSong() {
    try {
      const data = await fetch(import.meta.env.BASE_URL + 'audio/humpback.mp3');
      if (!data.ok) return;
      const buffer = await this.ctx.decodeAudioData(await data.arrayBuffer());
      if (this.ctx.state === 'closed') return;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(this.song);
      source.start();
    } catch {
      // The procedural mix can still play if the recording is unavailable.
    }
  }
  private wind(out: AudioNode, hz: number, pan: number) {
    const c = this.ctx,
      src = c.createBufferSource(),
      tone = c.createBiquadFilter(),
      p = c.createStereoPanner();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = 0.93 + pan * 0.098;
    tone.type = 'lowpass';
    tone.frequency.value = hz;
    p.pan.value = pan;
    src.connect(tone).connect(p).connect(out);
    src.start(0, Math.random() * 3);
  }
  private burst(
    hz: number,
    level: number,
    length: number,
    pan: number,
    attack = 0.026,
    delay = 0,
  ) {
    const c = this.ctx,
      start = c.currentTime + delay;
    const src = c.createBufferSource(),
      tone = c.createBiquadFilter(),
      g = c.createGain(),
      p = c.createStereoPanner();
    src.buffer = this.noise;
    tone.type = 'bandpass';
    tone.Q.value = 0.72;
    tone.frequency.setValueAtTime(hz, start);
    tone.frequency.exponentialRampToValueAtTime(hz * 0.52, start + length);
    p.pan.value = pan;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(level, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + length);
    src.connect(tone).connect(g).connect(p).connect(this.surface);
    src.start(start, Math.random() * 1.7);
    src.stop(start + length);
  }
  private chirp(
    hz: number,
    end: number,
    volume: number,
    duration: number,
    pan: number,
    delay = 0,
  ) {
    const c = this.ctx,
      t = c.currentTime + delay;
    const o = c.createOscillator(),
      gain = c.createGain(),
      p = c.createStereoPanner();
    p.pan.value = pan;
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(end, t + duration);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(
      volume,
      t + Math.min(0.01, duration * 0.18),
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(gain).connect(p).connect(this.master);
    o.start(t);
    o.stop(t + duration);
  }
  enable(on: boolean) {
    if (on && this.ctx.state === 'suspended')
      void this.ctx.resume().catch(() => {});
    this.master.gain.setTargetAtTime(
      on ? 0.66 : 0,
      this.ctx.currentTime,
      0.065,
    );
  }
  tick(r: GameRuntime) {
    const now = this.ctx.currentTime;
    const target = (param: AudioParam, value: number, lag = 0.17) =>
      param.setTargetAtTime(value, now, lag);
    const listener = r.playerPosition;
    const pan = (x: number, z: number) => {
      const dx = x - listener.x,
        dz = z - listener.z;
      return (
        (dx * Math.cos(r.cameraYaw) + dz * Math.sin(r.cameraYaw)) /
        Math.max(3, Math.hypot(dx, dz))
      );
    };
    const whale = r.whaleProfile[3];
    if (this.start !== r.encounterStart) {
      this.start = r.encounterStart;
      this.crash = -10;
      this.whoosh = 0;
      this.lastImpact = r.impactIndex;
      this.nextClick = r.time + 0.6;
      this.breath = now + 1.6;
    }
    const depth = MathUtils.smoothstep(r.depth, 0, 5);
    const sea =
      (0.63 + 0.2 * Math.sin(now * 0.86) + 0.14 * Math.sin(now * 1.41)) *
      (0.21 + 0.068 * r.waveScale);
    target(this.surface.frequency, r.underwater ? 580 : 11000, 0.09);
    const falls = Math.hypot(listener.x + 7.7, listener.z + 106.5);
    if (r.pulse.w > this.pulse) {
      this.pulse = r.pulse.w;
      this.chirp(524, 521, 0.031, 1.65, -0.43);
      this.chirp(784, 782, 0.017, 2.3, 0.46, 0.21);
      this.chirp(1048, 1045, 0.009, 1.8, -0.2, 0.54);
    }
    const cascade = Math.hypot(listener.x - 29, listener.z + 78);
    target(
      this.spring.gain,
      0.38 * (1 - MathUtils.smoothstep(falls, 2, 19)) +
        r.cave * (0.15 + 0.36 * (1 - MathUtils.smoothstep(cascade, 2, 16))),
    );
    target(
      this.surf.gain,
      (1 - 0.87 * r.cave) *
        (sea +
          0.12 * Math.min(3, r.surf.approach) +
          (r.surf.air ? 0.09 : 0.35) * r.surf.blend) *
        (r.underwater ? 0.16 : 1) *
        (1 - 0.59 * MathUtils.smoothstep(r.landing.ground, 0, 8)),
    );
    const garden = Math.hypot(listener.x * 0.7, listener.z + 111);
    const breeze =
      0.64 +
      0.23 * Math.sin(r.time * 1.72 + listener.x * 0.57 + listener.z * 0.41);
    target(
      this.leaves.gain,
      r.underwater
        ? 0
        : (1 - MathUtils.smoothstep(garden, 7, 16)) *
            breeze *
            (0.029 + 0.094 * r.weather.gust),
    );
    const foot = Math.floor(r.landing.stride / Math.PI);
    if (foot !== this.foot && r.landing.upright > 0.8 && !r.landing.flight) {
      const pan = foot % 2 ? 0.19 : -0.19;
      this.burst(155, 0.21, 0.23, pan);
      this.burst(r.landing.ground < 0.1 ? 930 : 2200, 0.086, 0.36, pan);
    }
    this.foot = foot;
    const shelter = Math.abs(listener.x) < 8 && Math.abs(listener.z + 68) < 10;
    target(
      this.rain.gain,
      r.weather.rain * (1 - r.cave) * (shelter ? 0.032 : 0.111),
    );
    if (r.weather.thunder > this.lastThunder) {
      this.lastThunder = r.weather.thunder;
      this.burst(86, 1.19, 3.1, -0.38, 0.22);
      this.burst(154, 0.49, 2.77, 0.17, 0.36, 0.25);
    }
    const flow = r.current;
    target(
      this.deep.gain,
      r.underwater ? 0.53 + flow.blend * (0.35 + 0.24 * flow.boost) : 0.082,
    );
    if (flow.lastHit > this.ringHit) {
      this.ringHit = flow.lastHit;
      const note = 392 * 2 ** ([0, 2, 4, 7, 9][flow.hits - 1] / 12);
      this.chirp(note, note * 1.01, 0.066, 0.58, 0);
      this.chirp(note * 1.5, note * 1.5, 0.026, 0.64, 0.19, 0.075);
    }
    const distance = Math.hypot(
      whale.x - listener.x,
      whale.z - listener.z,
      whale.y - listener.y,
    );
    target(this.whale.pan, pan(whale.x, whale.z) * 0.81);
    target(
      this.song.gain,
      (0.018 + 0.49 * depth) * Math.min(1, 14 / Math.max(1, distance)),
      0.36,
    );
    if (this.below !== r.underwater) {
      this.below = r.underwater;
      this.burst(630, 0.38, 0.84, 0, 0.07);
      for (let j = 0; j < 7; j++) {
        const f = 255 + Math.random() * 620;
        this.chirp(f, f * 1.59, 0.015, 0.082, Math.random() - 0.5, j * 0.063);
      }
    }
    if (!r.underwater && flow.cue !== 'air' && now >= this.breath) {
      this.burst(1390, 0.048, 1.08, -0.14, 0.33);
      this.burst(820, 0.056, 1.4, 0.15, 0.46, 1.31);
      this.breath = now + 4.4 - 0.31 * r.playerSpeed;
    }
    if (
      r.landing.upright < 0.5 &&
      !r.landing.flight &&
      !r.surf.active &&
      flow.blend < 0.1 &&
      r.playerSpeed > 0.36 &&
      now > this.stroke
    ) {
      this.burst(
        790,
        0.072 + 0.019 * r.playerSpeed,
        0.65,
        Math.sin(now * 5) * 0.51,
        0.06,
      );
      this.stroke = now + 0.62 - 0.049 * r.playerSpeed;
    }
    if (r.pip.whistle > this.playerCall) {
      this.playerCall = r.pip.whistle;
      this.chirp(840, 1320, 0.046, 0.2, 0);
      this.chirp(1320, 1040, 0.035, 0.16, 0, 0.19);
    }
    if (r.guide.call > this.whistle) {
      this.whistle = r.guide.call;
      const { x, z } = r.guide.position;
      const side = pan(x, z);
      this.chirp(1120, 2380, 0.029, 0.36, side);
      this.chirp(2240, 1520, 0.019, 0.24, side, 0.19);
      this.chirp(1520, 2850, 0.021, 0.34, side, 0.48);
      this.nextClick = r.time + 1.1;
    }
    if (r.time > this.nextClick) {
      const dolphin = r.dolphins[1];
      if (dolphin.y < 0 && dolphin.y > -40) {
        const side = pan(dolphin.x, dolphin.z);
        for (let i = 0; i < 8; i++)
          this.chirp(
            3500 + i * 120,
            1620,
            r.underwater ? 0.043 : 0.011,
            0.016,
            side,
            0.057 * i - 0.003 * i * i,
          );
        this.chirp(1670, 2750, r.underwater ? 0.017 : 0.005, 0.26, side, 0.39);
      }
      this.nextClick = r.time + 5.4 + Math.random() * 4.1;
    }
    while (this.lastImpact !== r.impactIndex) {
      const p = r.impacts[this.lastImpact];
      this.lastImpact = (this.lastImpact + 1) % r.impacts.length;
      if (r.time - p.z > 0.26) continue;
      const side = pan(p.x, p.y);
      if (p.w > 1.3 && r.time - this.crash > 2) {
        this.crash = r.time;
        const intensity = Math.min(
          1,
          17 / Math.max(1, Math.hypot(p.x - listener.x, p.y - listener.z)),
        );
        this.chirp(105, 34, 0.36 * intensity, 1.4, side);
        this.burst(165, 1.46 * intensity, 2.95, side, 0.045);
        this.burst(1760, 0.53 * intensity, 2.52, side, 0.18);
        this.burst(460, 0.88 * intensity, 3.12, side * 0.4, 0.47, 0.29);
      } else if (p.w > 0 && p.w < 1.3 && r.time > this.whoosh) {
        this.burst(1560, p.w * 0.23, 0.49 + p.w * 0.63, side, 0.038);
        this.whoosh = r.time + 0.2;
      }
    }
  }
}

export function OceanAudio({ runtime }: { runtime: GameRuntime }) {
  const audio = useRef<Soundscape | null>(null);
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    function change() {
      const on = useGameStore.getState().sound === 'on';
      if (on && !audio.current && window.AudioContext)
        audio.current = new Soundscape();
      audio.current?.enable(on && !document.hidden);
    }
    function start() {
      if (useGameStore.getState().sound === 'ready')
        useGameStore.setState({ sound: 'on' });
      else change();
    }
    // Touch activation can arrive on release, including on the HUD stick.
    function release(e: PointerEvent) {
      if (
        e.pointerType === 'touch' &&
        e.target instanceof Element &&
        (e.target === canvas || e.target.closest('.touch-controls'))
      )
        start();
    }
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement
      )
        return;
      if (e.code === 'KeyM') useGameStore.getState().toggleSound();
      else if (
        (isGameKey(e.code) && !e.code.startsWith('Shift')) ||
        ['KeyR', 'KeyI', 'KeyB'].includes(e.code)
      )
        start();
    }
    const unsubscribe = useGameStore.subscribe((s, prev) => {
      if (prev.sound !== s.sound) change();
    });
    // The HUD can receive a sound click while WebGL is still mounting.
    change();
    canvas.addEventListener('pointerdown', start);
    window.addEventListener('keydown', key);
    window.addEventListener('pointerup', release);
    document.addEventListener('visibilitychange', change);
    return () => {
      unsubscribe();
      canvas.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerup', release);
      document.removeEventListener('visibilitychange', change);
      void audio.current?.ctx.close();
      audio.current = null;
    };
  }, [canvas]);
  useFrame(() => {
    if (useGameStore.getState().sound === 'on' && !document.hidden)
      audio.current?.tick(runtime);
  });
  return null;
}
