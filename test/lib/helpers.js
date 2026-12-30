export function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Round food, radius 70 cells, with `kinds` toppings scattered as random blobs.
export function randomFood(rand, kinds, blobs = 9) {
  const R = 70, spots = [];
  for (let c = 1; c <= kinds; c++) for (let b = 0; b < blobs; b++) {
    const a = rand() * 7, d = Math.sqrt(rand()) * 60;
    spots.push([Math.cos(a) * d, Math.sin(a) * d, 5 + rand() * 6, c]);
  }
  const xs = [], ys = [], cls = [];
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    if (x * x + y * y > R * R) continue;
    let c = 0;
    for (const s of spots) if ((x - s[0]) ** 2 + (y - s[1]) ** 2 < s[2] ** 2) c = s[3];
    xs.push(x); ys.push(y); cls.push(c);
  }
  return { n: xs.length, xs, ys, cls };
}

