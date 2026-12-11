// The loading wobble's spring: overshoots a kick, then settles back at 0.
import { test } from "node:test";
import assert from "node:assert/strict";
import { KICKS, springStep, settled, squash } from "../src/components/morph-spring.js";

const run = (s, target, dt = 1 / 60) => {
  let peak = 0, t = 0;
  while (!settled(s, target) && t < 3) { s = springStep(s, target, dt); peak = Math.max(peak, Math.abs(s.x)); t += dt; }
  return { s, peak, t };
};

test("a 45° kick overshoots, then ends near 45° within half a second", () => {
  const { s, peak, t } = run({ x: 0, v: 0 }, 45);
  assert.ok(peak > 50 && peak < 60, `peak ${peak}`);
  assert.ok(Math.abs(s.x - 45) < 4 && t < 0.5, `x ${s.x} after ${t}s`);
});

test("springing back to 0 settles, also at a 20 fps step", () => {
  for (const dt of [1 / 60, 1 / 20]) {
    const { s, t } = run({ x: 45, v: 0 }, 0, dt);
    assert.ok(Math.abs(s.x) < 1.5 && t < 1, `x ${s.x} after ${t}s at dt ${dt}`);
  }
});

test("kicks stay within ±45°, and the squash peaks at 45°", () => {
  assert.ok(KICKS.every((k) => Math.abs(k) <= 45) && KICKS[0] === 0);
  assert.equal(squash(0), 1);
  assert.equal(squash(-45), 0.96);
  assert.equal(squash(90), 0.96);
});
