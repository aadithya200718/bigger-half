// Draws a random topped cake or pizza. Only the drawing is invented: the app
// analyses its pixels with the same code it uses on a real photo.
import { hexToLab } from './segment.js';

const S = 900, C = S / 2;
const TAU = Math.PI * 2;

function circle(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); }

const TOPPINGS = {
  strawberry: {
    name: 'Strawberries', r: 47, seeds: ['#d92b3a', '#e8525c', '#b81f30'],
    draw(g, r) {
      g.beginPath();
      g.moveTo(0, r); g.bezierCurveTo(-r * 0.7, r * 0.6, -r * 1.05, -r * 0.2, -r * 0.6, -r * 0.7);
      g.quadraticCurveTo(0, -r * 1.05, r * 0.6, -r * 0.7);
      g.bezierCurveTo(r * 1.05, -r * 0.2, r * 0.7, r * 0.6, 0, r);
      g.fillStyle = '#d92b3a'; g.fill();
      g.save(); g.scale(0.62, 0.66); g.translate(0, -r * 0.06);
      g.fillStyle = '#e8525c'; g.fill(); g.restore();
      g.fillStyle = '#ffd98a';
      for (const [x, y] of [[-0.55, -0.35], [0.55, -0.35], [-0.5, 0.15], [0.5, 0.15], [-0.2, 0.62], [0.2, 0.62], [0, -0.72]]) {
        g.beginPath(); g.ellipse(x * r, y * r, 2.4, 4, 0, 0, TAU); g.fill();
      }
    },
  },
  chocolate: {
    name: 'Chocolate', r: 44, seeds: ['#4a2618', '#6a3a25', '#371a10'],
    draw(g, r) {
      const a = r * 0.74;
      g.fillStyle = '#371a10'; g.beginPath(); g.roundRect(-a, -a, a * 2, a * 2, 7); g.fill();
      g.fillStyle = '#4a2618'; g.beginPath(); g.roundRect(-a, -a, a * 2 - 6, a * 2 - 6, 7); g.fill();
      g.fillStyle = '#6a3a25'; g.beginPath(); g.roundRect(-a * 0.62, -a * 0.62, a * 1.1, a * 1.1, 4); g.fill();
    },
  },
  blueberry: {
    name: 'Blueberries', r: 25, seeds: ['#3d4f9e', '#5a6fc2', '#2a3676'],
    draw(g, r) {
      circle(g, 0, 0, r, '#3d4f9e'); circle(g, -r * 0.25, -r * 0.3, r * 0.5, '#5a6fc2');
      circle(g, r * 0.15, r * 0.12, r * 0.3, '#2a3676');
    },
  },
  pepperoni: {
    name: 'Pepperoni', r: 54, seeds: ['#b5301f', '#c9452f', '#8f2316'],
    draw(g, r, rand) {
      circle(g, 0, 0, r, '#8f2316'); circle(g, 0, 0, r * 0.91, '#b5301f');
      for (let i = 0; i < 7; i++) { const a = rand() * TAU, d = rand() * r * 0.62; circle(g, Math.cos(a) * d, Math.sin(a) * d, 4 + rand() * 5, '#c9452f'); }
    },
  },
  olive: {
    name: 'Olives', r: 25, seeds: ['#2a2230', '#40364a'],
    draw(g, r) { g.lineWidth = r * 0.62; g.strokeStyle = '#2a2230'; g.beginPath(); g.arc(0, 0, r * 0.66, 0, TAU); g.stroke(); g.lineWidth = 3; g.strokeStyle = '#40364a'; g.beginPath(); g.arc(0, 0, r * 0.8, 3.4, 5); g.stroke(); },
  },
  basil: {
    name: 'Basil', r: 42, seeds: ['#3f7a2c', '#5c9a3f', '#2e5f20'],
    draw(g, r) {
      g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.95, -r * 0.2, 0, r); g.quadraticCurveTo(-r * 0.95, -r * 0.2, 0, -r);
      g.fillStyle = '#3f7a2c'; g.fill();
      g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.95, -r * 0.2, 0, r); g.fillStyle = '#5c9a3f'; g.fill();
      g.strokeStyle = '#2e5f20'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -r * 0.8); g.lineTo(0, r * 0.9); g.stroke();
    },
  },
};

