import { MathUtils, Vector3 } from 'three';
import type { GameRuntime } from '../runtime';
import { dampAngle } from '../math';
import { channelDepth, channelX, mouthZ, runLength } from '../ocean/current';
import { sampleOcean } from '../ocean/waves';
import { bottom } from './terrain';
import { inWreck } from './wreck';

const { sin, cos, atan2, hypot } = Math;
const { damp, lerp, smoothstep } = MathUtils;

export type PipAction = 'whistle' | 'tag' | 'race';
type Mode = 'away' | 'meet' | 'friend' | 'chase' | 'escape' | 'race' | 'result';
export type Memory = { friend: boolean; tags: number; races: number };
const key = 'swell.pip.v1';
export function readMemory(): Memory {
  if (typeof window === 'undefined')
    return { friend: false, tags: 0, races: 0 };
  try {
    const m = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      m?.friend === true &&
      Number.isSafeInteger(m.tags) &&
      m.tags >= 0 &&
      Number.isSafeInteger(m.races) &&
      m.races >= 0
    )
      return { friend: true, tags: m.tags, races: m.races };
  } catch {
    /* Storage can be disabled. Keep playing in memory. */
  }
  return { friend: false, tags: 0, races: 0 };
}
export function saveMemory(memory: Memory) {
  try {
    localStorage.setItem(key, JSON.stringify(memory));
  } catch {
    /* Session only. */
  }
}
export function createPip(memory: Memory = readMemory(), race = false) {
  return {
    memory,
    mode: (race ? 'race' : 'away') as Mode,
    available: false,
    age: 0,
    trust: 0,
    shy: 0,
    whistle: -100,
    celebrate: -100,
    roll: 0,
    cue: '',
    heading: 0,
    origin: new Vector3(),
    gift: new Vector3(),
    raceTime: 0,
    previousS: 0,
    launchAt: -1,
    impulse: 0,
    won: false,
    racing: race,
  };
}
export type Pip = ReturnType<typeof createPip>;

function enter(pip: Pip, mode: Mode) {
  pip.mode = mode;
  pip.age = 0;
}

export function befriend(r: GameRuntime) {
  const f = r.pip;
  if (f.memory.friend) return;
  f.memory = { ...f.memory, friend: true };
  celebrate(r);
}
function celebrate(r: GameRuntime) {
  r.pip.celebrate = r.guide.call = r.time;
  r.pip.gift.copy(r.guide.position);
}

function finish(r: GameRuntime, won: boolean) {
  const f = r.pip;
  f.won = won;
  enter(f, 'result');
  if (won) {
    const game = f.racing ? 'races' : 'tags';
    f.memory = { ...f.memory, [game]: f.memory[game] + 1 };
    celebrate(r);
  } else r.guide.call = r.time;
}

function directionalCue(r: GameRuntime) {
  const p = r.playerPosition,
    q = r.guide.position;
  const bearing = atan2(q.x - p.x, p.z - q.z) - r.cameraYaw;
  return ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][
    MathUtils.euclideanModulo(Math.round((bearing * 4) / Math.PI), 8)
  ];
}

// An independent pace through the same bends. The clock starts on the
// swimmer's first stroke, and the finish plane is the lip of the updraft.
export function raceDistance(t: number) {
  return 10.18 * t + 0.82 * sin(1.7 * t) - 0.6 * (1 - Math.exp(-4 * t));
}
function race(r: GameRuntime, dt: number) {
  const f = r.pip,
    c = r.current,
    g = r.guide;
  const player = mouthZ - r.playerPosition.z;
  if (c.cue !== 'ready') f.raceTime += dt;
  const s = raceDistance(f.raceTime);
  // After the finish Pip waits in the updraft for a side-by-side leap.
  // Match the swimmer's takeoff, then fly a slightly higher ballistic arc.
  if (c.cue === 'air' && f.launchAt < 0) {
    f.launchAt = r.time;
    f.impulse = r.playerVelocity.y + 1.05;
  }
  if (f.launchAt >= 0) {
    const t = r.time - f.launchAt;
    const x = channelX(runLength) - 3.4 + 0.68 * sin(t * 2.35);
    const z = r.playerPosition.z - 1.6;
    const water = sampleOcean(
      x,
      z,
      r.time,
      r.waveScale,
      g.sample,
      r.swells,
    ).height;
    const arc = -channelDepth(runLength) - 0.86 + f.impulse * t - 4.905 * t * t;
    g.target.set(
      x,
      t > f.impulse / 9.81 ? Math.max(water - 0.68, arc) : arc,
      z,
    );
  } else {
    const lane = Math.min(s, runLength);
    g.target.set(
      channelX(lane) - 2.65 + 0.54 * sin(lane * 0.27),
      -channelDepth(lane) - 0.86 + 0.44 * cos(f.raceTime * 3),
      mouthZ - lane,
    );
  }
  if (f.mode === 'race') {
    const gap = Math.round(player - s);
    f.cue =
      c.cue === 'ready'
        ? 'Swim forward to race Pip'
        : gap === 0
          ? 'Neck and neck'
          : gap > 0
            ? `You lead by ${gap} m`
            : `Pip leads by ${-gap} m`;
    if (player >= runLength || s >= runLength) {
      // Compare both crossing times if both finish on the same frame.
      const u =
        (runLength - f.previousS) / Math.max(0.000001, player - f.previousS);
      finish(
        r,
        player >= runLength &&
          raceDistance(f.raceTime - dt + dt * u) <= runLength,
      );
    }
  }
  f.previousS = player;
}

