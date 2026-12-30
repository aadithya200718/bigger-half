import { analyse, guessOutline, setOutline, plainBase, tapIngredient, classify, toFood } from './segment.js';
import { personMeasures, ingredientMeasures, evaluate } from './solver.js';
import { bake } from './demo.js';
import { drawScene, layout, bounds, fit, COLOURS, INK } from './stage.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const LEVELS = [
  { w: 0, text: 'Not for me' }, { w: 1, text: 'Fine' }, { w: 3, text: '♥ Likes' }, { w: 8, text: '♥♥ Loves' },
];
const NAMES = ['Mia', 'Leo', 'Zoe', 'Max', 'Ivy', 'Gus'];
const MAX_PEOPLE = 6;
const canvas = $('canvas'), g = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export const state = {
  photo: null, outline: null, an: null, ingredients: [], labels: null, food: null,
  word: 'cake', isPhoto: false, people: [], mode: 'taste',
  tree: null, best: null, slip: null, result: null, editing: false, tool: 'tap', picked: 1,
};

// ---------- People ----------
const savedNames = (() => { try { return JSON.parse(localStorage.getItem('names')) || []; } catch { return []; } })();
const nameFor = (i) => (typeof savedNames[i] === 'string' && savedNames[i]) || NAMES[i];
function rememberNames() {
  state.people.forEach((p, i) => { savedNames[i] = p.name; });
  try { localStorage.setItem('names', JSON.stringify(savedNames)); } catch { /* private mode */ }
}
/** A starting guess to edit: each person loves something different. */
function defaultTastes(i) {
  const tops = state.ingredients.length - 1;
  const love = tops === 0 ? -1 : tops === 1 ? 1 - (i % 2) : 1 + (i % tops);
  return state.ingredients.map((_, k) => (k === love ? 3 : 1));
}
const resetTastes = () => state.people.forEach((p, i) => { p.tastes = defaultTastes(i); });
const nameOf = (i) => state.people[i].name.trim() || `Person ${i + 1}`;

// ---------- Solving ----------
let worker = null, job = 0, busy = false, queued = false;
function onSolved({ data }) {
  busy = false;
  if (queued) { queued = false; requestSolve(); return; }
  if (data.id !== job || state.editing) return;
  state.best = data.tree; state.slip = data.slip;
  $('best').hidden = true;
  animateTo(data.tree);
}
function requestSolve() {
  if (busy) { queued = true; return; }
  busy = true;
  if (!worker) {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = onSolved;
    worker.onerror = () => { busy = false; $('claim').textContent = 'The solver could not start. Please update your browser and reload.'; };
  }
  worker.postMessage({
    id: ++job, food: state.food, nIngredients: state.ingredients.length, equal: state.mode === 'equal',
    weights: state.people.map((p) => p.tastes.map((l) => LEVELS[l].w)),
  });
}
function measures() {
  const n = state.ingredients.length;
  return state.mode === 'equal' ? ingredientMeasures(state.food, n)
    : personMeasures(state.food, state.people.map((p) => p.tastes.map((l) => LEVELS[l].w)), n);
}
function measure(tree) {
  state.tree = tree;
  state.result = evaluate(state.food, measures(), tree, state.people.length, state.mode === 'equal');
}
/** What each person's label says: share by taste, or plain size. */
const shares = () => (state.mode === 'equal' ? state.result.size : state.result.shares);

// ---------- Animation ----------
let anim = null, frame = 0, gap = 0, memory = {}, glow = null, glowUntil = 0, grips = [], view = null;
const sameShape = (a, b) => (!a.cut && !b.cut ? a.person === b.person : !!a.cut && !!b.cut && sameShape(a.a, b.a) && sameShape(a.b, b.b));
function between(a, b, k, c) {
  if (!a.cut) return b;
  const dot = (t) => c[0] * Math.cos(t) + c[1] * Math.sin(t);
  let dt = (b.cut.t - a.cut.t) % (2 * Math.PI);
  if (dt > Math.PI) dt -= 2 * Math.PI; if (dt < -Math.PI) dt += 2 * Math.PI;
  const t = a.cut.t + dt * k;
  const ra = a.cut.r - dot(a.cut.t), rb = b.cut.r - dot(b.cut.t);
  return { cut: { t, r: dot(t) + ra + (rb - ra) * k }, a: between(a.a, b.a, k, c), b: between(a.b, b.b, k, c) };
}
const turned = (n, by, c) => (!n.cut ? n : between(n, { cut: { t: n.cut.t + by, r: n.cut.r - c[0] * Math.cos(n.cut.t) - c[1] * Math.sin(n.cut.t) + c[0] * Math.cos(n.cut.t + by) + c[1] * Math.sin(n.cut.t + by) }, a: n.a, b: n.b }, 1, c));

