// Sampled by the frame loop independently of the physical keyboard.
export const touch = {
  x: 0,
  forward: 0,
  rise: false,
  dive: false,
  sprint: false,
};

export function steer(dx: number, dy: number, radius: number) {
  const distance = Math.hypot(dx, dy);
  const strength = Math.max(0, Math.min(1, (distance / radius - 0.15) / 0.85));
  const scale = distance ? strength / distance : 0;
  touch.x = dx * scale;
  touch.forward = -dy * scale;
}
