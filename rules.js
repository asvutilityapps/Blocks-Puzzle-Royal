// The game's own rules, on the page's board: 8 x 8, rows and columns clear together, pieces never turn, and the
// score and combo follow Classic (docs/CLASSIC_SCORING.md).
const T = 'X|XX|X/X|XXX|X/X/X|XXXX|X/X/X/X|XXXXX|X/X/X/X/X|XX/XX|XXX/XXX/XXX|XXX/XXX|XX/XX/XX|X./X./XX|.X/.X/XX|XX/X./X.|XX/.X/.X|XXX/X..|XXX/..X|X../XXX|..X/XXX|XX/X.|XX/.X|X./XX|.X/XX|XXX/X../X..|XXX/..X/..X|X../X../XXX|..X/..X/XXX|XXX/.X.|.X./XXX|X./XX/X.|.X/XX/.X|.XX/XX.|XX./.XX|X./XX/.X|.X/XX/X.'.split('|');
export const SHAPES = T.map(s => { const r = s.split('/'), c = []; r.forEach((l, y) => [...l].forEach((ch, x) => ch === 'X' && c.push([x, y]))); return { c, w: Math.max(...r.map(l => l.length)), h: r.length }; });
const START = ['.......2', '66....22', '666.4442', '111..533', '1111.533', '........', '3.....44', '33...644'];
export class Board {
  constructor() { this.score = 0; this.fresh(); }
  fresh() { this.cells = START.join('').split('').map(c => c === '.' ? -1 : +c); this.chain = false; this.combo = 0; this.dry = 0; this.deal(['XX/.X', 'XXXX', 'X/X/X'].map(s => T.indexOf(s))); }
  fits(s, x, y, b = this.cells) { return x >= 0 && y >= 0 && x + s.w <= 8 && y + s.h <= 8 && s.c.every(([i, j]) => b[(y + j) * 8 + x + i] < 0); }
  lines(b) { const r = [], c = []; for (let i = 0; i < 8; i++) { let a = 1, d = 1; for (let j = 0; j < 8; j++) { if (b[i * 8 + j] < 0) a = 0; if (b[j * 8 + i] < 0) d = 0; } if (a) r.push(i); if (d) c.push(i); } return { r, c, n: r.length + c.length }; }
  wouldClear(s, x, y) { const b = this.cells.slice(); s.c.forEach(([i, j]) => b[(y + j) * 8 + x + i] = 0); return this.lines(b); }
  can(s, b = this.cells) { for (let y = 0; y <= 8 - s.h; y++) for (let x = 0; x <= 8 - s.w; x++) if (this.fits(s, x, y, b)) return true; return false; }
  get stuck() { return this.tray.every(p => !p || !this.can(p.s)); }
  deal(ids) {
    if (!ids) {                                            // a friendly deal: of 60 draws, the one that plays best
      let best = -1; const pick = () => Math.random() * SHAPES.length | 0;
      for (let k = 0; k < 60; k++) {
        const t = [pick(), pick(), pick()]; let b = this.cells.slice(), v = Math.random() * 2;
        for (const id of t) {
          const s = SHAPES[id]; let top = null, tv = -1;
          for (let y = 0; y <= 8 - s.h; y++) for (let x = 0; x <= 8 - s.w; x++) if (this.fits(s, x, y, b)) { const n = b.slice(); s.c.forEach(([i, j]) => n[(y + j) * 8 + x + i] = 0); const l = this.lines(n); const q = l.n * 10 + s.c.length * .1 + (y === 0 || y + s.h === 8 ? .3 : 0) + (x === 0 || x + s.w === 8 ? .3 : 0); if (q > tv) { tv = q; l.r.forEach(r => { for (let i = 0; i < 8; i++) n[r * 8 + i] = -1; }); l.c.forEach(c => { for (let i = 0; i < 8; i++) n[i * 8 + c] = -1; }); top = n; } }
          if (top) { b = top; v += tv; } else v -= 25;
        }
        if (t[0] === t[1] && t[1] === t[2]) v -= 20;
        if (v > best || !ids) { best = v; ids = t; }
      }
    }
    const c = [0, 1, 2, 3, 4, 5, 6].sort(() => Math.random() - .5); this.tray = ids.map((id, i) => ({ s: SHAPES[id], col: c[i] }));
  }
  place(k, x, y) {
    const { s, col } = this.tray[k]; s.c.forEach(([i, j]) => this.cells[(y + j) * 8 + x + i] = col); this.tray[k] = null; this.score += s.c.length;
    const l = this.lines(this.cells), out = { l, points: 0, combo: 0, cleared: [], full: false };
    if (l.n) {
      this.combo = this.chain ? this.combo + Math.max(1, l.n - Math.max(0, this.dry - 2)) : 0; this.chain = true; this.dry = 0;
      const f = l.n < 3 ? l.n : l.n * (l.n - 1), tier = this.combo >= 10 ? 2 : this.combo >= 5 ? 1.5 : 1;
      out.points = Math.floor(tier * 10 * (this.combo + 1) * f); out.combo = this.combo;
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (l.r.includes(r) || l.c.includes(c)) { out.cleared.push([r * 8 + c, this.cells[r * 8 + c]]); this.cells[r * 8 + c] = -1; }
      if (this.cells.every(v => v < 0)) { out.full = true; out.points += 300; }
      this.score += out.points;
    } else if (this.chain && ++this.dry > 4) { this.chain = false; this.combo = 0; }
    if (this.tray.every(p => !p)) this.deal();
    return out;
  }
}