function animateTo(tree) {
  const b = bounds(state.outline), c = [b.cx, b.cy];
  if (calm.matches) { measure(tree); gap = 1; anim = null; showResult(); paint(); return; }
  const from = state.tree && sameShape(state.tree, tree) ? state.tree : turned(tree, 1.3, c);
  anim = { from, to: tree, c, start: performance.now(), ms: 1100 };
  paint();
}
function paint() { if (!frame) frame = requestAnimationFrame(draw); }

function draw(now) {
  frame = 0;
  const W = canvas.clientWidth, H = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (!W || !state.photo) return;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); memory = {}; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (state.editing) { drawEditor(W, H); return; }

  let more = false;
  if (anim) {
    const k = Math.min(1, Math.max(0, (now - anim.start) / anim.ms)), e = 1 - (1 - k) ** 3;
    measure(k === 1 ? anim.to : between(anim.from, anim.to, e, anim.c));
    gap = Math.max(0, (k - 0.75) * 4);
    showSum();
    if (k === 1) { anim = null; showResult(); } else more = true;
  }
  if (!state.tree || !state.result) return;
  const top = $('sum').parentElement.offsetHeight + 12;
  const size = Math.max(26, Math.min(58, W * 0.085)) * (state.people.length > 3 ? 0.78 : 1);
  const room = { x: 46, y: top + 40, w: W - 92, h: H - top - 40 - (W < 700 ? size * 1.7 : 60) };
  view = fit(state.outline, room);
  memory.moving = false;
  const lit = glow && now < glowUntil;
  grips = drawScene(g, W, H, { ...state, shares: shares() }, view, {
    gap: gap * 9, memory, glow: lit ? glow : null, handles: state.people.length < 4,
    labelBox: { x: 8, y: top, w: W - 16, h: H - top - ($('best').hidden ? 8 : 74), size },
  });
  if (more || memory.moving || lit) paint();
}

// ---------- Words ----------
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const pct = (v) => `${Math.round(v * 100)}%`;
const cutsText = (n) => (n === 2 ? 'One straight cut' : `${['', '', 'Two', 'Three', 'Four', 'Five'][n - 1]} straight cuts`);

