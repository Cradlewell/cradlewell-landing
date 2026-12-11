// Spring for MorphButton's loading wobble (stiffness 300, damping 14, mass 1).
// Angles in degrees: kick out, spring back to 0, rest, kick the other way.
export const KICKS = [0, 45, 0, -15, 0, 45, -30, 0, 10, 0];

// One step, semi-implicit Euler: stable at frame-sized steps (ω·dt ≈ 0.6 at 30 fps).
export function springStep({ x, v }, target, dt) {
  const vNext = v + (-300 * (x - target) - 14 * v) * dt;
  return { x: x + vNext * dt, v: vNext };
}

// A kick ends once it has overshot and come back close; a return to 0 must settle tighter.
export function settled({ x, v }, target) {
  return target ? Math.abs(x - target) < 4 && Math.abs(v) < 80 : Math.abs(x) < 1.5 && Math.abs(v) < 20;
}

// Slight squash at the peaks: scale 0.96 at 45°.
export const squash = (x) => 1 - 0.04 * Math.min(1, Math.abs(x) / 45);
