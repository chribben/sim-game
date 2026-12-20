import type { GameRuntime } from '../runtime';
import { wreckRange } from './wreck';
import { caveLight } from './grotto';

export const dial = { x: 0, y: -23, z: -16 };
export const secrets = [
  {
    id: 'dial',
    name: 'The Tide Dial',
    region: 'Sardine canyon',
    clue: 'From Reset, swim straight ahead over the sardines. Dive to 23 m and swim through the light in the canyon.',
    note: 'A stone instrument rests below the canyon. Its luminous hands keep turning long after the sunlight fades.',
    mark: 'M24 4 29 19 44 24 29 29 24 44 19 29 4 24 19 19Z M24 4V44 M4 24H44',
    found: ({ playerPosition: p }: GameRuntime) =>
      Math.abs(p.z - dial.z) < 1.5 &&
      (p.x - dial.x) ** 2 + (p.y - dial.y) ** 2 < 2.45 ** 2,
  },
  {
    id: 'ray',
    name: 'Moonveil',
    region: 'Open water at night',
    clue: 'At night, dive 6 m near the starting point. Wait quietly for silver wings to pass close by.',
    note: 'Pinpricks of blue travel along the manta’s wings. For a moment the night sky seems to glide beneath the sea.',
    mark: 'M3 11Q16 21 21 16L24 12 27 16Q32 21 45 11Q39 29 26 31L24 44 22 31Q9 29 3 11Z M15 20Q24 29 33 20',
    found: (r: GameRuntime) =>
      r.light.night > 0.8 &&
      r.depth > 3 &&
      r.playerPosition.distanceToSquared(r.manta) < 6.5 ** 2,
  },
  {
    id: 'wreck',
    name: 'The Marigold',
    region: 'Offshore reef',
    clue: 'Float at the start until a dolphin invites you to follow. Dive beside the broken mast.',
    note: 'Butterflyfish thread through the timbers. The brass wheel still catches the light under a coat of sponge.',
    mark: 'M5 26H43L35 36H13Z M23 26V5L39 21H23 M18 12 9 21H18Z M5 41Q14 37 23 41T43 41',
    found: ({ playerPosition: p }: GameRuntime) =>
      p.y < -9 && wreckRange(p.x, p.z) < 8,
  },
  {
    id: 'grotto',
    name: 'The Blue Vault',
    region: 'East reef',
    clue: 'Start at Reef. Dive 6 m, slip under the rock and swim toward the sound of falling water.',
    note: 'Two waterfalls feed a hidden pool. A fast stroke sends a wave of light through the jellyfish.',
    mark: 'M4 35Q6 6 24 6T44 35H37Q36 17 24 17T11 35Z M19 21V34 M24 19V38 M29 21V34 M9 41Q16 38 24 41T39 41',
    found: ({ playerPosition: p }: GameRuntime) =>
      p.z < -65 && caveLight(p.x, p.z) > 0.65,
  },
  {
    id: 'spring',
    name: 'Spring Falls',
    region: 'Pearl lagoon',
    clue: 'From Beach, walk toward the waterfall to the left of the palm trail. Get close enough to feel the spray.',
    note: 'A ribbon of fresh water tumbles down the volcanic rock. The palms shelter the pool from the wind.',
    mark: 'M4 31 12 11 23 9 35 12 44 32 M18 11Q20 21 13 34 M29 11Q27 23 34 34 M24 15V31 M4 39Q14 35 24 39T44 39',
    found: ({ playerPosition: p }: GameRuntime) =>
      (p.x + 7.7) ** 2 + (p.z + 106.5) ** 2 < 5 ** 2,
  },
  {
    id: 'pair',
    name: 'First Breath',
    region: 'Humpback passage',
    clue: 'Choose Swimming with Giants. Stay in the wake after the breach to see who surfaces next.',
    note: 'After the mother lands, a smaller back breaks the water. The calf takes a breath where the spray has settled.',
    mark: 'M3 25Q18 19 28 24Q35 24 37 15L33 10Q40 9 41 13L46 9Q47 15 42 17Q39 34 22 34T3 25Z M11 17Q10 10 5 10 M12 17Q13 8 19 8 M15 27H16',
    found: (r: GameRuntime) => r.giants.cue === 'calf' && r.giants.age >= 3.3,
  },
] as const;
export type SecretId = (typeof secrets)[number]['id'];
const key = 'swell.journal.v1';
export function readJournal(): SecretId[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(ids)
      ? secrets.filter((s) => ids.includes(s.id)).map((s) => s.id)
      : [];
  } catch {
    return [];
  }
}
export function saveJournal(ids: SecretId[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    /* Keep the session collection when storage is disabled. */
  }
}