function showSum() {
  const s = shares();
  $('sum').textContent = `${s.map(pct).join(' + ')} = 1 ${state.word}`;
  $('sum').classList.toggle('long', s.length > 2);
}
function showResult() {
  showSum();
  const n = state.people.length, r = state.result, mine = state.tree !== state.best;
  const who = mine ? 'Your own cut' : cutsText(n);
  const items = [];
  if (state.mode === 'equal') {
    $('claim').textContent = r.worst < 0.01 ? `${who}. Every topping is split evenly too.` : `${who}. Toppings are split as evenly as possible.`;
    items.push(r.worst < 0.005 ? 'Every ingredient is split evenly, to within half a percentage point.'
      : `The least even ingredient is off by ${(r.worst * 100).toFixed(1)} percentage points.`);
    if (n === 2) items.push('One cut can always halve any two ingredients exactly. With three or more, this is the closest single cut found.');
  } else {
    const all = r.min > 1 / n + 0.005, ok = r.min > 1 / n - 0.005;
    $('claim').textContent = !ok ? `${who}. Someone is getting less than a fair share.`
      : all ? `${who}. ${n === 2 ? 'You both get more than half of what you care about.' : 'You all get more than a fair share of what you care about.'}`
        : `${who}. Your tastes match, so an even split is the best there is.`;
    items.push(`A fair share would be ${pct(1 / n)}. The lowest anyone gets is ${pct(r.min)}, judged by their own taste.`);
    const jealous = r.table.flatMap((row, p) => { const top = row.indexOf(Math.max(...row)); return row[top] > row[p] + 0.005 ? [`${nameOf(p)} would rather have ${nameOf(top)}’s piece`] : []; });
    items.push(jealous.length ? `${list(jealous)}.` : 'Nobody would swap pieces.');
    if (!mine && state.slip !== null) {
      items.push(state.slip >= 1 / n ? `If the knife slips by 2% of the width, everyone still gets at least ${pct(state.slip)}.`
        : `Cut carefully: slipping by 2% of the width could leave someone with ${pct(state.slip)}.`);
    }
  }
  $('verdict').replaceChildren(...items.map((t) => make('li', { textContent: t })));

  const total = state.ingredients.map((_, i) => r.cells.reduce((s, row) => s + row[i], 0));
  const head = make('tr', {}, make('th', { textContent: 'On each piece' }));
  state.people.forEach((_, i) => { const th = make('th', { textContent: nameOf(i) }); th.style.setProperty('--c', COLOURS[i]); head.append(th); });
  const row = (name, vals) => make('tr', {}, make('th', { textContent: name, scope: 'row' }), ...vals.map((v) => make('td', { textContent: pct(v) })));
  $('table').replaceChildren(make('thead', {}, head), make('tbody', {},
    ...state.ingredients.flatMap((ing, i) => (total[i] ? [row(ing.name, r.cells.map((c) => c[i] / total[i]))] : [])), row('Total size', r.size)));
  drawGuide();
}

/** Close-ups of where each cut enters and leaves the food. */
function drawGuide() {
  const { photo, outline, tree } = state, b = bounds(outline), m = Math.max(b.w, b.h);
  const box = [[b.x0 - m, b.y0 - m], [b.x1 + m, b.y0 - m], [b.x1 + m, b.y1 + m], [b.x0 - m, b.y1 + m]];
  const { cuts } = layout(tree, box, outline);
  $('guide').replaceChildren(...cuts.filter((c) => c.food).map((c, i) => {
    const el = make('canvas', { width: 680, height: 330, role: 'img', ariaLabel: `Close-ups of both ends of cut ${i + 1}` }), x = el.getContext('2d');
    c.food.forEach((p, k) => {
      const cx = 165 + k * 350, z = 330 / (m * 0.36);
      x.save(); x.beginPath(); x.arc(cx, 165, 160, 0, 7); x.clip();
      x.fillStyle = '#f3eff7'; x.fillRect(cx - 165, 0, 330, 330);
      x.translate(cx, 165); x.scale(z, z); x.translate(-p[0], -p[1]);
      x.save(); x.beginPath(); outline.forEach((q, j) => (j ? x.lineTo(...q) : x.moveTo(...q))); x.closePath(); x.clip();
      x.drawImage(photo, 0, 0); x.restore();
      x.beginPath(); x.moveTo(...c.seg[0]); x.lineTo(...c.seg[1]);
      x.lineWidth = 9 / z; x.strokeStyle = '#fff'; x.stroke(); x.lineWidth = 5 / z; x.strokeStyle = INK; x.stroke();
      x.restore();
    });
    const label = cuts.length === 1 ? 'Cut straight between these two spots.' : i === 0 ? 'Cut 1: all the way across, between these two spots.' : `Cut ${i + 1}: only through its own piece, between these two spots.`;
    return make('div', { className: 'step' }, make('p', { textContent: label }), el);
  }));
}

