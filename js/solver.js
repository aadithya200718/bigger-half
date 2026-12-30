// Fair division of a flat, unevenly topped food using straight cuts only.
//
// The food is a cloud of cells: { n, xs, ys, cls }, where cls[i] is the
// ingredient index of cell i (0 is always the base: crust, frosting, crumb).
//
// A person is a list of weights, one per ingredient. The value they give a
// piece is:   sum_i weight_i * (share of ingredient i in the piece) / sum_i weight_i
// so the whole food is worth exactly 1 to everybody.
//
// A cut is { t, r }: a point is on side A when x*cos(t) + y*sin(t) < r.

// A "measure" lists the value of ONE cell of each ingredient, scaled so the
// whole food adds up to 1.

/** One measure per person, from their ingredient weights. */
export function personMeasures(food, weights, nIngredients) {
  const count = ingredientCounts(food, nIngredients);
  return weights.map((w) => {
    let total = 0;
    for (let i = 0; i < nIngredients; i++) if (count[i]) total += w[i];
    // Someone who likes nothing that is present is treated as caring about size.
    return count.map((c, i) => (total <= 0 ? 1 / food.n : c ? w[i] / total / c : 0));
  });
}

/** One measure per ingredient that is present, for the "identical pieces" mode. */
export function ingredientMeasures(food, nIngredients) {
  const count = ingredientCounts(food, nIngredients);
  const out = [];
  count.forEach((c, i) => { if (c) out.push(count.map((_, j) => (i === j ? 1 / c : 0))); });
  return out;
}

export function ingredientCounts(food, nIngredients) {
  const count = new Array(nIngredients).fill(0);
  for (let k = 0; k < food.n; k++) count[food.cls[k]]++;
  return count;
}

const subsetCache = new Map();
/** Every way to send a non-empty, proper subset of m people to side A. */
function subsets(m) {
  if (!subsetCache.has(m)) {
    const out = [];
    for (let mask = 1; mask < (1 << m) - 1; mask++) {
      let k = 0;
      for (let p = 0; p < m; p++) if (mask & (1 << p)) k++;
      out.push([mask, k]);
    }
    subsetCache.set(m, out);
  }
  return subsetCache.get(m);
}

/**
 * Score every line through the cells in `idx` and return the best `keep` cuts,
 * at clearly different angles. `people` are the ids still sharing this piece.
 *
 * by taste : a cut is worth min over people of (value they keep / value needed),
 *            so >= 1 means the Even-Paz guarantee survives the cut.
 * identical: a cut is worth minus the largest imbalance of any ingredient.
 */
