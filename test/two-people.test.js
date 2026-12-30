import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, personMeasures } from '../js/solver.js';
import { rng, randomFood } from './lib/helpers.js';

test('two people with different tastes both get more than half from one cut', () => {
  const rand = rng(1); const mins = [];
  for (let i = 0; i < 60; i++) {
    const f = randomFood(rand, 2);
    const s = solve(f, personMeasures(f, [[1, 8, 1], [1, 1, 8]], 3), 2);
    assert.ok(s.min > 0.5, `min ${s.min}`);
    assert.ok(s.tree.cut && !s.tree.a.cut && !s.tree.b.cut, 'exactly one cut');
    mins.push(s.min);
  }
  mins.sort((a, b) => a - b);
  console.log(`2 people, lowest share: worst ${mins[0].toFixed(3)} median ${mins[30].toFixed(3)} best ${mins[59].toFixed(3)}`);
});