// ---------- Panel ----------
function swatch(i) {
  const { an, labels, photo } = state;
  let best = -1, bs = -1;
  for (let y = 3; y < an.h - 3; y += 2) for (let x = 3; x < an.w - 3; x += 2) {
    if (labels[y * an.w + x] !== i) continue;
    let s = 0;
    for (let d = 1; d <= 3; d++) for (const o of [d, -d, d * an.w, -d * an.w]) if (labels[y * an.w + x + o] === i) s++;
    if (s > bs) { bs = s; best = y * an.w + x; }
  }
  const c = make('canvas', { width: 80, height: 80 }), x = c.getContext('2d');
  if (best < 0) { x.fillStyle = '#ddd6e4'; x.fillRect(0, 0, 80, 80); return c.toDataURL(); }
  const r = Math.max(photo.width, photo.height) * 0.045;
  x.drawImage(photo, ((best % an.w) + 0.5) * an.sx - r, (((best / an.w) | 0) + 0.5) * an.sy - r, r * 2, r * 2, 0, 0, 80, 80);
  return c.toDataURL();
}

function showPeople() {
  const pics = state.ingredients.map((_, i) => swatch(i));
  const present = state.ingredients.map((_, i) => state.labels.includes(i));
  $('people').replaceChildren(...state.people.map((p, i) => {
    const input = make('input', { value: p.name, maxLength: 20, ariaLabel: `Name of person ${i + 1}`, autocomplete: 'off' });
    input.oninput = () => { p.name = input.value; rememberNames(); if (state.result) { showResult(); paint(); } };
    const who = make('div', { className: 'who' }, make('span', { className: 'dot' }), input);
    if (state.people.length > 2) {
      const x = make('button', { className: 'x', textContent: '×', ariaLabel: `Remove ${nameOf(i)}` });
      x.onclick = () => { state.people.splice(i, 1); state.tree = null; memory = {}; showPeople(); requestSolve(); };
      who.append(x);
    }
    const tastes = make('div', { className: 'tastes' }, ...state.ingredients.flatMap((ing, k) => {
      if (!present[k]) return [];
      const small = make('small'), btn = make('button', { className: 'taste' }, make('img', { src: pics[k], alt: '' }), make('span', {}, make('b', { textContent: ing.name }), small));
      const show = () => { btn.dataset.level = p.tastes[k]; small.textContent = LEVELS[p.tastes[k]].text; btn.ariaLabel = `${nameOf(i)}, ${ing.name}: ${LEVELS[p.tastes[k]].text.replace(/♥+ /, '')}. Tap to change.`; };
      btn.onclick = () => { p.tastes[k] = (p.tastes[k] + 1) % LEVELS.length; show(); flash(k); requestSolve(); };
      show();
      return [btn];
    }));
    const el = make('div', { className: 'person' }, who, tastes);
    el.style.setProperty('--c', COLOURS[i]);
    return el;
  }));
  $('add').hidden = state.people.length >= MAX_PEOPLE;
  const equal = state.mode === 'equal';
  $('taste-hint').textContent = equal ? 'Identical pieces ignore tastes. Switch to “By taste” to use them.' : 'Tap a topping to change how much that person wants it.';
}

/** Mask of one ingredient, as an overlay the size of the analysis grid. */
function maskOf(i, rgba) {
  const { an, labels } = state, c = make('canvas', { width: an.w, height: an.h }), x = c.getContext('2d'), im = x.createImageData(an.w, an.h);
  labels.forEach((l, k) => { if (l === i) im.data.set(rgba, k * 4); });
  x.putImageData(im, 0, 0);
  return c;
}
function flash(i) { glow = maskOf(i, [255, 255, 255, 150]); glowUntil = performance.now() + 450; paint(); }

