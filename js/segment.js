// Finds the food and its toppings in a photo. Classical colour clustering,
// no model download, everything runs on the device.

const GRID = 220; // longest side of the analysis grid

const lin = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const fl = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

export function rgbToLab(r, g, b) {
  const R = lin[r | 0], G = lin[g | 0], B = lin[b | 0];
  const x = fl((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = fl(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = fl((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const hexToLab = (h) => rgbToLab(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));

// Lightness counts for less than hue, so shadows and gloss matter less.
const dist = (p, q) => Math.hypot(0.65 * (p[0] - q[0]), p[1] - q[1], p[2] - q[2]);

/** Downsample a canvas to the analysis grid. */
export function analyse(canvas) {
  const k = Math.min(1, GRID / Math.max(canvas.width, canvas.height));
  const w = Math.max(8, Math.round(canvas.width * k)), h = Math.max(8, Math.round(canvas.height * k));
  const small = document.createElement('canvas');
  small.width = w; small.height = h;
  const g = small.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  const lab = new Array(w * h);
  for (let i = 0; i < w * h; i++) lab[i] = rgbToLab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  return { w, h, sx: canvas.width / w, sy: canvas.height / h, lab, px, paint: new Int8Array(w * h).fill(-1) };
}

function kmeans(points, k, rounds = 10) {
  // Farthest-first seeding keeps the result the same every time.
  const mean = [0, 1, 2].map((j) => points.reduce((s, p) => s + p[j], 0) / points.length);
  const centres = [mean];
  while (centres.length < k) {
    let far = null, fd = -1;
    for (const p of points) {
      const d = Math.min(...centres.map((c) => dist(p, c)));
      if (d > fd) { fd = d; far = p; }
    }
    if (fd < 6) break;
    centres.push([...far]);
  }
  let sizes = [];
  for (let r = 0; r < rounds; r++) {
    const acc = centres.map(() => [0, 0, 0, 0]);
    for (const p of points) {
      let b = 0, bd = Infinity;
      centres.forEach((c, i) => { const d = dist(p, c); if (d < bd) { bd = d; b = i; } });
      acc[b][0] += p[0]; acc[b][1] += p[1]; acc[b][2] += p[2]; acc[b][3]++;
    }
    acc.forEach((a, i) => { if (a[3]) centres[i] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
    sizes = acc.map((a) => a[3] / points.length);
  }
  return centres.map((c, i) => ({ c, size: sizes[i] })).filter((x) => x.size > 0).sort((a, b) => b.size - a.size);
}

/** Guess the food's outline: whatever differs most from the photo's border. */
export function guessOutline(an) {
  const { w, h, lab } = an;
  const border = [];
  const m = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x < m || y < m || x >= w - m || y >= h - m) border.push(lab[y * w + x]);
  }
  const bg = kmeans(border, 4, 6).filter((c) => c.size > 0.06).map((c) => c.c);
  const d = new Float32Array(w * h);
  let max = 1;
  for (let i = 0; i < w * h; i++) { d[i] = Math.min(...bg.map((c) => dist(lab[i], c))); max = Math.max(max, d[i]); }
  // Otsu threshold on the distance from the background.
  const hist = new Float64Array(64);
  for (const v of d) hist[Math.min(63, Math.floor((v / max) * 64))]++;
  let sum = 0, sB = 0, wB = 0, bestV = -1, thr = 0;
  hist.forEach((c, i) => { sum += i * c; });
  for (let i = 0; i < 64; i++) {
    wB += hist[i]; const wF = w * h - wB;
    if (!wB || !wF) continue;
    sB += i * hist[i];
    const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2;
    if (v > bestV) { bestV = v; thr = ((i + 1) / 64) * max; }
  }
  // Largest connected blob, preferring ones near the middle.
  const seen = new Uint8Array(w * h);
  let best = null;
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || d[s] < thr) continue;
    const blob = [s]; seen[s] = 1;
    let near = 0;
    for (let q = 0; q < blob.length; q++) {
      const i = blob[q], x = i % w, y = (i / w) | 0;
      near += Math.max(0, 1 - Math.hypot((x - w / 2) / w, (y - h / 2) / h) * 1.4);
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (!seen[j] && d[j] >= thr) { seen[j] = 1; blob.push(j); }
      }
    }
    if (!best || near > best.near) best = { blob, near };
  }
  const scale = (p) => [(p[0] + 0.5) * an.sx, (p[1] + 0.5) * an.sy];
  if (best) {
    const hull = convexHull(best.blob.map((i) => [i % w, (i / w) | 0]));
    const area = polygonArea(hull) / (w * h);
    if (area > 0.08 && area < 0.94) return { outline: hull.map(scale), sure: true };
  }
  const oval = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    return scale([w / 2 + Math.cos(a) * w * 0.42, h / 2 + Math.sin(a) * h * 0.42]);
  });
  return { outline: oval, sure: false };
}

export function convexHull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

export function polygonArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
  return Math.abs(a / 2);
}

export function inPolygon(p, x, y) {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit;
  }
  return hit;
}

export function setOutline(an, outline) {
  an.inside = new Uint8Array(an.w * an.h);
  for (let y = 0; y < an.h; y++) for (let x = 0; x < an.w; x++) {
    an.inside[y * an.w + x] = inPolygon(outline, (x + 0.5) * an.sx, (y + 0.5) * an.sy) ? 1 : 0;
  }
}

