import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, personMeasures } from '../../js/solver.js';
import { rng, randomFood } from './helpers.js';

export function fairShare(n) {
  test(`nobody drops below a fair share, ${n} people, random tastes`, () => {
    const rand = rng(100 + n), N = 15;
    let worst = Infinity, envyFree = 0;
    for (let i = 0; i < N; i++) {
      const f = randomFood(rand, 3, 7);
      const w = Array.from({ length: n }, () => Array.from({ length: 4 }, () => [0, 1, 3, 8][Math.floor(rand() * 4)]));
      const s = solve(f, personMeasures(f, w, 4), n);
      worst = Math.min(worst, s.min * n);
      if (s.envy <= 1e-3) envyFree++;
    }
    console.log(`n=${n}: worst share/fair ${worst.toFixed(3)}, envy-free ${envyFree}/${N}`);
    assert.ok(worst > 0.99, `worst ${worst}`);
  });
}