// ---------- Loading food ----------
function useFood({ canvas: photo, outline, ingredients, word, isPhoto }) {
  Object.assign(state, { photo, outline, word, isPhoto, tree: null, best: null, result: null });
  state.an = analyse(photo);
  if (!outline) state.outline = guessOutline(state.an).outline;
  setOutline(state.an, state.outline);
  state.ingredients = ingredients || plainBase(state.an);
  relabel();
  memory = {};
}
function relabel() {
  state.labels = classify(state.an, state.ingredients);
  state.food = toFood(state.an, state.labels);
}
function startCutting() {
  state.editing = false; state.tree = null; memory = {};
  $('view-edit').hidden = true; $('view-cut').hidden = false;
  $('source').textContent = state.isPhoto ? '' : 'This is a drawing with random toppings, cut by the same code that reads your photos.';
  $('again').textContent = state.isPhoto ? 'Fix the toppings' : 'Another example';
  $('best').hidden = true;
  canvas.classList.remove('editing');
  showPeople(); toTop(); requestSolve();
}
let turn = 0;
function example() {
  useFood({ ...bake(turn++), isPhoto: false });
  resetTastes();
  startCutting();
}
async function loadPhoto(file) {
  try {
    const url = URL.createObjectURL(file), img = new Image();
    img.src = url; await img.decode();
    takePhoto(img, img.naturalWidth, img.naturalHeight);
    URL.revokeObjectURL(url);
  } catch { $('camera').open || openCamera(false); $('cam-msg').textContent = 'That file could not be opened as a photo. Try a JPEG or PNG.'; }
}
export function takePhoto(source, w, h) {
  const k = Math.min(1, 1100 / Math.max(w, h));
  const c = make('canvas', { width: Math.round(w * k), height: Math.round(h * k) });
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  useFood({ canvas: c, word: 'whole', isPhoto: true });
  resetTastes();
  closeCamera(); edit('outline');
}

// ---------- Editor ----------
const HINTS = {
  tap: 'Tap one piece on the photo. If something is missed, slide “Colour match” or paint it in.',
  outline: 'The white line is my guess. Draw around the food to replace it.',
  paint: 'Paint over anything I missed for the selected topping.',
  erase: 'Rub out anything that isn’t the selected topping.',
};
let overlay = null, stroke = null;
function edit(tool) {
  state.editing = true; job++;
  $('view-cut').hidden = true; $('view-edit').hidden = false; $('best').hidden = true;
  $('sum').classList.remove('long');
  canvas.classList.add('editing');
  state.picked = Math.min(1, state.ingredients.length - 1);
  setTool(tool);
  toTop();
}
const toTop = () => { $('panel').scrollTop = 0; scrollTo(0, 0); };
function setTool(t) {
  state.tool = t;
  $('edit-hint').textContent = HINTS[t];
  const first = t === 'outline';
  $('sum').textContent = first ? 'Circle your food' : 'Tap a topping';
  $('claim').textContent = first ? 'Draw a loop around it, right on the photo.' : 'Pick the ones people care about. One tap finds them all.';
  $('cut-it').textContent = first ? 'The outline is right' : 'Cut it';
  $('ingredients').hidden = first;
  document.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tool === t));
  showIngredients();
}
function refreshEditor() { relabel(); showIngredients(); }
function showIngredients() {
  overlay = state.picked > 0 ? maskOf(state.picked, [255, 255, 255, 185]) : null;
  const total = state.food.n;
  $('ingredients').replaceChildren(...state.ingredients.map((ing, i) => {
    const name = make('input', { type: 'text', value: ing.name, maxLength: 22, ariaLabel: 'Topping name' });
    name.oninput = () => { ing.name = name.value; };
    name.onfocus = () => { if (state.picked !== i) { state.picked = i; mark(); } };
    const row = make('div', { className: 'ing' }, make('img', { src: swatch(i), alt: '' }), name);
    row.onclick = (e) => { if (e.target.closest('button, input')) return; state.picked = i; mark(); };
    if (i > 0) {
      const x = make('button', { className: 'x', textContent: '×', ariaLabel: `Remove ${ing.name}` });
      x.onclick = () => {
        // Its colours go back to being part of the base.
        state.ingredients[0].seeds.push(...ing.seeds);
        state.ingredients.splice(i, 1);
        state.an.paint = state.an.paint.map((v) => (v === i ? 0 : v > i ? v - 1 : v));
        state.people.forEach((p) => p.tastes.splice(i, 1));
        state.picked = Math.min(state.picked, state.ingredients.length - 1); refreshEditor();
      };
      const range = make('input', { type: 'range', min: 8, max: 60, value: ing.tol });
      range.oninput = () => { ing.tol = +range.value; state.picked = i; relabel(); mark(); };
      row.append(x, make('label', {}, 'Colour match', range));
    }
    row.dataset.i = i;
    return row;
  }));
  function mark() {
    overlay = state.picked > 0 ? maskOf(state.picked, [255, 255, 255, 185]) : null;
    document.querySelectorAll('.ing').forEach((r) => r.classList.toggle('on', +r.dataset.i === state.picked));
    paint();
  }
  $('cut-it').disabled = total < 50;
  mark();
}
function drawEditor(W, H) {
  const { photo, outline } = state, top = $('sum').parentElement.offsetHeight + 12;
  g.fillStyle = COLOURS[2]; g.fillRect(0, 0, W, H);
  const box = { x: 12, y: top, w: W - 24, h: H - top - 14 };
  view = fit([[0, 0], [photo.width, 0], [photo.width, photo.height], [0, photo.height]], box);
  const { x, y, s } = view;
  g.save(); g.translate(x, y); g.scale(s, s);
  g.drawImage(photo, 0, 0);
  const path = () => { g.beginPath(); outline.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); };
  g.beginPath(); g.rect(0, 0, photo.width, photo.height);
  outline.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath();
  g.fillStyle = 'rgba(31,16,48,.62)'; g.fill('evenodd');
  if (overlay && state.tool !== 'outline') {
    // Everything except the selected topping goes dim, so the match is obvious.
    g.save(); path(); g.clip(); g.imageSmoothingEnabled = false;
    g.globalCompositeOperation = 'source-over'; g.drawImage(overlay, 0, 0, photo.width, photo.height); g.restore();
  }
  path(); g.lineWidth = 4 / s; g.strokeStyle = '#fff'; g.stroke();
  if (stroke && state.tool === 'outline') { g.beginPath(); stroke.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.lineWidth = 5 / s; g.strokeStyle = COLOURS[0]; g.stroke(); }
  g.restore();
}
function brush([px, py]) {
  const { an } = state, r = Math.max(2, Math.max(an.w, an.h) * 0.022), cx = px / an.sx, cy = py / an.sy;
  const v = state.tool === 'paint' ? state.picked : 0;
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(an.h - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(an.w - 1, cx + r); x++) {
    const k = y * an.w + x;
    if (Math.hypot(x - cx, y - cy) <= r && (state.tool === 'paint' || state.labels[k] === state.picked)) an.paint[k] = v;
  }
}