function rankCuts(food, idx, measures, people, equal, opt) {
  const { angles, bins, keep, t0 = 0, t1 = Math.PI, r0, r1 } = opt;
  const m = people.length;
  const cols = equal ? measures : people.map((p) => measures[p]);
  const M = cols.length;
  const C = cols[0].length;
  const N = idx.length;
  const X = new Float64Array(N), Y = new Float64Array(N), K = new Uint8Array(N);
  const inPiece = new Array(C).fill(0);
  for (let i = 0; i < N; i++) { const k = idx[i]; X[i] = food.xs[k]; Y[i] = food.ys[k]; K[i] = food.cls[k]; inPiece[K[i]]++; }
  const totals = cols.map((w) => w.reduce((s, v, c) => s + v * inPiece[c], 0));
  const D = new Float64Array(N);
  const hist = new Int32Array(C * bins); // cells of each ingredient in each strip
  const below = new Int32Array(C);
  const f = new Float64Array(M);
  const best = [];
  for (let a = 0; a < angles; a++) {
    const t = t0 + ((t1 - t0) * a) / angles;
    const cs = Math.cos(t), sn = Math.sin(t);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < N; i++) {
      const d = X[i] * cs + Y[i] * sn;
      D[i] = d;
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
    hi += 1e-6;
    if (r0 !== undefined) { lo = r0; hi = r1; }
    const step = (hi - lo) / bins;
    hist.fill(0);
    below.fill(0);
    for (let i = 0; i < N; i++) {
      const b = Math.floor((D[i] - lo) / step);
      if (b >= bins) continue;
      if (b < 0) below[K[i]]++;
      else hist[K[i] * bins + b]++;
    }
    let top = null;
    for (let b = 0; b < bins - 1; b++) {
      for (let c = 0; c < C; c++) below[c] += hist[c * bins + b];
      for (let q = 0; q < M; q++) {
        let v = 0;
        for (let c = 0; c < C; c++) v += below[c] * cols[q][c];
        f[q] = totals[q] > 0 ? v / totals[q] : 0;
      }
      const r = lo + step * (b + 1);
      if (equal) {
        for (let k = 1; k < m; k++) {
          let worst = 0;
          for (let c = 0; c < M; c++) if (totals[c] > 0) worst = Math.max(worst, Math.abs(f[c] - k / m));
          if (!top || -worst > top.score) top = { t, r, score: -worst, k };
        }
      } else {
        for (const [mask, k] of subsets(m)) {
          let min = Infinity, sum = 0;
          for (let p = 0; p < m; p++) {
            const q = totals[p] <= 0 ? 1 : mask & (1 << p) ? (f[p] * m) / k : ((1 - f[p]) * m) / (m - k);
            if (q < min) min = q;
            sum += q;
          }
          const score = min + (0.05 * sum) / m;
          if (!top || score > top.score) top = { t, r, score, mask, k };
        }
      }
    }
    if (top) best.push(top);
  }
  best.sort((x, y) => y.score - x.score);
  const out = [];
  for (const c of best) {
    const near = out.some((o) => { const d = Math.abs(o.t - c.t) % Math.PI; return Math.min(d, Math.PI - d) < 0.2; });
    if (!near) out.push(c);
    if (out.length >= keep) break;
  }
  return out;
}

function split(food, idx, cut) {
  const cs = Math.cos(cut.t), sn = Math.sin(cut.t);
  const A = [], B = [];
  for (const k of idx) (food.xs[k] * cs + food.ys[k] * sn < cut.r ? A : B).push(k);
  return [A, B];
}

/** Zoom in on a coarse cut without changing who goes where. */
function refine(food, idx, measures, people, equal, cut) {
  let cur = cut;
  let dt = 0.05, dr = spanOf(food, idx) / 40;
  for (let round = 0; round < 3; round++) {
    const [c] = rankCuts(food, idx, measures, people, equal, {
      angles: 11, bins: 40, keep: 1,
      t0: cur.t - dt, t1: cur.t + dt * 1.2, r0: cur.r - dr, r1: cur.r + dr,
    });
    if (c && c.score > cur.score) cur = c;
    dt /= 4; dr /= 4;
  }
  return cur;
}

function spanOf(food, idx) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const k of idx) {
    x0 = Math.min(x0, food.xs[k]); x1 = Math.max(x1, food.xs[k]);
    y0 = Math.min(y0, food.ys[k]); y1 = Math.max(y1, food.ys[k]);
  }
  return Math.max(1, x1 - x0, y1 - y0);
}

/**
 * Find a cutting plan. Returns { tree, ...evaluate(tree) }.
 * tree: { person } for a finished piece, or { cut:{t,r}, a, b }.
 */
export function solve(food, measures, nPeople, { equal = false } = {}) {
  const all = Array.from({ length: food.n }, (_, i) => i);
  const everyone = Array.from({ length: nPeople }, (_, i) => i);
  const angles = [0, 0, 180, 90, 60, 48, 40][nPeople] || 36;

  const trees = (idx, people, depth) => {
    if (people.length === 1) return [{ person: people[0] }];
    const keep = people.length === 2 ? (nPeople === 2 ? 3 : 1) : depth === 0 ? (nPeople > 4 ? 5 : 8) : 2;
    if (idx.length < 2) return [chain(people)];
    const cuts = rankCuts(food, idx, measures, people, equal, { angles, bins: 96, keep });
    const out = [];
    for (const raw of cuts) {
      const c = refine(food, idx, measures, people, equal, raw);
      const [A, B] = split(food, idx, c);
      const pa = equal ? people.slice(0, c.k) : people.filter((_, i) => c.mask & (1 << i));
      const pb = people.filter((p) => !pa.includes(p));
      for (const a of trees(A, pa, depth + 1)) {
        for (const b of trees(B, pb, depth + 1)) out.push({ cut: { t: c.t, r: c.r }, a, b });
      }
    }
    return out.length ? out : [chain(people)];
  };

  let best = null;
  for (const tree of trees(all, everyone, 0)) {
    const e = evaluate(food, measures, tree, nPeople, equal);
    if (!best || e.score > best.score) best = { tree, ...e };
  }
  return best;
}

