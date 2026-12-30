import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, personMeasures, ingredientMeasures } from '../js/solver.js';
import { rng, randomFood } from './lib/helpers.js';

test('identical tastes still split evenly', () => {
  const f = randomFood(rng(3), 2);
  const s = solve(f, personMeasures(f, [[1, 3, 3], [1, 3, 3]], 3), 2);
  assert.ok(s.min > 0.495);
});

test('identical mode: one cut halves the base and a topping at once (ham sandwich)', () => {
  const rand = rng(4); let worst = 0;
  for (let i = 0; i < 40; i++) {
    const f = randomFood(rand, 1);
    worst = Math.max(worst, solve(f, ingredientMeasures(f, 2), 2, { equal: true }).worst);
  }
  console.log(`ham sandwich, worst imbalance ${(worst * 100).toFixed(2)} points`);
  assert.ok(worst < 0.01);
});

test('edge cases: no toppings, someone who likes nothing, a missing ingredient', () => {
  const f = randomFood(rng(5), 0);
  const s = solve(f, personMeasures(f, [[1, 0], [0, 0]], 2), 2);
  assert.ok(s.min > 0.49);
});
