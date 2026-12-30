// Geometry and drawing for the cut food. Photo coordinates in, pixels out.
import { inPolygon } from './segment.js';

export const COLOURS = ['#ff6f9c', '#4fc3f7', '#ffc83d', '#4fdc9b', '#b39bff', '#ff9558'];
export const INK = '#1f1030';

/** Part of a convex polygon on one side of a cut. side -1 is A, +1 is B. */
function clip(poly, { t, r }, side) {
  const c = Math.cos(t), s = Math.sin(t), out = [];
  const f = (p) => side * (p[0] * c + p[1] * s - r);
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], a = f(p), b = f(q);
    if (a >= 0) out.push(p);
    if (a >= 0 !== b >= 0) { const k = a / (a - b); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  });
  return out;
}

function chord(poly, { t, r }) {
  const c = Math.cos(t), s = Math.sin(t), hits = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const a = p[0] * c + p[1] * s - r, b = q[0] * c + q[1] * s - r;
    if (a >= 0 !== b >= 0) { const k = a / (a - b); hits.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  });
  return hits.length >= 2 ? [hits[0], hits[1]] : null;
}

/** Flatten a tree into pieces and cuts, inside a convex frame. */
export function layout(tree, frame, outline) {
  const pieces = [], cuts = [];
  const walk = (node, poly) => {
    if (!node.cut) { pieces.push({ person: node.person, poly }); return; }
    const seg = chord(poly, node.cut);
    if (seg) {
      // Where the knife enters and leaves the food.
      let a = null, b = null;
      for (let i = 0; i <= 500; i++) {
        const k = i / 500, p = [seg[0][0] + (seg[1][0] - seg[0][0]) * k, seg[0][1] + (seg[1][1] - seg[0][1]) * k];
        if (inPolygon(outline, p[0], p[1])) { a ??= p; b = p; }
      }
      cuts.push({ node, seg, food: a ? [a, b] : null });
    }
    walk(node.a, clip(poly, node.cut, -1));
    walk(node.b, clip(poly, node.cut, 1));
  };
  walk(tree, frame);
  return { pieces, cuts };
}

export function bounds(poly) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

const trace = (g, poly) => { g.beginPath(); poly.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };

/** Fit the food into a box of the stage. */
export function fit(outline, box) {
  const b = bounds(outline);
  const s = Math.min(box.w / b.w, box.h / b.h);
  return { s, x: box.x + box.w / 2 - b.cx * s, y: box.y + box.h / 2 - b.cy * s };
}

/**
 * Draw the scene. `view` maps photo to stage. `gap` separates the pieces.
 * Returns screen positions of the knife handles.
 */
export function drawScene(g, W, H, scene, view, { gap = 0, handles = true, labelBox, memory, glow = null } = {}) {
  const { photo, outline, tree, people, shares } = scene;
  const inv = (x, y) => [(x - view.x) / view.s, (y - view.y) / view.s];
  const out = (p) => [p[0] * view.s + view.x, p[1] * view.s + view.y];
  const frame = [inv(-2, -2), inv(W + 2, -2), inv(W + 2, H + 2), inv(-2, H + 2)];
  const { pieces, cuts } = layout(tree, frame, outline);
  const b = bounds(outline);

  for (const p of pieces) {
    if (p.poly.length < 3) continue;
    p.screen = p.poly.map(out);
    trace(g, p.screen);
    g.fillStyle = COLOURS[p.person]; g.strokeStyle = COLOURS[p.person]; g.lineWidth = 1;
    g.fill(); g.stroke();
  }
  // The food itself, one clipped copy per piece, pulled slightly apart.
  for (const p of pieces) {
    if (p.poly.length < 3) continue;
    const inside = [];
    for (let i = 0; i <= 14; i++) for (let j = 0; j <= 14; j++) {
      const q = [b.x0 + (b.w * i) / 14, b.y0 + (b.h * j) / 14];
      if (inPolygon(p.poly, ...q) && inPolygon(outline, ...q)) inside.push(q);
    }
    p.cx = inside.length ? inside.reduce((s, q) => s + q[0], 0) / inside.length : b.cx;
    p.cy = inside.length ? inside.reduce((s, q) => s + q[1], 0) / inside.length : b.cy;
    const l = Math.hypot(p.cx - b.cx, p.cy - b.cy) || 1;
    const ox = ((p.cx - b.cx) / l) * gap, oy = ((p.cy - b.cy) / l) * gap;
    g.save();
    g.translate(ox, oy);
    trace(g, p.screen); g.clip();
    g.save(); g.translate(0, Math.max(5, view.s * b.w * 0.022)); trace(g, outline.map(out)); g.fillStyle = 'rgba(31,16,48,.28)'; g.fill(); g.restore();
    trace(g, outline.map(out)); g.clip();
    g.drawImage(photo, view.x, view.y, photo.width * view.s, photo.height * view.s);
    if (glow) g.drawImage(glow, view.x, view.y, photo.width * view.s, photo.height * view.s);
    g.restore();
  }

  g.lineCap = 'round';
  const grips = [];
  cuts.forEach((c, i) => {
    const [p, q] = c.seg.map(out);
    g.strokeStyle = INK; g.lineWidth = 3;
    g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke();
    if (!c.food) return;
    let [a, z] = c.food.map(out);
    const len = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, ux = (z[0] - a[0]) / len, uy = (z[1] - a[1]) / len;
    const inner = i > 0; // later cuts stop at the first one, so tuck their grips in
    const push = inner ? -Math.min(20, len * 0.2) : 30;
    a = [a[0] - ux * push, a[1] - uy * push]; z = [z[0] + ux * push, z[1] + uy * push];
    grips.push({ node: c.node, a, z });
  });

  if (labelBox && shares) placeLabels(g, pieces, out, outline, cuts, people, shares, labelBox, memory);
  if (handles) for (const h of grips) for (const p of [h.a, h.z]) {
    p[0] = Math.max(20, Math.min(W - 20, p[0])); p[1] = Math.max(20, Math.min(H - 20, p[1]));
    g.beginPath(); g.arc(p[0], p[1], 14, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    g.beginPath(); g.arc(p[0], p[1], 4, 0, 7); g.fillStyle = INK; g.fill();
  }
  return grips;
}

const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
  return Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k);
};