// Degenerate fallback for pieces with no cells: keep the tree shape valid.
function chain(people) {
  return people.length === 1
    ? { person: people[0] }
    : { cut: { t: 0, r: -1e9 }, a: { person: people[0] }, b: chain(people.slice(1)) };
}

/** Owner of every cell under a tree. */
export function assign(food, tree) {
  const owner = new Uint8Array(food.n);
  const walk = (node, idx) => {
    if (node.cut) {
      const [A, B] = split(food, idx, node.cut);
      walk(node.a, A); walk(node.b, B);
    } else for (const k of idx) owner[k] = node.person;
  };
  walk(tree, Array.from({ length: food.n }, (_, i) => i));
  return owner;
}

/** Measure a plan from the cells themselves, independent of how it was found. */
export function evaluate(food, measures, tree, nPeople, equal = false) {
  const owner = assign(food, tree);
  const C = measures[0].length;
  const cells = Array.from({ length: nPeople }, () => new Array(C).fill(0)); // piece x ingredient
  for (let k = 0; k < food.n; k++) cells[owner[k]][food.cls[k]]++;
  // table[p][q]: what person p thinks piece q is worth.
  const table = measures.map((w) => cells.map((row) => row.reduce((s, c, i) => s + c * w[i], 0)));
  const size = cells.map((row) => row.reduce((a, b) => a + b, 0) / food.n);
  if (equal) {
    let worst = 0;
    for (const row of table) for (const x of row) worst = Math.max(worst, Math.abs(x - 1 / nPeople));
    return { cells, table, size, worst, score: -worst };
  }
  const shares = table.map((row, p) => row[p]);
  let envy = 0;
  table.forEach((row, p) => row.forEach((x) => { envy = Math.max(envy, x - row[p]); }));
  const min = Math.min(...shares);
  const avg = shares.reduce((a, b) => a + b, 0) / nPeople;
  const score = min * nPeople + 0.1 * avg * nPeople
    - (min < 1 / nPeople - 1e-3 ? 10 : 0)
    - (envy > 1e-3 ? 0.2 + envy : 0)
    - (Math.min(...size) < 0.04 ? 0.1 : 0);
  return { cells, table, size, shares, envy, min, score };
}

/** Lowest share anyone gets if a cut lands `slip` (fraction of width) and `tilt` radians off. */
export function worstSlip(food, measures, tree, nPeople, slip = 0.02, tilt = 0.035) {
  let x0 = Infinity, x1 = -Infinity, cx = 0, cy = 0;
  for (let k = 0; k < food.n; k++) {
    x0 = Math.min(x0, food.xs[k]); x1 = Math.max(x1, food.xs[k]);
    cx += food.xs[k] / food.n; cy += food.ys[k] / food.n;
  }
  const w = x1 - x0;
  let min = Infinity;
  const bend = (node, dt, dr) => {
    if (!node.cut) return node;
    const { t, r } = node.cut;
    // Rotate about the point of the line nearest the food's centre.
    const d = r - (cx * Math.cos(t) + cy * Math.sin(t));
    const px = cx + d * Math.cos(t), py = cy + d * Math.sin(t);
    const nt = t + dt;
    return { cut: { t: nt, r: px * Math.cos(nt) + py * Math.sin(nt) + dr }, a: bend(node.a, dt, dr), b: bend(node.b, dt, dr) };
  };
  for (const dt of [-tilt, 0, tilt]) for (const dr of [-slip * w, 0, slip * w]) {
    min = Math.min(min, evaluate(food, measures, bend(tree, dt, dr), nPeople).min);
  }
  return min;
}
