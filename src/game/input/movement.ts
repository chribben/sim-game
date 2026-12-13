const directionKeys = [
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
] as const;
const gameKeys = [
  ...directionKeys,
  'KeyC',
  'Space',
  'ShiftLeft',
  'ShiftRight',
] as const;
export type GameKey = (typeof gameKeys)[number];

export function isGameKey(code: string): code is GameKey {
  return (gameKeys as readonly string[]).includes(code);
}

// Keep physical keys separate so releasing W while holding Up keeps moving.
export function forwardInput(keys: ReadonlySet<GameKey>) {
  return (
    Number(keys.has('KeyW') || keys.has('ArrowUp')) -
    Number(keys.has('KeyS') || keys.has('ArrowDown'))
  );
}

export function horizontalInput(keys: ReadonlySet<GameKey>) {
  return (
    Number(keys.has('KeyD') || keys.has('ArrowRight')) -
    Number(keys.has('KeyA') || keys.has('ArrowLeft'))
  );
}