// Put each person's share in the emptiest spot of their own colour.
function placeLabels(g, pieces, out, outline, cuts, people, shares, box, memory) {
  const poly = outline.map(out), ring = [];
  poly.forEach((p, i) => { // points at most 14px apart along the edge
    const q = poly[(i + 1) % poly.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 14);
    for (let k = 0; k < n; k++) ring.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
  const lines = cuts.map((c) => c.seg.map(out));
  const big = box.size, done = [];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const p of pieces) {
    if (!p.screen) continue;
    const name = people[p.person].name || `Person ${p.person + 1}`;
    const pct = `${Math.round(shares[p.person] * 100)}%`;
    g.font = `600 ${big * 0.42}px "Familjen Grotesk Variable", sans-serif`;
    const shown = name.length > 12 ? `${name.slice(0, 11)}…` : name;
    const nw = g.measureText(shown).width;
    g.font = `${big}px "Bagel Fat One", sans-serif`;
    const hw = Math.max(nw, g.measureText(pct).width) / 2 + 6, hh = big * 0.78;
    let best = null;
    for (let i = 0; i <= 26; i++) for (let j = 0; j <= 26; j++) {
      const q = [box.x + hw + ((box.w - 2 * hw) * i) / 26, box.y + hh + ((box.h - 2 * hh) * j) / 26];
      if (!inPolygon(p.screen, ...q)) continue;
      const over = inPolygon(poly, ...q);
      let d = Math.min(...ring.map((r) => Math.max(Math.abs(r[0] - q[0]) - hw, Math.abs(r[1] - q[1]) - hh)));
      if (over) d = -8;
      for (const l of lines) d = Math.min(d, segDist(q, ...l) - hw * 0.9);
      for (const o of done) d = Math.min(d, Math.max(Math.abs(o[0] - q[0]) - hw * 2, Math.abs(o[1] - q[1]) - hh * 2));
      d = Math.min(d, 26) - Math.hypot(q[0] - out([p.cx, p.cy])[0], q[1] - out([p.cx, p.cy])[1]) * 0.02;
      if (!best || d > best.d) best = { d, q, over };
    }
    if (!best) continue;
    done.push(best.q);
    let [x, y] = best.q;
    if (memory) {
      const m = memory[p.person] || [x, y];
      memory[p.person] = [x, y] = [m[0] + (x - m[0]) * 0.22, m[1] + (y - m[1]) * 0.22];
      if (Math.hypot(best.q[0] - x, best.q[1] - y) > 0.5) memory.moving = true;
    }
    if (best.over || best.d < 4) { g.fillStyle = COLOURS[p.person]; g.beginPath(); g.roundRect(x - hw, y - hh, hw * 2, hh * 2, 12); g.fill(); }
    g.fillStyle = INK;
    g.fillText(pct, x, y + big * 0.16);
    g.font = `600 ${big * 0.42}px "Familjen Grotesk Variable", sans-serif`;
    g.fillText(shown, x, y - big * 0.5);
  }
}