const FOODS = [
  {
    word: 'cake', base: 'Frosting', baseSeeds: ['#fff1dc', '#f7dfc0', '#efd0a8'], tops: ['strawberry', 'chocolate', 'blueberry'], counts: [8, 8, 13], R: 392,
    draw(g) {
      const n = 26;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; circle(g, C + Math.cos(a) * 372, C + Math.sin(a) * 372, 48, '#efd0a8'); circle(g, C + Math.cos(a) * 370, C + Math.sin(a) * 370, 38, '#fff1dc'); circle(g, C + Math.cos(a) * 366, C + Math.sin(a) * 366, 15, '#f7dfc0'); }
      circle(g, C, C, 352, '#f7dfc0'); circle(g, C, C, 340, '#fff1dc');
      g.strokeStyle = '#f7dfc0'; g.lineWidth = 7;
      for (let r = 60; r < 330; r += 62) { g.beginPath(); g.arc(C, C, r, r / 40, r / 40 + 4.4); g.stroke(); }
    },
    outline: () => Array.from({ length: 312 }, (_, i) => {
      const a = (i / 312) * TAU, k = Math.abs(Math.cos((i / 12) * Math.PI));
      const r = 391 + 27 * k;
      return [C + Math.cos(a) * r, C + Math.sin(a) * r];
    }),
  },
  {
    word: 'pizza', base: 'Cheese and crust', baseSeeds: ['#f5c65b', '#eab044', '#fbdc8c', '#d99a4e', '#c27d38'], tops: ['pepperoni', 'basil', 'olive'], counts: [9, 8, 14], R: 372,
    draw(g, rand) {
      circle(g, C, C, 418, '#c27d38'); circle(g, C - 3, C - 3, 408, '#d99a4e'); circle(g, C, C, 366, '#eab044'); circle(g, C, C, 356, '#f5c65b');
      for (let i = 0; i < 40; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * 320; circle(g, C + Math.cos(a) * d, C + Math.sin(a) * d, 10 + rand() * 26, rand() < 0.5 ? '#fbdc8c' : '#eab044'); }
    },
    outline: () => Array.from({ length: 120 }, (_, i) => { const a = (i / 120) * TAU; return [C + Math.cos(a) * 418, C + Math.sin(a) * 418]; }),
  },
];

export function bake(which, rand = Math.random) {
  const f = FOODS[which % FOODS.length];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d');
  f.draw(g, rand);
  const placed = [];
  f.tops.forEach((key, t) => {
    const T = TOPPINGS[key];
    // Toppings land in loose clumps, the way real ones do.
    const hubs = Array.from({ length: 3 }, () => { const a = rand() * TAU, d = Math.sqrt(rand()) * 260; return [C + Math.cos(a) * d, C + Math.sin(a) * d]; });
    let left = f.counts[t];
    for (let tries = 0; left > 0 && tries < 900; tries++) {
      const hub = hubs[Math.floor(rand() * 3)], spread = 120 + tries * 0.6;
      const x = hub[0] + (rand() + rand() - 1) * spread, y = hub[1] + (rand() + rand() - 1) * spread;
      if (Math.hypot(x - C, y - C) > f.R - 60 - T.r * 0.4) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + T.r * 1.02)) continue;
      placed.push({ x, y, r: T.r, T });
      left--;
    }
  });
  for (const p of placed) {
    g.save(); g.translate(p.x, p.y); g.rotate(rand() * TAU); p.T.draw(g, p.r, rand); g.restore();
  }
  return {
    canvas, word: f.word, outline: f.outline(),
    ingredients: [
      { name: f.base, seeds: f.baseSeeds.map(hexToLab), tol: 26 },
      ...f.tops.map((k) => ({ name: TOPPINGS[k].name, seeds: TOPPINGS[k].seeds.map(hexToLab), tol: 26 })),
    ],
  };
}