const NAMES = [
  ['White', '#f4f1ea'], ['Cream', '#ead9b0'], ['Golden', '#dda640'], ['Yellow', '#f2d13b'], ['Orange', '#e8812a'],
  ['Red', '#bf2a22'], ['Dark red', '#7a1f1c'], ['Pink', '#e58aa0'], ['Purple', '#6b3f79'], ['Blue', '#3f58a8'],
  ['Green', '#5c8a35'], ['Dark green', '#2f4a22'], ['Brown', '#7d4a27'], ['Dark brown', '#3e2417'], ['Black', '#17120f'], ['Grey', '#8c8a86'],
].map(([n, h]) => [n, hexToLab(h)]);
export function colourName(lab) {
  return NAMES.reduce((b, n) => { const d = dist(lab, n[1]); return d < b.d ? { d, n: n[0] } : b; }, { d: Infinity }).n;
}

/** Before any taps, everything inside the outline is one ingredient. */
export function plainBase(an) {
  const pts = [];
  for (let i = 0; i < an.w * an.h; i += 3) if (an.inside[i]) pts.push(an.lab[i]);
  const seeds = pts.length < 10 ? [[60, 0, 0]] : kmeans(pts, 9).filter((c) => c.size > 0.004).map((c) => c.c);
  return [{ name: 'Everything else', seeds, tol: 26 }];
}

function patch(an, px, py) {
  const cx = Math.floor(px / an.sx), cy = Math.floor(py / an.sy);
  const s = [0, 0, 0]; let n = 0;
  for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
    if (x < 0 || y < 0 || x >= an.w || y >= an.h) continue;
    const l = an.lab[y * an.w + x]; s[0] += l[0]; s[1] += l[1]; s[2] += l[2]; n++;
  }
  return n ? s.map((v) => v / n) : null;
}

/** The light, middle and dark shades of the one piece that was tapped. */
function shadesAround(an, px, py, seed) {
  const cx = Math.floor(px / an.sx), cy = Math.floor(py / an.sy), R = Math.max(3, Math.round(Math.max(an.w, an.h) * 0.035));
  const start = cy * an.w + cx, seen = new Set([start]), todo = [start], pts = [];
  while (todo.length) {
    const i = todo.pop(), x = i % an.w, y = (i / an.w) | 0;
    pts.push(an.lab[i]);
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      const j = ny * an.w + nx;
      if (nx < 0 || ny < 0 || nx >= an.w || ny >= an.h || seen.has(j) || !an.inside[j]) continue;
      if (Math.hypot(nx - cx, ny - cy) > R || dist(an.lab[j], seed) > 22) continue;
      seen.add(j); todo.push(j);
    }
  }
  return pts.length < 6 ? [seed] : [seed, ...kmeans(pts, 3).filter((c) => c.size > 0.12).map((c) => c.c)];
}

/**
 * The user tapped a topping: everything that colour becomes a new ingredient,
 * or joins the topping it closely resembles. Returns its index.
 */
export function tapIngredient(an, ingredients, px, py) {
  const seed = patch(an, px, py);
  if (!seed) return -1;
  const shades = shadesAround(an, px, py, seed);
  // The base gives up the colours that belong to the tapped topping.
  ingredients[0].seeds = ingredients[0].seeds.filter((s) => shades.every((t) => dist(s, t) > 14));
  let twin = -1, td = 20;
  ingredients.forEach((ing, i) => { if (i) for (const s of ing.seeds) if (dist(s, seed) < td) { td = dist(s, seed); twin = i; } });
  if (twin > 0) { ingredients[twin].seeds.push(...shades); return twin; }
  let name = colourName(seed);
  if (ingredients.some((i) => i.name === name)) name += ` ${ingredients.length}`;
  ingredients.push({ name, seeds: shades, tol: 26 });
  return ingredients.length - 1;
}

/** Label every grid cell: -1 outside, 0 base, 1.. toppings. */
export function classify(an, ingredients) {
  const { w, h, lab, inside, paint } = an;
  const raw = new Int8Array(w * h).fill(-1);
  for (let i = 0; i < w * h; i++) {
    if (!inside[i]) continue;
    let best = 0, bd = Math.min(...ingredients[0].seeds.map((s) => dist(lab[i], s)));
    for (let c = 1; c < ingredients.length; c++) {
      for (const s of ingredients[c].seeds) {
        const d = dist(lab[i], s);
        if (d < ingredients[c].tol && d < bd) { bd = d; best = c; }
      }
    }
    raw[i] = best;
  }
  // A 3x3 majority vote removes speckle; hand-painted cells always win.
  const out = Int8Array.from(raw);
  const votes = new Uint8Array(ingredients.length);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (raw[i] < 0) continue;
    votes.fill(0);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = raw[i + dy * w + dx]; if (v >= 0) votes[v]++; }
    let b = raw[i];
    for (let c = 0; c < votes.length; c++) if (votes[c] > votes[b]) b = c;
    out[i] = b;
  }
  for (let i = 0; i < w * h; i++) if (inside[i] && paint[i] >= 0 && paint[i] < ingredients.length) out[i] = paint[i];
  return out;
}

/** Turn labels into the cell cloud the solver works on. */
export function toFood(an, labels, maxCells = 11000) {
  let total = 0;
  for (const l of labels) if (l >= 0) total++;
  const step = Math.max(1, Math.ceil(total / maxCells));
  const xs = [], ys = [], cls = [];
  let seen = 0;
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] < 0) continue;
    if (seen++ % step) continue;
    xs.push(((i % an.w) + 0.5) * an.sx); ys.push((((i / an.w) | 0) + 0.5) * an.sy); cls.push(labels[i]);
  }
  return { n: xs.length, xs, ys, cls };
}