// ---------- Pointer and keyboard ----------
const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const toPhoto = ([x, y]) => [(x - view.x) / view.s, (y - view.y) / view.s];
function gripAt(p) {
  let best = null, bd = 34;
  for (const h of grips) for (const end of ['a', 'z']) { const d = Math.hypot(h[end][0] - p[0], h[end][1] - p[1]); if (d < bd) { bd = d; best = { node: h.node, fixed: h[end === 'a' ? 'z' : 'a'] }; } }
  return best;
}
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  if (!view) return;
  if (state.editing) {
    canvas.setPointerCapture(e.pointerId);
    const p = toPhoto(at(e));
    if (state.tool === 'tap') {
      const cell = state.an.inside[Math.floor(p[1] / state.an.sy) * state.an.w + Math.floor(p[0] / state.an.sx)];
      if (!cell) return;
      if (state.ingredients.length >= 7) { $('edit-hint').textContent = 'Seven ingredients is the limit. Remove one first.'; return; }
      const had = state.ingredients.length;
      state.picked = tapIngredient(state.an, state.ingredients, ...p);
      if (!state.ingredients[0].seeds.length) state.ingredients[0].seeds.push([999, 999, 999]);
      if (state.ingredients.length > had) resetTastes(); refreshEditor();
    } else { stroke = [p]; if (state.tool !== 'outline' && state.picked > 0) { brush(p); relabel(); showIngredients(); } }
    return;
  }
  const h = !anim && gripAt(at(e));
  if (h) { drag = h; canvas.setPointerCapture(e.pointerId); e.preventDefault(); }
});
// Without this, a vertical drag on a handle scrolls the page on touch screens.
canvas.addEventListener('touchstart', (e) => { const t = e.touches[0]; if (!state.editing && !anim && gripAt(at(t))) e.preventDefault(); }, { passive: false });
canvas.addEventListener('pointermove', (e) => {
  if (state.editing) {
    if (!stroke) return;
    const p = toPhoto(at(e)); stroke.push(p);
    if (state.tool !== 'outline' && state.picked > 0) { brush(p); relabel(); overlay = maskOf(state.picked, [255, 255, 255, 185]); }
    paint(); return;
  }
  if (!drag) { canvas.classList.toggle('grab', !!gripAt(at(e))); return; }
  const p = toPhoto(at(e)), q = toPhoto(drag.fixed), l = Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (l < 20) return;
  let nx = -(p[1] - q[1]) / l, ny = (p[0] - q[0]) / l;
  const { t } = drag.node.cut;
  if (nx * Math.cos(t) + ny * Math.sin(t) < 0) { nx = -nx; ny = -ny; }
  moveCut(drag.node, Math.atan2(ny, nx), p[0] * nx + p[1] * ny, drag);
});
function moveCut(node, t, r, holder) {
  const next = { ...node, cut: { t, r } };
  const swap = (n) => (n === node ? next : n.cut ? { ...n, a: swap(n.a), b: swap(n.b) } : n);
  if (holder) holder.node = next;
  measure(swap(state.tree)); gap = 0; showSum(); $('best').hidden = false; paint();
}
const drop = () => {
  if (stroke) {
    const s = stroke; stroke = null;
    if (state.tool === 'outline') {
      if (s.length > 8 && bounds(s).w > 30 && bounds(s).h > 30) {
        state.outline = s.map(([x, y]) => [Math.max(0, Math.min(state.photo.width, x)), Math.max(0, Math.min(state.photo.height, y))]);
        setOutline(state.an, state.outline);
        state.ingredients = plainBase(state.an); state.an.paint.fill(-1);
        state.picked = 0; resetTastes(); relabel(); setTool('tap');
      } else { $('edit-hint').textContent = 'That loop was too small. Draw all the way around the food.'; paint(); }
    } else refreshEditor();
  }
  if (drag) { drag = null; gap = 1; showResult(); paint(); }
};
canvas.addEventListener('pointerup', drop);
canvas.addEventListener('pointercancel', drop);
canvas.addEventListener('keydown', (e) => {
  const turnBy = { ArrowLeft: -0.03, ArrowRight: 0.03 }[e.key], shift = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if ((!turnBy && !shift) || state.editing || anim || !state.tree?.cut) return;
  e.preventDefault();
  const b = bounds(state.outline), { t, r } = state.tree.cut, off = r - b.cx * Math.cos(t) - b.cy * Math.sin(t);
  const nt = t + (turnBy || 0);
  moveCut(state.tree, nt, b.cx * Math.cos(nt) + b.cy * Math.sin(nt) + off + (shift || 0) * b.w * 0.01);
  gap = 1; showResult();
});