function play(r: GameRuntime, dt: number) {
  const f = r.pip,
    g = r.guide,
    p = r.playerPosition;
  const distance = g.position.distanceTo(p);
  const speed = Math.max(r.playerSpeed, Math.abs(r.playerVelocity.y));
  const water = sampleOcean(
    g.position.x,
    g.position.z,
    r.time,
    r.waveScale,
    g.sample,
    r.swells,
  ).height;
  const deep = smoothstep(r.depth, 0.35, 1.9);
  const a = f.age;
  const level = lerp(
    water - 0.22 + 0.27 * sin(a * 2.7),
    p.y + 0.42 * sin(a * 1.9),
    deep,
  );
  const yaw = r.cameraYaw;
  let limit = 6.9;
  if (f.mode === 'chase') {
    // Start in front, feint across the course, then loop back for a
    // swimmer who missed the first pass. Do not lock to the player's yaw.
    const along = 4.8 + 5.8 * sin(a * 0.42),
      side = 1.42 * sin(a * 1.65);
    const h = f.heading;
    g.target.set(
      f.origin.x + sin(h) * along + cos(h) * side,
      level + 0.54 * (1 - deep),
      f.origin.z - cos(h) * along + sin(h) * side,
    );
    f.cue = `Tag Pip ${directionalCue(r)} · ${Math.ceil(distance)} m`;
    if (a > 0.8 && distance < 1.95 && speed > 0.75) {
      enter(f, 'escape');
      g.call = r.time;
    } else if (a >= 12) finish(r, false);
  } else if (f.mode === 'escape') {
    // Give the swimmer a head start, then follow their real position.
    // Turning sharply cuts the corner for Pip.
    const delay = 1.18;
    if (a < delay) {
      g.target.set(
        p.x + cos(f.heading) * 2.45 - sin(f.heading) * 1.95,
        level,
        p.z + sin(f.heading) * 2.45 + cos(f.heading) * 1.95,
      );
      f.cue = 'Tagged! Swim away';
    } else {
      limit = 4.05 + 0.22 * sin(a * 2);
      g.target.copy(p);
      f.cue = `Stay clear of Pip · ${Math.ceil(delay + 5 - a)} s`;
      if (distance < 1.5) finish(r, false);
      else if (a >= delay + 5) finish(r, true);
    }
  } else {
    const meeting = f.mode === 'meet';
    if (meeting) {
      f.shy = speed > 3.2 ? 1.4 : Math.max(0, f.shy - dt);
      if (!f.shy && distance < 5.4) f.trust += dt * (speed > 0.6 ? 1.45 : 1);
      const needed = f.memory.friend ? 0.42 : 3;
      f.cue = f.shy
        ? 'Slow down so Pip can approach'
        : f.trust === 0
          ? 'Pip heard you'
          : f.memory.friend
            ? 'Pip remembers you'
            : 'Float or swim gently with Pip';
      if (f.trust >= needed) {
        enter(f, 'friend');
        if (f.memory.friend) celebrate(r);
        else befriend(r);
      }
    } else if (f.mode === 'friend') {
      f.cue = a < 3 ? 'Pip is your friend!' : '';
    }
    const leap = 1 - smoothstep(Math.abs((a % 6) - 1.4), 0.15, 0.88);
    const across = 2.1 * cos(a * 1.02) + 0.52;
    const ahead = 3.35 + 0.91 * sin(a * 1.02) + f.shy * 2.1;
    g.target.set(
      p.x + sin(yaw) * ahead + cos(yaw) * across,
      level + (1 - deep) * (0.21 + leap * 1.63) - f.shy,
      p.z - cos(yaw) * ahead + sin(yaw) * across,
    );
  }
  g.target.z = Math.max(-40, g.target.z);
  g.target.y = Math.max(bottom(g.target.x, g.target.z) + 1.85, g.target.y);
  if (inWreck(g.target.x, g.target.y, g.target.z, 1.2)) g.target.y = -7;
  return limit;
}

