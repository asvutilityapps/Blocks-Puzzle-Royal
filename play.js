// Block Star's page: one set of blocks plays the board at the top and rebuilds itself into every part of the story.
import { createGL } from './gl.js';
import { Board, SHAPES } from './rules.js';
import LOOKS from './looks.js';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const root = document.documentElement, canvas = $('#world');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const small = Math.min(screen.width, screen.height) < 700;
const N = 150, BITS = calm ? 0 : small ? 110 : 190, GLOWS = 160;
let R; try { R = createGL(canvas, N + 65 + 40 + BITS, GLOWS, small); } catch (e) { console.warn(e); }
if (!R) root.classList.add('flat'); else start();

function start() {
  root.classList.add('live');
  /* ── small maths ── */
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), lin = h => hex(h).map(v => v * v * (v * .305 + .695));
  const rnd = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 9.13) * 43758.5453; return s - Math.floor(s); };
  const euler = (x, y, z) => { const [a, b, c] = [Math.cos(x / 2), Math.cos(y / 2), Math.cos(z / 2)], [d, e, f] = [Math.sin(x / 2), Math.sin(y / 2), Math.sin(z / 2)]; return [d * b * c + a * e * f, a * e * c - d * b * f, a * b * f + d * e * c, a * b * c - d * e * f]; };
  const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qr = (q, v) => { const [x, y, z, w] = q, a = y * v[2] - z * v[1] + w * v[0], b = z * v[0] - x * v[2] + w * v[1], c = x * v[1] - y * v[0] + w * v[2]; return [v[0] + 2 * (y * c - z * b), v[1] + 2 * (z * a - x * c), v[2] + 2 * (x * b - y * a)]; };
  const PAL = ['#F2605C', '#F59E3B', '#F5D04A', '#3CCB86', '#3FC4EA', '#5A84F2', '#FF8FC8'].map(lin), GOLD = ['#FFE28A', '#FFC93C', '#E89A1C'].map(lin);
  const NAVY = lin('#10173C'), CELL = lin('#1C2660'), WHITE = lin('#F4F6FF'), DARK = lin('#26335F');

  /* ── the page's measures: 20 units fill the canvas's height ── */
  const D = 40, scenes = $$('.scene'), pins = scenes.map(s => $('.pin', s)); let W = 20, H = 1, vw = 1, vh = 1, tops = [], runs = [], rects = [], texts = [], iRect, dpr = Math.min(devicePixelRatio || 1, 2), tall = false;
  const wx = px => (px - vw / 2) * 20 / H, wy = py => -(py - H / 2) * 20 / H;
  function measure() {
    vw = root.clientWidth; vh = innerHeight; const cr = canvas.getBoundingClientRect(); H = cr.height; W = 20 * vw / H; tall = matchMedia('(max-width:819px) and (min-height:561px),(max-width:639px),(max-width:1100px) and (orientation:portrait)').matches;
    const cw = Math.round(vw * dpr), ch = Math.round(H * dpr); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    tops = scenes.map(s => s.getBoundingClientRect().top + scrollY); runs = scenes.map((s, k) => Math.max(1, s.offsetHeight - pins[k].offsetHeight));
    rects = scenes.map((s, k) => { const p = pins[k].getBoundingClientRect(), r = $('.stage', s).getBoundingClientRect(); return { x: wx(r.left + r.width / 2), y: wy(r.top - p.top + r.height / 2), w: r.width * 20 / H, h: r.height * 20 / H }; });
    texts = scenes.map((s, k) => { const p = pins[k].getBoundingClientRect(); return $$('.words>*,.shelf', s).filter(e => e.offsetWidth).map(e => { const r = e.getBoundingClientRect(); return [wx(r.left), wx(r.right), wy(r.bottom - p.top), wy(r.top - p.top)]; }).reduce((a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])]); });
    const p = pins[0].getBoundingClientRect(), r = $('#slot').getBoundingClientRect(); iRect = { x: wx(r.left + r.width / 2), y: wy(r.top - p.top + r.height / 2), h: r.height * 20 / H };
    const g = fit(0, 9.3, 14.6), Y = rects[0].y + .75 * g, top = H / 2 - (Y - 4.55 * g) * H / 20, st = $('#pad').style;   // only the tray takes the finger; everywhere else the page scrolls
    st.left = (rects[0].x - 5 * g) * H / 20 + vw / 2 + 'px'; st.width = 10 * g * H / 20 + 'px'; st.top = top + 'px'; st.height = 3.4 * g * H / 20 + 'px';
  }
  /** Where the page is: scene number + 0-0.7 while it is pinned, 0.7-1 on the way to the next. */
  function where(y) {
    let k = 0; while (k < tops.length - 1 && y >= tops[k + 1]) k++;
    const a = y - tops[k]; if (k === tops.length - 1) return k + .7 * clamp(a / runs[k]);
    return a <= runs[k] ? k + .7 * clamp(a / runs[k]) : k + .7 + .3 * clamp((a - runs[k]) / (tops[k + 1] - tops[k] - runs[k]));
  }
  const fit = (k, w, h) => Math.min(rects[k].w / w, rects[k].h / h);

  /* ── state ── */
  const game = new Board(), now = () => performance.now() / 1000;
  let T0 = now(), t = 0, u = 0, us = 0, mx = 0, my = 0, tmx = 0, tmy = 0, px = -9999, py = 0, sway = 0;
  const cellFx = Array(64).fill(null);                        // a cleared cell keeps its colour until its light arrives
  let drag = null, hop = -9, joy = -9, jolt = -9;
  const A = Array.from({ length: N }, (_, i) => ({ p: [0, 0, -20], v: [0, 0, 0], q: [0, 0, 0, 1], s: 0, c: [1, 1, 1], l: -1, g: 0, set: false, r: [rnd(i, 1) - .5, rnd(i, 2) - .5, rnd(i, 3) - .5], ax: euler(rnd(i, 4) * 6, rnd(i, 5) * 6, 0) }));
  const O = () => ({ p: [0, 0, 0], q: [0, 0, 0, 1], s: 0, c: PAL[0], l: -1, g: 0, w: 11 });

  /* ── formations ── */
  /** 0 where part k's words are, 1 well clear of them: loose blocks and clouds shrink away before they reach the text. */
  const clearOf = (k, x, y, z, r = .8) => { const m = D / (D - z), b = texts[k]; x *= m; y *= m; const d = Math.max(b[0] - x, x - b[1], b[2] - y, y - b[3]); return ss(r * .5, r + 1.4, d); };
  const drift = (i, o, k) => {                                   // out of the story: far away, floating
    const z = -13 - rnd(i, 6) * 17, m = 1 - z / D, X = (rnd(i, 7) - .5) * W * m * 1.15; let y = (rnd(i, 8) - .5) * 25 * m + us * (2.4 - z * .09) + Math.sin(t * .3 + i) * .4; const span = 25 * m; y = ((y + span / 2) % span + span) % span - span / 2;
    o.p[0] = X; o.p[1] = y; o.p[2] = z; o.q = euler(t * .1 * (rnd(i, 9) - .5) * 3 + i, t * .13 * (rnd(i, 10) - .5) * 3 + i * 2, 0); o.s = (.55 + rnd(i, 11) * .8) * (i % 6 < (tall ? 1 : 2) ? clearOf(k, X, y, z) : 0); o.c = PAL[i % 7]; o.l = -1; o.g = 0; o.w = 5;
  };
  const put = (g, o, x, y, z, s, c, w = 11) => { const v = qr(g.q, [x * g.s, y * g.s, z * g.s]); o.p[0] = g.x + v[0]; o.p[1] = g.y + v[1]; o.p[2] = g.z + v[2]; o.q = g.q; o.s = s * g.s; o.c = c; o.l = -1; o.g = 0; o.w = w; };
  const pix = (rows, z = 0) => { const h = rows.length, w = Math.max(...rows.map(r => r.length)), a = []; rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') a.push({ x: x - (w - 1) / 2, y: (h - 1) / 2 - y, z, ch }); })); return a; };

  // 1 · six lines with one piece
  const six = (() => { const a = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const R3 = r > 1 && r < 5, C3 = c > 2 && c < 6; a.push(R3 && C3 ? 0 : R3 || C3 ? 1 : rnd(r * 8 + c, 21) > .72 ? 2 : 0); } return a; })();
  // 2 · combo numbers and the crown
  const F = { 5: ['11111', '1....', '1111.', '....1', '....1', '1...1', '.111.'], 1: ['.1.', '11.', '.1.', '.1.', '.1.', '.1.', '111'], 0: ['.111.', '1...1', '1...1', '1...1', '1...1', '1...1', '.111.'] };
  const num = s => { const r = F[s[0]].map((_, y) => [...s].map(d => F[d][y]).join('.')); return [...pix(r, .5), ...pix(r, -.5)]; };
  const NUM = [num('5'), num('10'), num('15')], NC = [PAL[4], PAL[6], PAL[0]];
  const PIC = {
    heart: [['.LR.LR.', 'LWRRRRD', 'LRRRRRD', '.RRRRD.', '..RRD..', '...D...'], { L: '#FF7194', R: '#F2406E', D: '#C9234F', W: '#FFC7D6' }],
    rocket: [['...L...', '..LRD..', '.WWWWS.', '.WWBWS.', '.WWWWS.', 'LWWWWSD', 'LR.Y.RD', '..OYQ..'], { L: '#E5485F', R: '#C41E3A', D: '#A30B2D', W: '#FCF6DC', S: '#DCCFAA', B: '#3B78E0', O: '#F07A2A', Q: '#D45A16', Y: '#E2B65A' }],
    crown: [['W....W....W', 'L...LYD...D', 'LY..LYD..YD', 'LYY.LYD.YYD', 'LYYYYYYYYYD', 'KKRKKBKKRKK'], { W: '#FCF6DC', L: '#F6D987', Y: '#E2B65A', D: '#B0802C', K: '#8F5E1C', R: '#C41E3A', B: '#3B78E0' }],
    gem: [['..LWLLC..', '.LLLCCCD.', 'LLCCCCCDD', '.LCCLDDD.', '..CCLDD..', '...CLD...', '....C....'], { L: '#4CD6F2', C: '#35B6E8', D: '#2A9FD0', W: '#FCF6DC' }],
    trophy: [['LLYYYYYDD', 'L.LWYYD.D', '.LLYYYDD.', '..LYYYD..', '....Y....', '....Y....', '...LYD...', '.PPPPPPQ.'], { L: '#F6D987', Y: '#E2B65A', D: '#B0802C', W: '#FCF6DC', P: '#9B5CF2', Q: '#7440C8' }],
  };
  for (const k in PIC) { const [r, c] = PIC[k], m = {}; for (const q in c) m[q] = lin(c[q]); PIC[k] = { cells: pix(r).reverse().sort((a, b) => a.y - b.y || a.x - b.x), m, w: r[0].length, h: r.length }; }
  const CROWN = PIC.crown.cells.map(c => ({ ...c, c: c.ch === 'R' ? PAL[0] : c.ch === 'B' ? PAL[5] : c.ch === 'W' ? WHITE : c.ch === 'K' ? GOLD[2] : c.ch === 'D' ? GOLD[1] : GOLD[0] }));
  // 5 · the plane, block by block, and its clouds
  const PLANE = (() => { const a = [], add = (x, y, z, c, s = 1) => a.push({ x, y, z, c, s }); const cream = WHITE, blue = PAL[5], red = PAL[0], sky = PAL[4];
    for (let x = -4; x <= 4; x++) for (const z of [-.5, .5]) { add(x, 0, z, x === 4 ? red : cream); if (x < 4 && x > -4) add(x, 1, z, x === 3 ? sky : x === 2 ? sky : cream); }
    for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) { add(1 - k * .55, 0, sd * (1.5 + k), k === 3 ? red : blue); add(-k * .55, 0, sd * (1.5 + k), k === 3 ? red : blue); }
    for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) add(-4 - k * .4, 1, sd * (.5 + k), blue); add(-4, 2, 0, red); add(-4.3, 3, 0, red); return a; })();
  const PUFF = [[0, 0, 0, 1.5], [1.3, -.1, .1, 1.2], [-1.3, -.15, 0, 1.15], [.5, .8, -.1, 1.1], [2.3, -.3, 0, .8], [-2.2, -.35, .1, .75], [-.6, .6, .2, .9]];
  // 6 · the star
  const STAR = (() => { const a = [], R0 = 7.2, r0 = 3.75, pts = [...Array(10)].map((_, i) => { const q = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r0 : R0; return [r * Math.cos(q), r * Math.sin(q)]; });
    const inside = (x, y) => { let c = false; for (let i = 0, j = 9; i < 10; j = i++) { const [a1, b1] = pts[i], [a2, b2] = pts[j]; if (b1 > y !== b2 > y && x < (a2 - a1) * (y - b1) / (b2 - b1) + a1) c = !c; } return c; };
    for (let y = 7; y >= -7; y--) for (let x = -7; x <= 7; x++) if (inside(x, y) || inside(x * .93, y * .93 - .1)) { const e = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([p, q]) => !inside(x + p, y + q)).length, d = Math.hypot(x, y * .95); a.push({ x, y, z: e ? 0 : clamp(1.5 - d * .3, .2, 1.4), c: x + -y * .6 > 2.4 ? GOLD[2] : x - y < -2.2 ? GOLD[0] : GOLD[1] }); }
    return a; })();

  let look = 0, picked = false, lookT = -9, lookAt = [0, 0]; const cell = A.map(() => ({ a: 0, b: 0 }));
  let pic = 'heart', picPicked = false, picN = 0, comboStep = 0;
  const groups = scenes.map(() => ({ x: 0, y: 0, z: 0, s: 1, q: [0, 0, 0, 1] }));
  function layGroups() {
    const swx = calm ? 0 : mx * .10, swy = calm ? 0 : -my * .07, b = calm ? 0 : Math.sin(t * .7), G = (k, w, h, dx, dy, rx, ry, rz = 0, dz = 0) => { const s = fit(k, w, h), g = groups[k]; g.s = s; g.x = rects[k].x + dx * s; g.y = rects[k].y + dy * s; g.z = dz; g.q = euler(rx + swy, ry + swx, rz); };
    const lt = clamp((us - 1) / .7), j = Math.max(0, 1 - (t - jolt) * 3), k = Math.sin((t - jolt) * 42) * j * j;
    G(0, 9.3, 14.6, 0, .75, tall ? -.12 : -.2, tall ? 0 : -.24, k * .02); groups[0].y += b * .08 + k * .1;
    G(1, 11.6, tall ? 11 : 10.6, 0, tall ? -.6 : -.3, lerp(-.72, -.55, lt), .0, lerp(.55, .22, lt));
    G(2, tall ? 12.5 : 15, tall ? 16.6 : 13.4, 0, tall ? .2 : -1.4, -.04, lerp(-.42, .34, clamp((us - 2) / .7)) + b * .03);
    G(3, tall ? 9.4 : 16, tall ? 13.2 : 9.4, 0, 0, tall ? -.62 : -.86, 0, tall ? 0 : 0);
    G(4, PIC[pic].w + (tall ? 2.6 : 4.4), 9.6, tall ? .7 : .9, 0, -.03, .3 + b * .05);
    G(5, 13.5, 10.5, 0, 0,   .46 + b * .05, -.62 + Math.sin(t * .5) * .06, .16 + Math.sin(t * .8) * .05); groups[5].y += b * .5;
    G(6, tall ? 15.6 : 18, 15.6, 0, .2, -.03, Math.sin(t * .5) * .22); groups[6].y += b * .2;
  }
  const FORM = [
    (i, o) => {                                               // 0 · the board you can play
      const g = groups[0];
      if (i < 64) { const c = i % 8, r = i >> 3, f = cellFx[i], v = game.cells[i]; put(g, o, c - 3.5, 3.5 - r, f ? .1 + f.g * .25 : 0, f || v >= 0 ? .94 : 0, PAL[f ? f.c : Math.max(v, 0)], 34); if (f) o.g = f.g; const h = hint && hint.has(i); if (h) o.g = Math.max(o.g, .32 + .12 * Math.sin(t * 9)); return; }
      if (i < 68) { const k = i - 64, e = iRect.h / 4, a = t - hop - k * .05, b = a > 0 && a < .6 ? Math.sin(a / .6 * Math.PI) * e * .9 : 0, f = clamp((t - 1.0 - (3 - k) * .09) / .5), d = calm ? 0 : (1 - f) * (1 - f) * 14; o.p[0] = iRect.x; o.p[1] = iRect.y + (1.5 - k) * e + b + d; o.p[2] = .2; o.q = euler(0, calm ? 0 : clamp(mx * .22, -.25, .25), 0); o.s = e * .97 * (us < .5 ? 1 : 0); o.c = GOLD[1]; o.l = -1; o.g = 0; o.w = 36; return; }
      if (i < 95) {
        const k = (i - 68) / 9 | 0, j = (i - 68) % 9, pc = game.tray[k]; const T1 = [(k - 1) * 3, -6.1];
        if (!pc || j >= pc.s.c.length) { put(g, o, T1[0], T1[1], 0, 0, PAL[0], 30); return; }
        const [cx, cy] = pc.s.c[j], X = cx - (pc.s.w - 1) / 2, Y = (pc.s.h - 1) / 2 - cy, on = drag && drag.k === k, z = on ? .98 : .54, br = on || calm ? 0 : Math.sin(t * 1.6 + k * 1.1) * .07, ap = clamp((t - (pc.born ??= t + k * .09)) / .32), e = on ? 1 : ap * (1 + .35 * Math.sin(ap * Math.PI));
        put(g, o, (on ? drag.x : T1[0]) + X * z, (on ? drag.y : T1[1]) + Y * z + br, on ? 1.7 : .1, .94 * z * e, PAL[pc.col], on ? 46 : 22); return;
      }
      drift(i, o, 0);
    },
    (i, o, lt) => {                                           // 1 · one piece, six lines
      const g = groups[1]; if (i >= 64 && !(i >= 68 && i < 77)) return drift(i, o, 1);
      let c, r, live, col; if (i < 64) { c = i % 8; r = i >> 3; live = six[i]; col = PAL[(c * 3 + r * 5 + (c >> 1)) % 7]; if (!live) return put(g, o, c - 3.5, 3.5 - r, 0, 0, col, 20); } else { const j = i - 68; c = 3 + j % 3; r = 2 + (j / 3 | 0); live = 3; col = PAL[5]; }
      let x = c - 3.5, y = 3.5 - r, z = 0, s = .94, gl = 0; const d = Math.max(Math.abs(c - 4), Math.abs(r - 3));
      if (live === 3) { const f = ss(.04, .34, lt); z = lerp(5.4, 0, f * f); }
      if (live !== 2) { gl = ss(.38 + d * .018, .46 + d * .018, lt); const e = clamp((lt - .56 - d * .022) / .4); if (e > 0) { const a = Math.atan2(y + .5, x - .5) + (rnd(i, 30) - .5), f = 1 - (1 - e) * (1 - e); x += Math.cos(a) * f * (2 + 3 * rnd(i, 31)); y += Math.sin(a) * f * (2 + 3 * rnd(i, 31)); z += f * (3 + 5 * rnd(i, 32)); s *= 1 - e * .45; gl *= Math.max(0, 1 - e * 4); } }
      put(g, o, x, y, z, s, col, 20); o.g = gl; if (live !== 2 && lt > .56) o.q = qm(g.q, euler(lt * 7 * A[i].r[0], lt * 7 * A[i].r[1], 0));
    },
    (i, o) => {                                               // 2 · the combo climbs
      const g = groups[2], n = NUM[comboStep], j = i < 64 ? i : i >= 110 ? i - 46 : -1;
      if (j >= 0 && j < n.length) { const c = n[j]; put(g, o, c.x, c.y - (comboStep > 1 ? 1.2 : 0), c.z, .95, NC[comboStep], 9 + rnd(i, 40) * 8); return; }
      if (i >= 64 && i < 64 + CROWN.length && comboStep > 1) { const c = CROWN[i - 64], k = .74, b = calm ? 0 : Math.sin(t * 2) * .16; put(g, o, c.x * k, 5.7 + c.y * k + b, .2, .95 * k, c.c, 7 + rnd(i, 41) * 6); return; }
      drift(i, o, 2);
    },
    (i, o) => {                                               // 3 · fifty looks
      const g = groups[3], cw = tall ? 9 : 15, rh = tall ? 14 : 10; if (i >= cw * rh) return drift(i, o, 3);
      const c = i % cw, r = i / cw | 0, x = c - (cw - 1) / 2, y = (rh - 1) / 2 - r, k = cell[i], d = Math.hypot(x - lookAt[0], y - lookAt[1]), a = clamp((t - lookT - d * .05) / .5);
      if (k.b !== look && a > 0) { k.a = k.b; k.b = look; } const e = k.t = a, sh = e < .5 ? k.a : k.b, turn = e < 1 && lookT > 0 ? (e < .5 ? e : e - 1) * Math.PI : 0;
      const w = calm ? 0 : Math.sin(x * .55 + t * 1.1) * .34 + Math.sin(y * .7 - t * .8 + x * .2) * .3; let bump = 0; if (!coarse && hit3) { const q = (x - hit3[0]) ** 2 + (y - hit3[1]) ** 2; bump = 1.3 * Math.exp(-q / 3.2); }
      const v = (c * 2 + r * 3 + ((c * r) % 3)) % 5; put(g, o, x, y, w + bump + Math.sin(e * Math.PI) * (lookT > 0 && e < 1 ? 1 : 0), .95, lin5[sh][v], 16); if (tiles && sh > 0) o.l = sh * 5 + v; if (turn) { o.q = qm(g.q, euler(turn, 0, 0)); o.spin = 1; }
    },
    (i, o) => {                                               // 4 · every win adds a block
      const g = groups[4], P = PIC[pic]; if (i >= P.cells.length) return drift(i, o, 4); const c = P.cells[i], on = i < picN;
      put(g, o, c.x, c.y, on ? .0 : -.32, on ? .96 : .8, on ? P.m[c.ch] : DARK, 9 + rnd(i, 44) * 7); if (i === picN - 1) o.p[2] += .5;
    },
    (i, o) => {                                               // 5 · it flies
      const g = groups[5]; if (i < PLANE.length) { const c = PLANE[i]; put(g, o, c.x, c.y, c.z, .97, c.c, 10 + rnd(i, 45) * 5); return; }
      const j = i - PLANE.length, k = j / 7 | 0, f = PUFF[j % 7]; if (k > 9) return drift(i, o, 5); const z = [-9, 3.5, -4, -15, 2.5, -7, -12, 4.5, -18, -5][k], m = 1 - z / D, sp = (W + 14) * m, sc = (.8 + rnd(k, 50) * .7) * (tall ? .72 : 1); let x = rnd(k, 51) * sp - t * (1.1 + m * .5) - us * 3; x = ((x % sp) + sp) % sp - sp / 2; const y = (((k * .37 + .12) % 1) - .5) * 19 * m;
      o.p = [x + f[0] * sc, y * (z > 0 ? 1.0 : .9) - (z > 0 ? 5 : 0) + f[1] * sc, z + f[2] * sc]; o.q = [0, 0, 0, 1]; o.s = f[3] * sc * clearOf(5, x, y * (z > 0 ? 1 : .9) - (z > 0 ? 5 : 0), z, 3.6 * sc) * ss(sp / 2, sp / 2 - 3, Math.abs(x)); o.c = WHITE; o.l = -1; o.g = 0; o.w = 14;
    },
    (i, o) => {                                               // 6 · the star
      const g = groups[6]; if (i < STAR.length) { const c = STAR[i]; put(g, o, c.x, c.y, c.z + (calm ? 0 : Math.sin(t * 1.4 - Math.hypot(c.x, c.y) * .6) * .16), .96, c.c, 8 + rnd(i, 46) * 7); return; } drift(i, o, 6);
    },
  ];
  const lin5 = LOOKS.map(l => l.c.map(lin)); let tiles = false, asked = false, hint = null, hit3 = null;
  const loadTiles = () => { if (asked) return; asked = true; const im = new Image(); im.onload = () => { R.setTiles(im); tiles = true; }; im.src = 'assets/tiles.webp'; };

  /* ── page colours for each part ── */
  const SKY = [['#35509A', '#18224F', '#5A84F2'], ['#3E3F9E', '#191B4E', '#7F7BFF'], ['#5B3A9C', '#20174F', '#FF8FC8'], null, ['#7A3E9E', '#25184F', '#F2708F'], ['#3F78E4', '#2549AE', '#9CC4FF'], ['#2C4388', '#121A42', '#FFC93C']].map(s => s && s.map(hex));
  const GLOWA = [.34, .4, .34, .16, .32, .3, .42], ks = LOOKS.map(l => {
    const a = hex(l.a), b = hex(l.b), lum = c => { const [r, g, k] = c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * k; }, day = [.299, .587, .114].reduce((s, w, i) => s + w * (a[i] + b[i]) / 2, 0) > .62;
    if (!day) while (1.05 / (lum(a) + .05) < 4.6) a.forEach((v, i) => { a[i] = v * .98; });   // white words stay readable on the brightest looks
    return [a, b, hex(l.g)]; });
  const cur = { a: SKY[0][0].slice(), b: SKY[0][1].slice(), g: SKY[0][2].slice(), at: [0, 0, 8, .3] }; let ink = null;
  function colours(k, p, dt) {
    const S = q => SKY[q] || ks[look], a = S(k), b = S(Math.min(k + 1, 6)), e = 1 - Math.exp(-dt * 7);
    ['a', 'b', 'g'].forEach((n, i) => { for (let j = 0; j < 3; j++) cur[n][j] += (lerp(a[i][j], b[i][j], p) - cur[n][j]) * e; });
    const r = rects[k], q = rects[Math.min(k + 1, 6)]; cur.at[0] = lerp(r.x, q.x, p) / 10; cur.at[1] = lerp(r.y, q.y, p) / 10; cur.at[2] = .95; cur.at[3] = lerp(GLOWA[k], GLOWA[Math.min(k + 1, 6)], p);
    const m = cur.a.map((v, i) => (v + cur.b[i]) / 2), l = m[0] * .299 + m[1] * .587 + m[2] * .114, d = l > .62; if (d !== ink) { ink = d; root.classList.toggle('day', d); }
  }

  /* ── Tee and Dot ── */
  const fc = document.createElement('canvas'); fc.width = 512; fc.height = 256; const fx = fc.getContext('2d'); let faceKey = '';
  function faces(gx, gy, mood, blink) {
    const key = [gx.toFixed(1), gy.toFixed(1), mood, blink].join(); if (key === faceKey) return; faceKey = key; fx.clearRect(0, 0, 512, 256);
    for (let k = 0; k < 2; k++) {
      fx.save(); fx.translate(k * 256 + 128, 128); const happy = mood === 'joy' || blink; fx.lineCap = 'round';
      fx.fillStyle = 'rgba(255,96,110,.55)'; for (const s of [-1, 1]) { fx.beginPath(); fx.ellipse(s * 84, 26, 19, 13, 0, 0, 7); fx.fill(); }
      for (const s of [-1, 1]) { const x = s * 46, y = -18; if (happy) { fx.strokeStyle = '#33202E'; fx.lineWidth = 12; fx.beginPath(); if (blink && mood !== 'joy') { fx.moveTo(x - 16, y + 6); fx.lineTo(x + 16, y + 6); } else fx.arc(x, y + 14, 20, Math.PI * 1.12, Math.PI * 1.88); fx.stroke(); }
        else { fx.fillStyle = '#33202E'; fx.beginPath(); fx.ellipse(x + gx * 7, y - gy * 6, 19, 28, 0, 0, 7); fx.fill(); fx.fillStyle = '#fff'; fx.beginPath(); fx.arc(x + gx * 12 - 5, y - gy * 10 - 10, 8.5, 0, 7); fx.fill(); fx.beginPath(); fx.arc(x + gx * 12 + 6, y - gy * 10 + 9, 4, 0, 7); fx.fill(); } }
      fx.fillStyle = '#7A2036'; fx.beginPath(); const mw = mood === 'joy' ? 27 : 19; fx.moveTo(-mw, 26); fx.quadraticCurveTo(0, 32, mw, 26); fx.quadraticCurveTo(mw * .9, mood === 'joy' ? 72 : 54, 0, mood === 'joy' ? 72 : 54); fx.quadraticCurveTo(-mw * .9, mood === 'joy' ? 72 : 54, -mw, 26); fx.fill();
      fx.fillStyle = '#FF7A8C'; fx.beginPath(); fx.ellipse(0, mood === 'joy' ? 62 : 48, mw * .55, 8, 0, 0, 7); fx.fill(); fx.restore();
    }
    R.setFace(fc);
  }
  const tee = { p: [0, 14, 0], v: [0, 0, 0], q: [0, 0, 0, 1], s: 1, arm: 0, set: false }, dot = { p: [0, -14, 0], v: [0, 0, 0], q: [0, 0, 0, 1], s: 0, arm: 0, set: false };
  const on = (g, x, y, z, s, q = null) => { const v = qr(g.q, [x * g.s, y * g.s, z * g.s]); return { p: [g.x + v[0], g.y + v[1], g.z + v[2]], s: s * g.s, q: q || g.q }; };
  function pals(k) {
    const g = groups, b = calm ? 0 : Math.abs(Math.sin(t * 3)) * .12;
    const face = (gg, r = .55) => { const q = gg.q; const o = [q[0] * r, q[1] * r, q[2] * r, q[3]], l = Math.hypot(...o); return o.map(v => v / l); };
    switch (k) {
      case 0: return [on(g[0], 2.35, 4.45 + 1.5, -.75, .88), null];
      case 1: return [on(g[1], tall ? 2.6 : 3.2, tall ? 6 : 5.9, .6, .95, face(g[1], .12)), null];
      case 2: return [on(g[2], tall ? 2.6 : 8.1, (tall ? -6.5 : -3.1) + b, 1.2, tall ? .85 : 1, face(g[2])), on(g[2], tall ? -3.2 : -6.2, (tall ? -7.3 : -4.95) + b, 1.2, tall ? .8 : 1, face(g[2]))];
      case 3: return [on(g[3], tall ? 2.6 : 5.6, tall ? 4.6 : 2.2, 2.6 + (calm ? 0 : Math.sin(t * 1.1 + 3) * .3), tall ? .8 : 1.0, [0, 0, 0, 1]), null];
      case 4: { const P = PIC[pic]; return [on(g[4], -P.w / 2 - (tall ? 1.4 : 1.1), -P.h / 2 + 1.1 + b, 1.5, tall ? .72 : .95, face(g[4], .3)), null]; }
      case 5: return [on(g[5], .2, 1.55 + 1.45, 0, .85, qm(g[5].q, euler(0, .55, 0))), null];
      default: return [on(g[6], tall ? -5.6 : -7.6, -7.2 + 1.75 + b * 1.5, 2.6, tall ? 1.05 : 1.25, euler(0, .22, 0)), on(g[6], tall ? 5.8 : 7.6, -7.2 + .55 + b * 2, 2.6, tall ? 1.05 : 1.25, euler(0, -.25, 0))];
    }
  }

  /* ── bits that break off, and sparkles ── */
  const bits = [], sparks = [];
  const burst = (p, c, n, s, v = 7) => { for (let i = 0; i < n && bits.length < BITS; i++) bits.push({ p: p.map(q => q + (Math.random() - .5) * s), v: [(Math.random() - .5) * v, Math.random() * v * .9, (Math.random() - .2) * v], q: euler(Math.random() * 6, Math.random() * 6, 0), w: euler((Math.random() - .5) * .3, (Math.random() - .5) * .3, 0), s: s * (.14 + Math.random() * .22), c, a: 0, l: .7 + Math.random() * .5 }); };
  const spark = (p, s, c = [1, .86, .5], l = .7) => { if (sparks.length < GLOWS - 40) sparks.push({ p, s, c, a: 0, l, r: Math.random() * 1.5 }); };

  /* ── sound: made here, off until asked for ── */
  let ac = null, sound = false; const beep = (f, d = .12, type = 'sine', v = .16, at = 0, to = 0) => { if (!sound || !ac) return; const s = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v, s + .006); g.gain.exponentialRampToValueAtTime(.0008, s + d); o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d + .02); };
  const NOTE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98];
  const sfx = { pick: () => beep(420, .07, 'triangle', .1, 0, 620), drop: () => { beep(190, .11, 'sine', .3, 0, 90); beep(900, .03, 'triangle', .06); }, back: () => beep(300, .12, 'triangle', .08, 0, 200), clear: (n, c) => { for (let i = 0; i < 4 + n; i++) beep(NOTE[Math.min(8, i + Math.min(c, 4))], .32, 'triangle', .11, i * .055); beep(110, .3, 'sine', .28, 0, 55); } };
  $('#sound').addEventListener('click', e => { sound = !sound; ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const b = e.currentTarget; b.setAttribute('aria-pressed', sound); $('.lbl', b).textContent = sound ? 'Sound on' : 'Sound off'; sfx.clear(1, 0); });

  const buzz = v => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(v); };

  /* ── playing ── */
  const pad = $('#pad'), scoreEl = $('#score'), comboEl = $('#combo'), say = $('#say'), pops = $('#pops'); let shown = 0, tipOff = false;
  const local = (cx, cy, z) => {                              // the point under a finger, on the board's plane at height z
    const g = groups[0], ey = [mx * .9, -my * .6], w = [wx(cx), wy(cy), 0], inv = [-g.q[0], -g.q[1], -g.q[2], g.q[3]], a = qr(inv, [ey[0] - g.x, ey[1] - g.y, D - g.z]), b = qr(inv, [w[0] - g.x, w[1] - g.y, -g.z]), k = (z * g.s - a[2]) / (b[2] - a[2]); return [(a[0] + (b[0] - a[0]) * k) / g.s, (a[1] + (b[1] - a[1]) * k) / g.s];
  };
  const screenOf = (x, y, z = 0) => { const g = groups[0], v = qr(g.q, [x * g.s, y * g.s, z * g.s]), P = [g.x + v[0], g.y + v[1], g.z + v[2]], m = D / (D - P[2]); return [P[0] * m * H / 20 + vw / 2, H / 2 - P[1] * m * H / 20]; };
  const target = d => { const s = game.tray[d.k].s, x = Math.round(d.x - (s.w - 1) / 2 + 3.5), y = Math.round(3.5 - d.y - (s.h - 1) / 2); let best = null, bd = 1.3; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (game.fits(s, x + i, y + j)) { const q = Math.hypot(x + i - 3.5 + (s.w - 1) / 2 - d.x, 3.5 - y - j - (s.h - 1) / 2 - d.y); if (q < bd) { bd = q; best = [x + i, y + j]; } } return best; };
  const trayAt = (x, y) => { let b = -1, d = 1.9; for (let k = 0; k < 3; k++) if (game.tray[k]) { const q = Math.max(Math.abs(x - (k - 1) * 3) * 1.15, Math.abs(y + 6.1) * .95); if (q < d) { d = q; b = k; } } return b; };
  const setGhost = () => { ghost = null; hint = null; if (!drag) return; const at = drag.at = target(drag); if (!at) return; const s = game.tray[drag.k].s; ghost = { cells: new Set(s.c.map(([i, j]) => (at[1] + j) * 8 + at[0] + i)), c: PAL[game.tray[drag.k].col] }; const l = game.wouldClear(s, ...at); if (l.n) { hint = new Set(); for (let i = 0; i < 8; i++) { l.r.forEach(r => hint.add(r * 8 + i)); l.c.forEach(c => hint.add(i * 8 + c)); } } };
  let ghost = null, lift = 0;
  pad.addEventListener('pointerdown', e => { if (us > .4 || drag) return; const [x, y] = local(e.clientX, e.clientY, .1), k = trayAt(x, y); if (k < 0) return; e.preventDefault(); pad.setPointerCapture(e.pointerId); lift = e.pointerType === 'mouse' ? 0 : 2.6; drag = { k, id: e.pointerId, x, y: y + lift }; root.classList.add('held'); sfx.pick(); buzz(6); if (!tipOff) { tipOff = true; $('#tip').classList.add('gone'); } setGhost(); });
  pad.addEventListener('pointermove', e => { if (drag && !drag.key && e.pointerId === drag.id) { const [x, y] = local(e.clientX, e.clientY, 1.7); drag.x = clamp(x, -6, 6); drag.y = clamp(y + lift, -8, 6); setGhost(); } else if (!coarse) { const [x, y] = local(e.clientX, e.clientY, .1); pad.style.cursor = trayAt(x, y) >= 0 ? 'grab' : ''; } });
  const release = ok => { if (!drag) return; const d = drag; drag = null; hint = ghost = null; root.classList.remove('held'); if (ok && d.at) drop(d.k, ...d.at); else sfx.back(); };
  pad.addEventListener('pointerup', () => release(true)); pad.addEventListener('pointercancel', () => release(false)); pad.addEventListener('lostpointercapture', () => drag && !drag.key && release(false));
  const pop = (txt, cls, x, y, z = 1) => { const e = document.createElement('b'); e.className = 'pop ' + cls; e.textContent = txt; const [a, b] = screenOf(x, y, z), r = pins[0].getBoundingClientRect(); e.style.left = clamp(a, 90, vw - 90) + 'px'; e.style.top = b - Math.max(0, r.top) * 0 + 'px'; pops.append(e); setTimeout(() => e.remove(), 1500); };
  const comboWord = n => n > 1 ? 'Combo ' + n : 'Combo';
  function drop(k, x, y) {
    const pc = game.tray[k], from = pc.s.c.map((_, j) => A[68 + k * 9 + j]), res = game.place(k, x, y);
    pc.s.c.forEach(([i, j], n) => { const a = A[(y + j) * 8 + x + i], f = from[n]; a.p = f.p.slice(); a.v = [0, 0, 0]; a.q = f.q.slice(); a.s = f.s; a.c = pc.col >= 0 ? PAL[pc.col].slice() : a.c; f.s = 0; });
    sfx.drop(); buzz(res.l.n ? [10, 30, 22] : 10); const mid = [x + (pc.s.w - 1) / 2 - 3.5, 3.5 - y - (pc.s.h - 1) / 2];
    if (res.l.n) {
      const T1 = t + .12; res.cleared.forEach(([i, c]) => { const d = Math.abs(i % 8 - 3.5 - mid[0]) + Math.abs(3.5 - (i >> 3) - mid[1]); cellFx[i] = { c, on: T1 + d * .03, at: T1 + .14 + d * .045, g: 0 }; });
      joy = hop = t + .15; jolt = t + .2; sfx.clear(res.l.n, res.combo); if (res.combo) pop(comboWord(res.combo), 'co', mid[0], clamp(mid[1] + 1.6, -2.5, 3.2)); pop('+' + res.points, 'pt', mid[0], clamp(mid[1], -3.2, 2.2));
      if (res.full) pop('Board clear!', 'co', 0, 0); say.textContent = `${res.l.n} ${res.l.n > 1 ? 'lines' : 'line'} cleared, plus ${res.points}.${res.combo ? ' Combo ' + res.combo + '.' : ''} Score ${game.score}.`;
    } else say.textContent = `Placed. Score ${game.score}.`;
    if (game.chain && game.combo) comboEl.textContent = comboWord(game.combo); comboEl.classList.toggle('on', !!(game.chain && game.combo));
    if (game.stuck) setTimeout(() => { if (!game.stuck) return; pop('No space left!', 'co', 0, .5); say.textContent = 'No space left. A fresh board is ready.'; setTimeout(() => { game.cells.forEach((c, i) => { if (c >= 0) cellFx[i] = { c, on: t + (i >> 3) * .05, at: t + .12 + (i >> 3) * .06, g: 0 }; }); game.fresh(); game.score = 0; comboEl.classList.remove('on'); $('#hero-cta').classList.add('nudge'); setTimeout(() => $('#hero-cta').classList.remove('nudge'), 1600); }, 1100); }, 700);
  }
  // the board from the keyboard: 1 2 3 pick a piece, arrows move it, Enter drops it, Escape puts it back
  const board = $('#board'); board.addEventListener('keydown', e => {
    if ('123'.includes(e.key)) { const k = +e.key - 1; if (!game.tray[k]) return; const s = game.tray[k].s; drag = { k, key: true, cx: (8 - s.w) >> 1, cy: (8 - s.h) >> 1 }; }
    else if (!drag?.key) return; else if (e.key === 'Escape') { release(false); return; } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const s = game.tray[drag.k].s; if (game.fits(s, drag.cx, drag.cy)) { drag.at = [drag.cx, drag.cy]; release(true); } else say.textContent = 'It does not fit here.'; return; }
    else { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!m) return; const s = game.tray[drag.k].s; drag.cx = clamp(drag.cx + m[0], 0, 8 - s.w); drag.cy = clamp(drag.cy + m[1], 0, 8 - s.h); }
    e.preventDefault(); const s = game.tray[drag.k].s; drag.x = drag.cx - 3.5 + (s.w - 1) / 2; drag.y = 3.5 - drag.cy - (s.h - 1) / 2; setGhost(); say.textContent = `Piece ${drag.k + 1}, ${s.c.length} blocks, column ${drag.cx + 1}, row ${drag.cy + 1}. ${game.fits(s, drag.cx, drag.cy) ? 'It fits.' : 'It does not fit here.'}`;
  });
  board.addEventListener('blur', () => drag?.key && release(false));

  /* ── the looks and the pictures you can touch ── */
  const strip = $('#looks'), name = $('#look-name'), ORDER = [1, 11, 5, 15, 24, 7];
  LOOKS.forEach((l, i) => { const b = document.createElement('button'); b.type = 'button'; b.title = l.n; b.setAttribute('aria-label', l.n); b.setAttribute('aria-pressed', 'false'); const k = i * 5; b.style.setProperty('--c', l.b); b.style.setProperty('--x', (k % 16) / 15 * 100 + '%'); b.style.setProperty('--y', (k / 16 | 0) / 15 * 100 + '%'); b.addEventListener('click', () => { picked = true; setLook(i); }); strip.append(b); });
  const chips = [...strip.children]; let inStrip = false;
  function setLook(i) { if (i === look) return; look = i; lookT = t; const cw = tall ? 9 : 15; lookAt = [(Math.random() - .5) * cw * .8, -3]; name.textContent = LOOKS[i].n; chips.forEach((c, j) => c.setAttribute('aria-pressed', j === i)); const c = chips[i]; strip.scrollTo({ left: c.offsetLeft - strip.clientWidth / 2 + c.offsetWidth / 2, behavior: calm ? 'auto' : 'smooth' }); if (inStrip) sfx.clear(1, i % 5); }
  $$('#pics button').forEach(b => b.addEventListener('click', () => { picPicked = true; setPic(b.dataset.p); picT = t; }));
  let picT = -9; function setPic(p) { if (p === pic) return; pic = p; picN = 0; $$('#pics button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === p)); }

  $$('#nav a').forEach((a, i) => a.addEventListener('click', e => { e.preventDefault(); scrollTo({ top: tops[i] + runs[i] * (i && i < 6 ? .62 : 0), behavior: calm ? 'auto' : 'smooth' }); }));   // to the heart of a part, not its first line

  /* ── every frame ── */
  const o1 = O(), o2 = O(), nav = $$('#nav a'), won = $('#won'), six300 = $('#six'), comboN = $('#combo-n'); let last = 0, slow = 0, seen = -1, sixDone = false, prevStep = 0, blinkAt = 2;
  addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; if (e.pointerType === 'mouse') { tmx = px / vw * 2 - 1; tmy = py / vh * 2 - 1; } }, { passive: true });
  function step(dt) {
    t = now() - T0; u = where(scrollY); us += (u - us) * (calm ? 1 : 1 - Math.exp(-dt * 9)); mx += (tmx - mx) * Math.min(1, dt * 4); my += (tmy - my) * Math.min(1, dt * 4);
    const k = Math.min(6, Math.floor(us)), fr = us - k, p = k > 5 ? 0 : clamp((fr - .7) / .3), near = Math.round(Math.min(6, us + .12)); layGroups(); colours(k, ss(0, 1, p), dt);
    if (us > .5) loadTiles();
    // what each part is showing now
    const L2 = clamp((us - 2) / .7), L3 = clamp((us - 3) / .7), L4 = clamp((us - 4) / .7), cs = L2 < .3 ? 0 : L2 < .6 ? 1 : 2;
    if (cs !== comboStep) { if (cs > comboStep && k === 2) { joy = t; for (let i = 0; i < 26; i++) burst([groups[2].x + (Math.random() - .5) * 9 * groups[2].s, groups[2].y + (Math.random() - .6) * 6 * groups[2].s, 1.5], NC[cs], 1, groups[2].s, 8); if (cs === 2) for (let i = 0; i < 14; i++) spark([groups[2].x + (Math.random() - .5) * 10 * groups[2].s, groups[2].y + (3 + Math.random() * 5) * groups[2].s, 2], .5 + Math.random() * .8); } comboStep = cs; comboN.textContent = [5, 10, 15][cs]; $('#master').classList.toggle('on', cs === 2); }
    if (k === 3 || (k === 2 && fr > .75)) { if (!picked) setLook(ORDER[Math.min(5, L3 * 6 | 0)]); } else if (k < 2 || k > 4) picked = false;
    if (!picPicked) setPic(L4 < .52 ? 'heart' : 'rocket'); if (k < 3 || k > 5) picPicked = false; const Pn = PIC[pic].cells.length, want = picPicked ? Math.floor(clamp((t - picT) / 1.6) * Pn) : Math.round(Pn * ss(pic === 'heart' ? .02 : .54, pic === 'heart' ? .44 : .94, L4)); if (want !== picN) { if (want > picN && k === 4 && want === Pn) { joy = t; for (let i = 0; i < 12; i++) spark([groups[4].x + (Math.random() - .5) * 9 * groups[4].s, groups[4].y + (Math.random() - .5) * 9 * groups[4].s, 2], .5 + Math.random() * .7); } picN = want; won.textContent = `${picN} of ${Pn} levels won`; }
    const L1 = clamp((us - 1) / .7), sd = L1 > .56 && us < 2.2; if (sd !== sixDone) { sixDone = sd; six300.classList.toggle('on', sd); if (sd && u >= us - .02) { joy = t; const g = groups[1]; for (let i = 0; i < 64; i++) if (six[i] === 1) { const v = qr(g.q, [(i % 8 - 3.5) * g.s, (3.5 - (i >> 3)) * g.s, .5]); burst([g.x + v[0], g.y + v[1], g.z + v[2]], PAL[i % 7], 3, g.s * .8, 10); } } }
    if (us > 5.95 && seen < 9) { seen = 9; joy = t; for (let i = 0; i < 60; i++) burst([(Math.random() - .5) * W, 9 + Math.random() * 3, Math.random() * 3], PAL[i % 7], 1, 1.1, 5); }
    nav.forEach((a, i) => { const f = us >= i - .15; if (a.on !== f) { a.on = f; a.classList.toggle('on', f); } if ((i === near) !== !!a.cur) { a.cur = i === near; a.cur ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); } });
    scenes.forEach((s, i) => { const f = us > i - .16 && us < i + .8; if (s.on !== f) { s.on = f; s.classList.toggle('on', f); } });
    if (shown !== game.score) { shown += Math.max(1, Math.ceil((game.score - shown) * .16)); if (shown > game.score) shown = game.score; scoreEl.textContent = shown; scoreEl.classList.toggle('on', shown > 0); }
    // light reaching the cleared cells, then each one breaks
    for (let i = 0; i < 64; i++) { const f = cellFx[i]; if (!f) continue; f.g = clamp((t - f.on) / .12); if (t > f.at) { const a = A[i]; burst(a.p.slice(), PAL[f.c], small ? 3 : 5, groups[0].s, 8); if (i % 3 === 0) spark(a.p.slice(), groups[0].s * (.8 + Math.random() * .7)); a.s = 0; cellFx[i] = null; } }
    hit3 = null; if (k >= 2 && k < 4 && !coarse) { const g = groups[3], inv = [-g.q[0], -g.q[1], -g.q[2], g.q[3]], a = qr(inv, [mx * .9 - g.x, -my * .6 - g.y, D - g.z]), b = qr(inv, [wx(px) - g.x, wy(py) - g.y, -g.z]), q = -a[2] / (b[2] - a[2]); hit3 = [(a[0] + (b[0] - a[0]) * q) / g.s, (a[1] + (b[1] - a[1]) * q) / g.s]; }

    let n = 0; const B = R.B, box = (P, q, hx, hy, hz, r, c, l = -1, gl = 0) => { const j = n++ * 16; B[j] = P[0]; B[j + 1] = P[1]; B[j + 2] = P[2]; B[j + 3] = r; B[j + 4] = q[0]; B[j + 5] = q[1]; B[j + 6] = q[2]; B[j + 7] = q[3]; B[j + 8] = hx; B[j + 9] = hy; B[j + 10] = hz; B[j + 11] = l; B[j + 12] = c[0]; B[j + 13] = c[1]; B[j + 14] = c[2]; B[j + 15] = gl; };
    // the board itself: at the top it can be played, then it turns for the six lines and leaves
    const bw = us < 1.7 ? 1 : 1 - ss(1.7, 1.9, us); if (bw > .01) { const m = ss(.7, 1, us), a = groups[0], b = groups[1], q = a.q.map((v, i) => lerp(v, b.q[i], m)), l = Math.hypot(...q), g = { x: lerp(a.x, b.x, m), y: lerp(a.y, b.y, m) - (1 - bw) * 6, z: lerp(a.z, b.z, m) - (1 - bw) * 8, s: lerp(a.s, b.s, m) * bw, q: q.map(v => v / l) }; const at = (x, y, z) => { const v = qr(g.q, [x * g.s, y * g.s, z * g.s]); return [g.x + v[0], g.y + v[1], g.z + v[2]]; };
      box(at(0, 0, -1.02), g.q, 4.42 * g.s, 4.42 * g.s, .5 * g.s, .3 * g.s, NAVY, -4); for (let i = 0; i < 64; i++) { const G = ghost && ghost.cells.has(i); box(at(i % 8 - 3.5, 3.5 - (i >> 3), G ? -.42 : -.5), g.q, .475 * g.s, .475 * g.s, .07 * g.s, .05 * g.s, G ? ghost.c.map(v => v * .62 + .02) : CELL, -4, hint && hint.has(i) && !G ? .12 : 0); } }
    const h = Math.min(dt, .033) / 2;
    for (let i = 0; i < N; i++) {
      const a = A[i], T2 = o1; T2.spin = 0; FORM[k](i, T2, clamp(fr / .7)); let pi = 0;
      if (p > 0) { const d = rnd(i, 60) * .45; pi = ss(d, d + .55, p); if (pi > 0) { o2.spin = 0; FORM[k + 1](i, o2, 0); const e = Math.sin(pi * Math.PI) * (calm ? 0 : 1); for (let j = 0; j < 3; j++) T2.p[j] = lerp(T2.p[j], o2.p[j], pi) + a.r[j] * e * (j === 2 ? 9 : 7); T2.s = lerp(T2.s, o2.s, pi); T2.w = lerp(T2.w, o2.w, pi); if (pi > .5) { T2.q = o2.q; T2.c = o2.c; T2.l = o2.l; T2.spin = o2.spin; } T2.g = lerp(T2.g, o2.g, pi); if (e > .02) T2.q = qm(T2.q, euler(a.r[0] * 9 * e, a.r[1] * 9 * e, 0)); } }
      if (!a.set) { a.set = true; a.p = T2.p.slice(); a.q = T2.q; a.s = 0; }
      const w = calm ? 60 : T2.w; for (let r = 0; r < 2; r++) for (let j = 0; j < 3; j++) { a.v[j] += (w * w * (T2.p[j] - a.p[j]) - 1.75 * w * a.v[j]) * h; a.p[j] += a.v[j] * h; }
      if (calm) { a.p = T2.p.slice(); }
      const e = 1 - Math.exp(-dt * w * .9), sg = a.q[0] * T2.q[0] + a.q[1] * T2.q[1] + a.q[2] * T2.q[2] + a.q[3] * T2.q[3] < 0 ? -1 : 1, qe = T2.spin ? 1 : e, q = a.q.map((v, j) => v + (T2.q[j] * sg - v) * qe), l = Math.hypot(...q); a.q = q.map(v => v / l);
      a.s += (T2.s - a.s) * Math.min(1, e * 1.1); for (let j = 0; j < 3; j++) a.c[j] += (T2.c[j] - a.c[j]) * (T2.l >= 0 ? 1 : e); a.l = T2.l; a.g += (T2.g - a.g) * Math.min(1, dt * 24);
      if (a.s > .015) box(a.p, a.q, a.s / 2, a.s / 2, a.s / 2, a.s * (a.l >= 0 ? .1 : .125), a.c, a.l, a.g);
    }
    // Tee and Dot: they hop from one part to the next and look at what you do
    const now1 = pals(k), nx = p > .35 && k < 6 ? pals(k + 1) : now1, J = t - joy, glad = J > 0 && J < 1.3, moves = [tee, dot];
    moves.forEach((m, i) => { const c = nx[i], w = calm ? 60 : 8.5, T2 = c ? c.p : [m.p[0], -15, m.p[2]], ts = c ? c.s : 0; if (!m.set) { m.set = true; m.p = c ? [c.p[0], c.p[1] + (calm ? 0 : 9), c.p[2]] : [0, -15, 0]; } const jump = glad && !calm ? Math.abs(Math.sin(J * 7)) * .7 * (1.3 - J) * m.s : 0; for (let r = 0; r < 2; r++) for (let j = 0; j < 3; j++) { m.v[j] += (w * w * (T2[j] - m.p[j]) - 1.5 * w * m.v[j]) * h; m.p[j] += m.v[j] * h; } { const e = Math.max(0, W / 2 - 2.3 * m.s); if (c && us > .3) m.p[0] = clamp(m.p[0], -e, e); } m.s += (ts - m.s) * Math.min(1, dt * 7); if (c) { const q = m.q.map((v, j) => v + (c.q[j] - v) * Math.min(1, dt * 7)), l = Math.hypot(...q); m.q = q.map(v => v / l); } m.up = jump; });
    let gx = clamp(tmx * 1.4 - (tee.p[0] / W) * 2, -1, 1), gy = clamp(-tmy * 1.4 - tee.p[1] / 10, -1, 1); if (coarse && !drag) { gx = Math.sin(t * .6) * .6; gy = us < .5 ? -.6 : 0; } if (drag) { const [sx, sy] = screenOf(drag.x, drag.y, 1); gx = clamp((wx(sx) - tee.p[0]) / 6, -1, 1); gy = clamp((wy(sy) - tee.p[1]) / 6, -1, 1); }
    if (t > blinkAt + .13) blinkAt = t + 2 + Math.random() * 3; faces(Math.round(gx * 5) / 5, Math.round(gy * 5) / 5, glad ? 'joy' : 'ok', t > blinkAt);
    const YEL = lin('#FFC630'), ORA = lin('#E08A12'), RED = lin('#F2605C'), RD = lin('#C93A3C');
    const limb = (m, a, b, r, c) => { const d = b.map((v, j) => v - a[j]), l = Math.hypot(...d) || 1, z = Math.atan2(d[1], d[0]), v = qr(m.q, a.map((q, j) => (q + b[j]) / 2 * m.s)); box([m.p[0] + v[0], m.p[1] + v[1] + m.up, m.p[2] + v[2]], qm(m.q, euler(0, 0, z)), (l / 2 + r) * m.s, r * m.s, r * m.s, r * m.s, c); };
    const part = (m, x, y, z, hx, hy, hz, r, c, l = -1) => { const v = qr(m.q, [x * m.s, y * m.s, z * m.s]); box([m.p[0] + v[0], m.p[1] + v[1] + m.up, m.p[2] + v[2]], m.q, hx * m.s, hy * m.s, hz * m.s, r * m.s, c, l); };
    if (tee.s > .03) { const wave = k === 0 || k === 6 || k === 3, wv = Math.sin(t * 7) * .28; for (const [x, y, l] of [[-1, 0, -1], [0, 0, -2], [1, 0, -1], [0, -1, -1]]) part(tee, x, y, 0, .5, .5, .5, .2, YEL, l);
      part(tee, -.24, -1.58, .08, .17, .1, .24, .1, ORA); part(tee, .24, -1.58, .08, .17, .1, .24, .1, ORA); const up = glad ? 1 : 0, rh = glad ? [2.0, 1.15 + wv * .5, .1] : wave ? [2.05 + wv * .5, .95, .1] : [2.0, -.55, .15], lh = glad ? [-2.0, 1.15 - wv * .5, .1] : [-1.95, -.62, .2];
      limb(tee, [1.45, -.1, 0], [1.85, up || wave ? .25 : -.2, .05], .085, ORA); limb(tee, [1.85, up || wave ? .25 : -.2, .05], rh, .085, ORA); part(tee, ...rh, .17, .17, .17, .17, YEL); limb(tee, [-1.45, -.1, 0], [-1.85, up ? .25 : -.2, .05], .085, ORA); limb(tee, [-1.85, up ? .25 : -.2, .05], lh, .085, ORA); part(tee, ...lh, .17, .17, .17, .17, YEL); }
    if (dot.s > .03) { const wv = Math.sin(t * 6 + 1) * .2; part(dot, 0, 0, 0, .52, .52, .5, .22, RED, -3); part(dot, -.22, -.58, .08, .14, .09, .2, .09, RD); part(dot, .22, -.58, .08, .14, .09, .2, .09, RD); limb(dot, [.48, .05, 0], [.82, .5 + wv, .05], .07, RD); part(dot, .82, .55 + wv, .05, .13, .13, .13, .13, RED); limb(dot, [-.48, .05, 0], [-.82, .5 - wv, .05], .07, RD); part(dot, -.82, .55 - wv, .05, .13, .13, .13, .13, RED); }
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.a += dt; if (b.a > b.l * 1.5) { bits.splice(i, 1); continue; } b.v[1] -= 17 * dt; for (let j = 0; j < 3; j++) b.p[j] += b.v[j] * dt; b.q = qm(b.w, b.q); const l = Math.hypot(...b.q); b.q = b.q.map(v => v / l); const s = b.s * (1 - ss(.6, 1.5, b.a / b.l)) * clearOf(near, b.p[0], b.p[1], b.p[2], .3); if (n < N + 105 + BITS) box(b.p, b.q, s, s, s, s * .3, b.c); }
    let g = 0; const G = R.G, lit = (P, s, c, a, kd, r = 0) => { if (g >= GLOWS) return; const j = g++ * 10; G[j] = P[0]; G[j + 1] = P[1]; G[j + 2] = P[2]; G[j + 3] = s; G[j + 4] = c[0]; G[j + 5] = c[1]; G[j + 6] = c[2]; G[j + 7] = a; G[j + 8] = kd; G[j + 9] = r; };
    if (!calm) for (let i = 0; i < 26; i++) { const z = -12, m = 1.3, tw = Math.max(0, Math.sin(t * (.5 + rnd(i, 70)) + i * 4)) ** 3; let y = rnd(i, 71) * 26 + us * 2.5; y = y % 26 - 13; const X = (rnd(i, 72) - .5) * W * m; lit([X, y, z], .3 + rnd(i, 73) * .45, [1, .93, .75], tw * .75 * clearOf(near, X, y, z, .2), 1); }
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.a += dt; if (s.a > s.l) { sparks.splice(i, 1); continue; } const e = Math.sin(s.a / s.l * Math.PI); lit([s.p[0], s.p[1] + s.a, s.p[2] + 1], s.s * (.6 + e), s.c, e, 1, s.r); lit([s.p[0], s.p[1] + s.a, s.p[2] + .9], s.s * 1.4, s.c, e * .3, 0); }
    if (us > 5.8) for (let i = 0; i < 9; i++) { const c = STAR[(i * 17 + (t * .7 + i * .37 | 0) * 5) % STAR.length], f = (t * .7 + i * .37) % 1, q = on(groups[6], c.x - .2, c.y + .2, c.z + 1, 1); lit(q.p, (.5 + rnd(i, 74)) * groups[6].s, [1, .95, .7], Math.sin(f * Math.PI) * ss(5.8, 6, us), 1); }
    R.draw(n, g, W, D, calm ? 0 : mx * .9, calm ? 0 : -my * .6, cur, t);
  }
  function frame(ms) {
    requestAnimationFrame(frame); const dt = Math.min(.05, (ms - last) / 1000 || .016); last = ms; if (document.hidden) return;
    step(dt); if (dt > .024) slow++; else slow = Math.max(0, slow - .5); if (slow > 45 && dpr > 1) { slow = 0; dpr = Math.max(1, dpr - .5); measure(); }   // a slow phone gets fewer pixels, not fewer frames
  }
  let rw = 0; addEventListener('resize', () => { if (coarse && innerWidth === rw) return; rw = innerWidth; measure(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.remove('live'); root.classList.add('flat'); }, { once: true });
  new IntersectionObserver(e => { inStrip = e[0].isIntersecting; }).observe(strip);
  measure(); us = u = where(scrollY); rw = innerWidth; (document.fonts?.ready || Promise.resolve()).then(() => { measure(); T0 = now(); requestAnimationFrame(m => { last = m; frame(m); }); }); addEventListener('load', measure);
}