// ---------- Camera ----------
let stream = null, lining = false;
async function openCamera(lineup) {
  lining = lineup;
  $('shoot').hidden = lineup; $('pick').hidden = lineup;
  $('shoot').disabled = true;
  $('cam-msg').textContent = 'Starting the camera…';
  if (!$('camera').open) $('camera').showModal();
  const o = $('overlay'); o.width = o.height = 1;
  try {
    const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    if (!$('camera').open) { got.getTracks().forEach((t) => t.stop()); return; }
    stream = got;
    $('video').srcObject = got; await $('video').play();
    $('shoot').disabled = false;
    $('cam-msg').textContent = lineup ? 'Move until the food fills the white outline, then cut along the lines.' : 'Hold it straight above the food.';
    if (lineup) drawLineup();
  } catch {
    $('cam-msg').textContent = lineup ? 'This needs the camera. The close-ups on the page show the same cut.' : 'No camera here. Choose a photo instead.';
  }
}
function closeCamera() {
  stream?.getTracks().forEach((t) => t.stop()); stream = null; $('video').srcObject = null;
  if ($('camera').open) $('camera').close();
}
function drawLineup() {
  const o = $('overlay'), { outline, tree } = state, b = bounds(outline);
  o.width = o.clientWidth * 2; o.height = o.clientHeight * 2;
  const x = o.getContext('2d'), v = fit(outline, { x: o.width * 0.08, y: o.height * 0.08, w: o.width * 0.84, h: o.height * 0.84 }), m = b.w + b.h;
  const { cuts } = layout(tree, [[b.x0 - m, b.y0 - m], [b.x1 + m, b.y0 - m], [b.x1 + m, b.y1 + m], [b.x0 - m, b.y1 + m]], outline);
  const p = (q) => [q[0] * v.s + v.x, q[1] * v.s + v.y];
  x.beginPath(); outline.forEach((q, i) => (i ? x.lineTo(...p(q)) : x.moveTo(...p(q)))); x.closePath();
  for (const [w, c] of [[9, INK], [5, '#fff']]) { x.lineWidth = w; x.strokeStyle = c; x.stroke(); }
  for (const c of cuts) if (c.food) for (const [w, col] of [[14, INK], [8, COLOURS[0]]]) { x.beginPath(); x.moveTo(...p(c.food[0])); x.lineTo(...p(c.food[1])); x.lineWidth = w; x.strokeStyle = col; x.stroke(); }
}