// Take temporary control of the guide's existing rig, then use its normal
// return-to-pod path. The wreck tour is unchanged until the player whistles.
export function updatePip(
  r: GameRuntime,
  dt: number,
  position: Vector3,
  yaw: number,
  pitch: number,
  action: PipAction | null,
  observing: boolean,
) {
  const f = r.pip,
    g = r.guide,
    p = r.playerPosition;
  const offShore =
    p.z > -23 &&
    p.z < 55 &&
    r.depth < 14 &&
    !r.current.cue &&
    !r.surf.cue &&
    !r.surf.active;
  f.available = offShore && !observing;
  const allowed = f.racing
    ? !!r.current.cue && !r.surf.active
    : !r.current.cue && !r.surf.active && p.z > -41 && p.z < 90 && r.depth < 16;
  if (
    f.mode !== 'away' &&
    (observing ||
      !allowed ||
      action === 'whistle' ||
      (f.racing && f.mode === 'result' && f.age > 4.6))
  ) {
    enter(f, 'away');
    f.racing = false;
    f.cue = '';
    f.roll = 0;
    g.phase = 'leave';
    g.age = 0;
    return false;
  }
  if (f.mode === 'away') {
    if (action !== 'whistle' || !f.available) return false;
    if (g.phase === 'pod') {
      g.position.copy(position);
      g.yaw = yaw;
      g.pitch = pitch;
    }
    g.phase = 'pod';
    g.frameWreck = false;
    g.calm = 0;
    f.whistle = r.time;
    f.trust = f.shy = 0;
    enter(f, 'meet');
  } else if (
    action === 'tag' &&
    !f.racing &&
    (f.mode === 'friend' || f.mode === 'result')
  ) {
    f.origin.copy(p);
    // Leave room for both legs of a rematch near the island approach.
    const unsafe =
      p.z - 39 * cos(r.cameraYaw) < -40 || p.z - 39 * cos(r.cameraYaw) > 89;
    f.heading = unsafe ? Math.PI - r.cameraYaw : r.cameraYaw;
    g.call = r.time;
    enter(f, 'chase');
  }
  f.age += dt;
  if (f.mode === 'meet' && f.age >= 0.46 && g.call < f.whistle) g.call = r.time;
  if (f.mode === 'result' && !f.racing && f.age > 3) {
    enter(f, 'friend');
    f.age = 3;
  }
  if (f.racing) race(r, dt);
  const limit = f.racing ? 22 : play(r, dt);
  if (f.mode === 'result') {
    f.cue = f.racing
      ? f.won
        ? 'You won the race!'
        : 'Pip won the race'
      : f.won
        ? 'You escaped!'
        : 'Pip wins this round';
  }
  const motion = g.motion.subVectors(g.target, g.position);
  if (f.racing && f.raceTime <= dt) {
    g.position.copy(g.target);
    g.yaw = Math.PI / 2;
    g.pitch = 0;
  } else {
    motion
      .multiplyScalar(f.racing ? 1 : 1 - Math.exp(-5.4 * dt))
      .clampLength(0, dt * limit);
    g.position.add(motion);
    if (motion.lengthSq() > 1e-7) {
      g.yaw = dampAngle(g.yaw, atan2(-motion.z, motion.x), 8, dt);
      g.pitch = damp(
        g.pitch,
        atan2(motion.y, Math.max(hypot(motion.x, motion.z), dt * 1.8)),
        7,
        dt,
      );
    }
  }
  const u = smoothstep(r.time - f.celebrate, 0, 1.55);
  f.roll = sin(Math.PI * 2 * u) * 0.8;
  position.copy(g.position);
  return true;
}
