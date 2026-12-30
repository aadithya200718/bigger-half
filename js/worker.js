import { solve, personMeasures, ingredientMeasures, worstSlip } from './solver.js';

onmessage = ({ data }) => {
  const { id, food, weights, nIngredients, equal } = data;
  const n = weights.length;
  const measures = equal ? ingredientMeasures(food, nIngredients) : personMeasures(food, weights, nIngredients);
  const s = solve(food, measures, n, { equal });
  postMessage({ id, tree: s.tree, slip: equal ? null : worstSlip(food, measures, s.tree, n) });
};