// ---------- Share picture ----------
async function savePicture() {
  const W = 1080, H = 1350, c = make('canvas', { width: W, height: H }), x = c.getContext('2d');
  await document.fonts.ready;
  drawScene(x, W, H, { ...state, shares: shares() }, fit(state.outline, { x: 130, y: 330, w: W - 260, h: 800 }), { gap: 18, handles: false, labelBox: { x: 20, y: 300, w: W - 40, h: H - 380, size: state.people.length > 3 ? 74 : 96 } });
  x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const text = $('sum').textContent;
  let size = 130; do { size -= 4; x.font = `${size}px "Bagel Fat One", sans-serif`; } while (x.measureText(text).width > W - 100 && size > 30);
  x.fillText(text, W / 2, 180);
  x.font = '600 38px "Familjen Grotesk Variable", sans-serif';
  x.fillText('Each share is judged by that person’s own taste.', W / 2, 245);
  x.fillText('Bigger Half', W / 2, H - 36);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
  const file = new File([blob], 'bigger-half.png', { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch { /* closed the share sheet */ }
    return;
  }
  const a = make('a', { href: URL.createObjectURL(blob), download: file.name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- Wiring ----------
$('own').onclick = () => openCamera(false);
$('again').onclick = () => (state.isPhoto ? edit('tap') : example());
$('retake').onclick = () => openCamera(false);
$('cut-it').onclick = () => (state.tool === 'outline' ? setTool('tap') : startCutting());
$('best').onclick = () => { $('best').hidden = true; animateTo(state.best); };
$('add').onclick = () => {
  const i = state.people.length, names = state.people.map((p) => p.name);
  state.people.push({ name: [nameFor(i), ...NAMES].find((n) => !names.includes(n)) || `Person ${i + 1}`, tastes: defaultTastes(i) });
  state.tree = null; memory = {}; showPeople(); requestSolve();
};
document.querySelectorAll('[name=mode]').forEach((r) => { r.onchange = () => { state.mode = r.value; showPeople(); requestSolve(); }; });
document.querySelectorAll('[data-tool]').forEach((b) => { b.onclick = () => setTool(b.dataset.tool); });
$('lineup').onclick = () => openCamera(true);
$('save').onclick = savePicture;
$('close-cam').onclick = closeCamera;
$('camera').addEventListener('close', closeCamera);
$('pick').onclick = () => $('file').click();
$('file').onchange = () => { const f = $('file').files[0]; $('file').value = ''; if (f) loadPhoto(f); };
$('shoot').onclick = () => { const v = $('video'); if (v.videoWidth) takePhoto(v, v.videoWidth, v.videoHeight); };
new ResizeObserver(() => { memory = {}; paint(); if (lining && $('camera').open && stream) drawLineup(); }).observe($('stage'));
document.fonts.ready.then(paint);
document.fonts.load('40px "Bagel Fat One"').then(paint, () => {});

state.people = [0, 1].map((i) => ({ name: nameFor(i), tastes: [] }));
document.querySelector('[name=mode][value=taste]').checked = true;
example();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
