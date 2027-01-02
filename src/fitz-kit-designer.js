/*
 * Fitz Kit Designer
 * A 3D team-uniform customiser for Shopify product pages.
 * Customers pick a silhouette, colours and pattern, upload a team logo,
 * sponsors and other graphics, add names and numbers, build a team roster
 * and add the whole kit to the cart with a design proof attached.
 *
 * Three.js is loaded from the URL in data-three-url (a theme asset).
 */

let THREE = null;

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (t) => t * t * (3 - 2 * t);
const uid = () => Math.random().toString(36).slice(2, 9);

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

const PALETTE = [
  ['Black', '#111214'], ['White', '#FFFFFF'], ['Fitz yellow', '#FFD100'], ['Gold', '#C9A227'],
  ['Orange', '#F26B1D'], ['Red', '#D7192D'], ['Maroon', '#6E1423'], ['Pink', '#E8559A'],
  ['Purple', '#5B2C8F'], ['Navy', '#0E1B4D'], ['Royal', '#1D4ED8'], ['Sky', '#5AB4E5'],
  ['Teal', '#0F8B8D'], ['Green', '#1E7B34'], ['Lime', '#9BD13B'], ['Silver', '#C8CCD2'],
  ['Grey', '#8C939D'], ['Charcoal', '#33373D'],
];

// Lettering fonts, all from Google Fonts. g is the family spec for the css2 API.
const FONTS = [
  { id: 'oswald', label: 'Oswald', g: 'Oswald:wght@700', family: '"Oswald", Impact, sans-serif', weight: 700 },
  { id: 'bebas', label: 'Bebas Neue', g: 'Bebas+Neue', family: '"Bebas Neue", Impact, sans-serif', weight: 400 },
  { id: 'anton', label: 'Anton', g: 'Anton', family: '"Anton", Impact, sans-serif', weight: 400 },
  { id: 'teko', label: 'Teko', g: 'Teko:wght@600', family: '"Teko", Impact, sans-serif', weight: 600 },
  { id: 'barlow', label: 'Barlow Condensed', g: 'Barlow+Condensed:wght@700', family: '"Barlow Condensed", Impact, sans-serif', weight: 700 },
  { id: 'saira', label: 'Saira Condensed', g: 'Saira+Extra+Condensed:wght@800', family: '"Saira Extra Condensed", Impact, sans-serif', weight: 800 },
  { id: 'bigshoulders', label: 'Big Shoulders', g: 'Big+Shoulders+Display:wght@900', family: '"Big Shoulders Display", Impact, sans-serif', weight: 900 },
  { id: 'staatliches', label: 'Staatliches', g: 'Staatliches', family: '"Staatliches", Impact, sans-serif', weight: 400 },
  { id: 'jersey', label: 'Jersey 10', g: 'Jersey+10', family: '"Jersey 10", Impact, sans-serif', weight: 400 },
  { id: 'graduate', label: 'Graduate', g: 'Graduate', family: '"Graduate", Georgia, serif', weight: 400 },
  { id: 'alfa', label: 'Alfa Slab', g: 'Alfa+Slab+One', family: '"Alfa Slab One", Georgia, serif', weight: 400 },
  { id: 'bowlby', label: 'Bowlby One', g: 'Bowlby+One+SC', family: '"Bowlby One SC", Arial Black, sans-serif', weight: 400 },
  { id: 'archivo', label: 'Archivo Black', g: 'Archivo+Black', family: '"Archivo Black", Arial Black, sans-serif', weight: 400 },
  { id: 'kanit', label: 'Kanit', g: 'Kanit:wght@800', family: '"Kanit", Arial Black, sans-serif', weight: 800 },
  { id: 'russo', label: 'Russo One', g: 'Russo+One', family: '"Russo One", Arial Black, sans-serif', weight: 400 },
  { id: 'changa', label: 'Changa One', g: 'Changa+One', family: '"Changa One", Arial Black, sans-serif', weight: 400 },
  { id: 'squada', label: 'Squada One', g: 'Squada+One', family: '"Squada One", Impact, sans-serif', weight: 400 },
  { id: 'chakra', label: 'Chakra Petch', g: 'Chakra+Petch:wght@700', family: '"Chakra Petch", Arial Black, sans-serif', weight: 700 },
  { id: 'orbitron', label: 'Orbitron', g: 'Orbitron:wght@800', family: '"Orbitron", Arial Black, sans-serif', weight: 800 },
  { id: 'audiowide', label: 'Audiowide', g: 'Audiowide', family: '"Audiowide", Arial Black, sans-serif', weight: 400 },
  { id: 'racing', label: 'Racing Sans', g: 'Racing+Sans+One', family: '"Racing Sans One", Arial Black, sans-serif', weight: 400 },
  { id: 'bungee', label: 'Bungee', g: 'Bungee', family: '"Bungee", Arial Black, sans-serif', weight: 400 },
  { id: 'blackops', label: 'Black Ops', g: 'Black+Ops+One', family: '"Black Ops One", Arial Black, sans-serif', weight: 400 },
  { id: 'stencil', label: 'Saira Stencil', g: 'Saira+Stencil+One', family: '"Saira Stencil One", Arial Black, sans-serif', weight: 400 },
];
const FONTS_CSS = 'https://fonts.googleapis.com/css2?' + FONTS.map((f) => 'family=' + f.g).join('&') + '&display=swap';

const COLLARS = [
  { id: 'round', label: 'Round neck', icon: 'crew' },
  { id: 'v', label: 'V-neck', icon: 'vneck' },
  { id: 'polo', label: 'Polo collar', icon: 'polo' },
];

/*
 * All-over textures, drawn in the pattern (or trim) colour over a box in
 * world centimetres: box = { x0, x1, y0, y1 } with y0 the bottom. Shared by
 * jersey, shorts and socks so each texture is written once.
 */
function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
const TEXTURES = {
  zigzag(g, b) {
    const c = g.ctx;
    c.lineWidth = 1.1;
    c.lineJoin = 'miter';
    for (let y = (b.lo ?? b.y0) + 2; y < b.y1 + 4; y += 8) {
      c.beginPath();
      for (let x = b.x0 - 4, i = 0; x < b.x1 + 4; x += 3, i++) c.lineTo(x, y + (i % 2 ? 2.2 : -2.2));
      c.stroke();
    }
  },
  particles(g, b) {
    const r = rng(7);
    const c = g.ctx;
    const h = b.y1 - b.y0;
    for (let i = 0; i < (b.x1 - b.x0) * h * 0.22; i++) {
      const x = b.x0 + r() * (b.x1 - b.x0);
      const y = b.y0 + Math.pow(r(), 1.8) * h; // denser at the bottom
      const rad = (0.25 + r() * 0.75) * (1 - (y - b.y0) / h * 0.6);
      c.beginPath();
      c.arc(x, y, rad, 0, TAU);
      c.fill();
    }
  },
  flakes(g, b) {
    const r = rng(11);
    const h = b.y1 - b.y0;
    for (let i = 0; i < (b.x1 - b.x0) * h * 0.05; i++) {
      const x = b.x0 + r() * (b.x1 - b.x0);
      const y = b.y0 + Math.pow(r(), 1.4) * h;
      const sz = (0.8 + r() * 2.2) * (1 - (y - b.y0) / h * 0.5);
      const a = r() * TAU;
      const pts = [0, 2.1, 4.2].map((o) => [x + Math.cos(a + o + r() * 0.6) * sz, y + Math.sin(a + o + r() * 0.6) * sz]);
      g.poly(pts);
    }
  },
  grid(g, b) {
    for (let x = Math.floor(b.x0 / 5) * 5; x < b.x1; x += 5) g.R(x - 0.13, (b.lo ?? b.y0), x + 0.13, b.y1);
    for (let y = Math.floor((b.lo ?? b.y0) / 5) * 5; y < b.y1; y += 5) g.R(b.x0, y - 0.13, b.x1, y + 0.13);
  },
  squares(g, b) {
    const s = 2.4;
    const h = b.y1 - b.y0;
    for (let y = b.y0; y < b.y1; y += s) {
      const k = 0.92 * (1 - (y - b.y0) / h);
      if (k < 0.08) continue;
      const q = s * k;
      for (let x = Math.floor(b.x0 / s) * s; x < b.x1; x += s) g.R(x + (s - q) / 2, y + (s - q) / 2, x + (s + q) / 2, y + (s + q) / 2);
    }
  },
  honeycomb(g, b) {
    const c = g.ctx;
    const r = 2.4;
    const hh = Math.sqrt(3) * r;
    c.lineWidth = 0.4;
    for (let y = (b.lo ?? b.y0) - hh, row = 0; y < b.y1 + hh; y += hh / 2, row++)
      for (let x = b.x0 - 3 * r + (row % 2 ? 1.5 * r : 0); x < b.x1 + 3 * r; x += 3 * r) {
        c.beginPath();
        for (let q = 0; q < 6; q++) c.lineTo(x + r * Math.cos((q / 6) * TAU), y + r * Math.sin((q / 6) * TAU));
        c.closePath();
        c.stroke();
      }
  },
  speed(g, b) {
    const r = rng(5);
    for (let y = (b.lo ?? b.y0); y < b.y1; y += 1.3) {
      let x = b.x0 - r() * 10;
      while (x < b.x1) {
        const len = 2 + r() * 12;
        if (r() < 0.55) g.R(x, y, x + len, y + 0.35);
        x += len + 1 + r() * 6;
      }
    }
  },
  triangles(g, b) {
    const r = rng(3);
    const s = 4;
    const hh = s * 0.866;
    const h = b.y1 - b.y0;
    for (let y = b.y0, row = 0; y < b.y1; y += hh, row++)
      for (let x = b.x0 - s + (row % 2) * (s / 2); x < b.x1 + s; x += s / 2) {
        const up = Math.round((x - b.x0) / (s / 2) + row) % 2 === 0;
        if (r() > 0.85 - ((y - b.y0) / h) * 0.75) continue;
        g.poly(up ? [[x, y], [x + s / 2, y + hh], [x - s / 2, y + hh]] : [[x - s / 2, y], [x + s / 2, y], [x, y + hh]]);
      }
  },
  shatter(g, b) {
    const r = rng(19);
    const c = g.ctx;
    for (let i = 0; i < (b.x1 - b.x0) * (b.y1 - (b.lo ?? b.y0)) * 0.035; i++) {
      let x = b.x0 + r() * (b.x1 - b.x0);
      let y = (b.lo ?? b.y0) + r() * (b.y1 - (b.lo ?? b.y0));
      let a = r() * TAU;
      c.lineWidth = 0.12 + r() * 0.2;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        a += (r() - 0.5) * 1.2;
        const l = 1.5 + r() * 4;
        x += Math.cos(a) * l;
        y += Math.sin(a) * l;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  },
  halftone(g, b) {
    const s = 1.7;
    const h = b.y1 - b.y0;
    const c = g.ctx;
    for (let y = b.y0, row = 0; y < b.y1; y += s, row++) {
      const rad = s * 0.5 * (1 - (y - b.y0) / (h * 0.75));
      if (rad < 0.06) continue;
      for (let x = Math.floor(b.x0 / s) * s + (row % 2) * (s / 2); x < b.x1; x += s) {
        c.beginPath();
        c.arc(x, y, rad, 0, TAU);
        c.fill();
      }
    }
  },
};
const TEXTURE_LABELS = {
  zigzag: 'Zig zag', particles: 'Particles', flakes: 'Flakes', grid: 'Grid', squares: 'Pixel fade',
  honeycomb: 'Honeycomb', speed: 'Dashes', triangles: 'Triangles', shatter: 'Shatter', halftone: 'Halftone',
};

// Picker tile drawn with the same code as the garment.
const swatchCache = new Map();
function textureSwatch(id, a, b) {
  const key = id + a + b;
  if (swatchCache.has(key)) return swatchCache.get(key);
  const W = 120, H = 104, sc = W / 30;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, W, H);
  ctx.setTransform(sc, 0, 0, -sc, W / 2, H);
  ctx.fillStyle = ctx.strokeStyle = b;
  const g = {
    ctx,
    R: (x0, y0, x1, y1) => ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)),
    poly: (pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
    },
  };
  TEXTURES[id](g, { x0: -15, x1: 15, y0: 0, y1: H / sc });
  const url = `url(${c.toDataURL()}) center / cover`;
  swatchCache.set(key, url);
  return url;
}
const textureEntry = (id, box, sleeveBox) => ({
  id: 'tx-' + id,
  label: TEXTURE_LABELS[id],
  preview: (a, b) => textureSwatch(id, a, b),
  draw: (g) => TEXTURES[id](g, box(g)),
  sleeves: sleeveBox ? (g) => TEXTURES[id](g, sleeveBox(g)) : undefined,
});
const TEXTURE_IDS = Object.keys(TEXTURE_LABELS);

/*
 * Pattern registries. To add a pattern, add one entry:
 *   id, label, preview(a, b, c) -> CSS background for the picker tile,
 *   draw(g) -> paints the pattern in world centimetres (X across the body,
 *   + towards the wearer's left; Y up from the ground). g.R(x0, y0, x1, y1)
 *   fills a rectangle, g.poly(points) fills a polygon, both in the current
 *   fill colour (the pattern colour unless the entry changes it).
 * Jersey: g = { ctx, R, poly, col, front, top (neckline y), hem (hem y), mid }
 */
const PATTERNS = [
  { id: 'solid', label: 'Solid', preview: (a) => a, draw: () => {} },
  {
    id: 'stripes', label: 'Stripes',
    preview: (a, b) => `repeating-linear-gradient(90deg, ${a} 0 8px, ${b} 8px 16px)`,
    draw: (g) => { for (let x = -3.5 - 14 * Math.ceil(g.xw / 14); x < g.xw; x += 14) g.R(x, g.lo, x + 7, g.hi); },
  },
  {
    id: 'pinstripe', label: 'Pinstripe',
    preview: (a, b) => `repeating-linear-gradient(90deg, ${a} 0 6px, ${b} 6px 7px)`,
    draw: (g) => { for (let x = -g.xw; x <= g.xw; x += 3.2) g.R(x - 0.2, g.lo, x + 0.2, g.hi); },
  },
  {
    id: 'twin', label: 'Twin stripes',
    preview: (a, b) => `linear-gradient(90deg, ${a} 0 34%, ${b} 34% 43%, ${a} 43% 57%, ${b} 57% 66%, ${a} 66%)`,
    draw: (g) => { g.R(-7.5, g.lo, -3.5, g.hi); g.R(3.5, g.lo, 7.5, g.hi); },
  },
  {
    id: 'hoops', label: 'Hoops',
    preview: (a, b) => `repeating-linear-gradient(0deg, ${a} 0 8px, ${b} 8px 16px)`,
    draw: (g) => { for (let y = g.hem + 3 - 15 * 6; y < g.hi; y += 15) g.R(-g.xw, y, g.xw, y + 7.5); },
    sleeves: (g) => { for (let y = g.hem + 31; y < g.hi; y += 15) g.R(-80, y, 80, y + 7.5); },
  },
  {
    id: 'pinhoops', label: 'Thin hoops',
    preview: (a, b) => `repeating-linear-gradient(0deg, ${a} 0 6px, ${b} 6px 8px)`,
    draw: (g) => { for (let y = g.hem + 2 - 4 * 20; y < g.hi; y += 4) g.R(-g.xw, y, g.xw, y + 0.9); },
    sleeves: (g) => { for (let y = g.hem + 2 - 4 * 20; y < g.hi; y += 4) g.R(-80, y, 80, y + 0.9); },
  },
  {
    id: 'band', label: 'Chest band',
    preview: (a, b) => `linear-gradient(180deg, ${a} 0 28%, ${b} 28% 46%, ${a} 46%)`,
    draw: (g) => g.R(-g.xw, g.top - 24, g.xw, g.top - 13),
    sleeves: (g) => g.R(-80, g.top - 24, 80, g.top - 13),
  },
  {
    id: 'halves', label: 'Halves',
    preview: (a, b) => `linear-gradient(90deg, ${b} 50%, ${a} 50%)`,
    draw: (g) => g.R(-g.xw, g.lo, 0, g.hi),
  },
  {
    id: 'quarters', label: 'Quarters',
    preview: (a, b) => `conic-gradient(${a} 0 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0)`,
    draw: (g) => { g.R(-g.xw, g.mid, 0, g.hi); g.R(0, g.lo, g.xw, g.mid); },
  },
  {
    id: 'checks', label: 'Checks',
    preview: (a, b) => `repeating-conic-gradient(${a} 0 25%, ${b} 0 50%) 0 0 / 18px 18px`,
    draw: (g) => {
      const c = 9;
      for (let y = g.lo, r = 0; y < g.hi; y += c, r++)
        for (let x = -Math.ceil(g.xw / 18) * 18 + (r % 2) * c; x < g.xw; x += 2 * c) g.R(x, y, x + c, y + c);
    },
  },
  {
    id: 'sash', label: 'Sash',
    preview: (a, b) => `linear-gradient(55deg, ${a} 38%, ${b} 38% 62%, ${a} 62%)`,
    draw: (g) => g.front
      ? g.poly([[-26, 162], [-12, 162], [30, g.hem - 6], [16, g.hem - 6]])
      : g.poly([[26, 162], [12, 162], [-30, g.hem - 6], [-16, g.hem - 6]]),
  },
  {
    id: 'diagonal', label: 'Diagonal',
    preview: (a, b) => `repeating-linear-gradient(45deg, ${a} 0 7px, ${b} 7px 10px)`,
    draw: (g) => {
      for (let x = -g.xw - 100; x < g.xw; x += 6) g.poly([[x, g.lo], [x + 2, g.lo], [x + 2 + 100, g.hem + 95], [x + 100, g.hem + 95]]);
    },
  },
  {
    id: 'chevron', label: 'Chevron',
    preview: (a, b) => `linear-gradient(to top right, transparent 42%, ${b} 42% 58%, transparent 58%) 0 0 / 50% 70% no-repeat, linear-gradient(to top left, transparent 42%, ${b} 42% 58%, transparent 58%) 100% 0 / 50% 70% no-repeat, ${a}`,
    draw: (g) => { if (g.front) g.poly([[-40, g.top - 1], [0, g.top - 17], [40, g.top - 1], [40, g.top - 8], [0, g.top - 24], [-40, g.top - 8]]); },
  },
  {
    id: 'sides', label: 'Side panels',
    preview: (a, b, c) => `linear-gradient(90deg, ${b} 0 18%, ${c} 18% 21%, ${a} 21% 79%, ${c} 79% 82%, ${b} 82%)`,
    draw: (g) => {
      g.R(-g.xw, g.lo, -13, g.hi);
      g.R(13, g.lo, g.xw, g.hi);
      g.ctx.fillStyle = g.col.accent;
      g.R(-13.6, g.lo, -13, g.hi);
      g.R(13, g.lo, 13.6, g.hi);
    },
  },
  {
    id: 'shoulders', label: 'Shoulders',
    preview: (a, b, c) => `linear-gradient(180deg, ${b} 0 30%, ${c} 30% 34%, ${a} 34%)`,
    draw: (g) => {
      g.R(-g.xw, g.top - 12, g.xw, g.hi);
      g.ctx.fillStyle = g.col.accent;
      g.R(-g.xw, g.top - 12.7, g.xw, g.top - 12);
    },
    sleeves: (g) => g.R(-80, 120, 80, g.hi),
  },
  {
    id: 'fade', label: 'Fade',
    preview: (a, b) => `linear-gradient(0deg, ${b}, ${a} 80%)`,
    draw: (g) => {
      const gr = g.ctx.createLinearGradient(0, g.hem, 0, g.hem + 45);
      gr.addColorStop(0, g.col.secondary);
      gr.addColorStop(1, g.col.secondary + '00');
      g.ctx.fillStyle = gr;
      g.R(-g.xw, g.lo, g.xw, g.hi);
    },
  },
  ...TEXTURE_IDS.map((id) =>
    textureEntry(id, (g) => ({ x0: -g.xw, x1: g.xw, y0: g.hem - 5, y1: g.hi, lo: g.lo }), (g) => ({ x0: -80, x1: 80, y0: g.hem - 5, y1: g.hi, lo: g.lo }))
  ),
];

// Shorts: g = { ctx, R, col } with col.shortsTrim as the fill. Legs span y 62-106, outer seams near |x| 16.
const SHORTS_PATTERNS = [
  { id: 'solid', label: 'Plain', preview: (a) => a, draw: () => {} },
  {
    id: 'panel', label: 'Side panel',
    preview: (a, b) => `linear-gradient(90deg, ${b} 0 16%, ${a} 16% 84%, ${b} 84%)`,
    draw: (g) => { g.R(16.2, 40, 30, 110); g.R(-30, 40, -16.2, 110); },
  },
  {
    id: 'stripe', label: 'Side stripe',
    preview: (a, b) => `linear-gradient(90deg, ${a} 0 8%, ${b} 8% 14%, ${a} 14% 86%, ${b} 86% 92%, ${a} 92%)`,
    draw: (g) => { g.R(14.6, 40, 16.6, 110); g.R(-16.6, 40, -14.6, 110); },
  },
  {
    id: 'twin', label: 'Twin stripes',
    preview: (a, b) => `linear-gradient(90deg, ${a} 0 5%, ${b} 5% 9%, ${a} 9% 12%, ${b} 12% 16%, ${a} 16% 84%, ${b} 84% 88%, ${a} 88% 91%, ${b} 91% 95%, ${a} 95%)`,
    draw: (g) => { for (const s of [1, -1]) { g.R(s * 13.4, 40, s * 14.6, 110); g.R(s * 15.6, 40, s * 16.8, 110); } },
  },
  {
    id: 'hem', label: 'Leg band',
    preview: (a, b) => `linear-gradient(0deg, ${a} 0 12%, ${b} 12% 30%, ${a} 30%)`,
    draw: (g) => g.R(-60, 69, 60, 74),
  },
  {
    id: 'halves', label: 'Halves',
    preview: (a, b) => `linear-gradient(90deg, ${a} 50%, ${b} 50%)`,
    draw: (g) => g.R(0, 40, 60, 110),
  },
  ...TEXTURE_IDS.map((id) => textureEntry(id, () => ({ x0: -40, x1: 40, y0: 58, y1: 110 }))),
];

// Socks: g = { ctx, R, col, top (top of the sock below the cuff) } with col.socksTrim as the fill.
const SOCK_PATTERNS = [
  { id: 'solid', label: 'Plain', preview: (a) => a, draw: () => {} },
  {
    id: 'bands', label: 'Two bands',
    preview: (a, b) => `linear-gradient(180deg, ${a} 0 12%, ${b} 12% 20%, ${a} 20% 26%, ${b} 26% 34%, ${a} 34%)`,
    draw: (g) => { g.R(-40, g.top - 6, 40, g.top - 4.2); g.R(-40, g.top - 9.2, 40, g.top - 7.4); },
  },
  {
    id: 'wide', label: 'Wide band',
    preview: (a, b) => `linear-gradient(180deg, ${a} 0 10%, ${b} 10% 34%, ${a} 34%)`,
    draw: (g) => g.R(-40, g.top - 14, 40, g.top - 5),
  },
  {
    id: 'hoops', label: 'Hoops',
    preview: (a, b) => `repeating-linear-gradient(180deg, ${a} 0 7px, ${b} 7px 14px)`,
    draw: (g) => { for (let y = 15; y < g.top - 2; y += 7) g.R(-40, y, 40, y + 3.5); },
  },
  {
    id: 'foot', label: 'Contrast foot',
    preview: (a, b) => `linear-gradient(180deg, ${a} 0 70%, ${b} 70%)`,
    draw: (g) => g.R(-40, -5, 40, 13),
  },
  ...TEXTURE_IDS.map((id) => textureEntry(id, (g) => ({ x0: -40, x1: 40, y0: -5, y1: g.top - 2 }))),
];

// Sports. A sport becomes selectable once its 3D model URL is set in the theme section.
const SPORTS = [
  { id: 'soccer', label: 'Soccer' },
  { id: 'afl', label: 'AFL' },
  { id: 'rugby-league', label: 'Rugby league' },
  { id: 'rugby-union', label: 'Rugby union' },
  { id: 'netball', label: 'Netball' },
  { id: 'basketball', label: 'Basketball' },
  { id: 'cricket', label: 'Cricket' },
  { id: 'volleyball', label: 'Volleyball' },
  { id: 'touch', label: 'Touch football' },
];

const TONALS = [
  { id: 'none', label: 'None' },
  { id: 'hex', label: 'Hex' },
  { id: 'speed', label: 'Speed lines' },
  { id: 'dots', label: 'Halftone' },
];

// Graphic placement zones, in centimetres on the adult kit model.
// across: + is towards the wearer's left. down: distance below the neckline.
const ZONES = {
  'chest-left': { label: 'Left chest', piece: 'front', across: 9.5, down: 15, size: 8.5, max: 11 },
  'chest-right': { label: 'Right chest', piece: 'front', across: -9.5, down: 15, size: 8.5, max: 11 },
  'chest-centre': { label: 'Centre chest', piece: 'front', across: 0, down: 13, size: 8.5, max: 11 },
  'front-main': { label: 'Front sponsor', piece: 'front', across: 0, down: 26, size: 24, max: 30 },
  'front-lower': { label: 'Lower front', piece: 'front', across: 0, down: 40, size: 16, max: 26 },
  'back-neck': { label: 'Back of neck', piece: 'back', across: 0, down: 4.5, size: 9, max: 14 },
  'back-lower': { label: 'Lower back', piece: 'back', across: 0, down: 47, size: 20, max: 28 },
  'sleeve-left': { label: 'Left sleeve', piece: 'sleeve', side: 1, size: 7, max: 10 },
  'sleeve-right': { label: 'Right sleeve', piece: 'sleeve', side: -1, size: 7, max: 10 },
  'shorts-left': { label: 'Shorts, left leg', piece: 'shorts', side: 1, size: 7, max: 10 },
  'shorts-right': { label: 'Shorts, right leg', piece: 'shorts', side: -1, size: 7, max: 10 },
  'socks': { label: 'Socks (both)', piece: 'socks', size: 5, max: 8 },
};

const SIZES = {
  men: ['S', 'M', 'L', 'XL', '2XL', '3XL'],
  women: ['8', '10', '12', '14', '16', '18'],
  kids: ['6', '8', '10', '12', '14'],
};
const FIT_LABEL = { men: 'Men', women: 'Women', kids: 'Kids' };

const KIT_LABEL = { jersey: 'Jersey only', shorts: 'Jersey + shorts', full: 'Full kit with socks' };
const KIT_VARIANT = { jersey: 'Jersey', shorts: 'Jersey + Shorts', full: 'Full kit' };

const STORAGE_KEY = 'fitz-kit-designer:v3';

/* ------------------------------------------------------------------ */
/* Texture painting                                                    */
/* ------------------------------------------------------------------ */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (x) => clamp(Math.round(amt < 0 ? x * (1 + amt) : x + (255 - x) * amt), 0, 255);
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function fontById(id) {
  return FONTS.find((f) => f.id === id) || FONTS[0];
}

function textCanvas(str, fontId, fill, outline, px = 220) {
  const f = fontById(fontId);
  const c = makeCanvas(8, 8);
  let ctx = c.getContext('2d');
  const font = `${f.weight} ${px}px ${f.family}`;
  ctx.font = font;
  const m = ctx.measureText(str);
  const stroke = outline ? Math.round(px * 0.07) : 0;
  const ascent = m.actualBoundingBoxAscent || px * 0.75;
  const descent = m.actualBoundingBoxDescent || 0;
  c.width = Math.ceil(m.width + stroke * 2 + 8);
  c.height = Math.ceil(ascent + descent + stroke * 2 + 8);
  ctx = c.getContext('2d');
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  const x = stroke + 4;
  const y = stroke + 4 + ascent;
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = stroke * 2;
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
  return c;
}


/* ------------------------------------------------------------------ */
/* Kit model: loads the garment mesh (jersey, shorts, socks)           */
/* ------------------------------------------------------------------ */

// Model units are centimetres, Y up, the front of the kit faces +Z.
// Every triangle belongs to a UV island (a garment pattern piece) whose
// part name says what it is: front, back, sleeveL, sleeveR, collar, cuff,
// hem, shortsFL/FR/BL/BR, waistband, shortsHem, sockL, sockR, sockCuff.
// "L" means the wearer's left, which is +X.

const ATLAS = 2048;
const SHORTS_PARTS = new Set(['shortsFL', 'shortsFR', 'shortsBL', 'shortsBR', 'waistband', 'shortsHem']);
const SOCK_PARTS = new Set(['sockL', 'sockR', 'sockCuff']);

async function loadKitData(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not load the 3D model (' + res.status + ')');
  const buf = await res.arrayBuffer();
  const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4));
  if (magic !== 'FKD1') throw new Error('Unknown 3D model format');
  const n = new DataView(buf).getUint32(4, true);
  const hdr = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const base = 8 + n;
  const meshes = hdr.meshes.map((m) => {
    const vc = m.vertexCount;
    const q = new Uint16Array(buf, base + m.pos, vc * 3);
    const pos = new Float32Array(vc * 3);
    for (let i = 0; i < vc; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = m.min[k] + (q[i * 3 + k] / 65535) * (m.max[k] - m.min[k]);
    }
    const qu = new Uint16Array(buf, base + m.uv, vc * 2);
    const uv = new Float32Array(vc * 2);
    for (let i = 0; i < vc * 2; i++) uv[i] = qu[i] / 65535;
    const qn = new Int8Array(buf, base + m.normal, vc * 3);
    const normal = new Float32Array(vc * 3);
    for (let i = 0; i < vc * 3; i++) normal[i] = qn[i] / 127;
    const island = new Uint8Array(buf, base + m.island, vc).slice();
    const index =
      m.indexType === 'u16' ? new Uint16Array(buf, base + m.index, m.indexCount).slice() : new Uint32Array(buf, base + m.index, m.indexCount).slice();
    return { name: m.name, pos, uv, normal, island, index };
  });
  return { meshes, islands: hdr.islands };
}

class Kit {
  constructor(data) {
    this.islands = data.islands.map((d, id) => ({ ...d, id }));
    this.meshes = data.meshes.map((m, mi) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(m.index, 1));
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      const canvas = makeCanvas(ATLAS, ATLAS);
      return { ...m, mi, geo, canvas, ctx: canvas.getContext('2d') };
    });
    // Ray-casting copies (never transformed) and per-island clip paths.
    this.rayMeshes = this.meshes.map((m) => new THREE.Mesh(m.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
    for (const isl of this.islands) {
      isl.minX = Infinity;
      isl.minY = Infinity;
      isl.maxX = -Infinity;
      isl.maxY = -Infinity;
      isl.paths = [new Path2D(), new Path2D()];
      isl.areas = [0, 0];
    }
    for (const m of this.meshes) {
      const { index, uv, island } = m;
      for (let t = 0; t < index.length; t += 3) {
        const a = index[t];
        const b = index[t + 1];
        const c = index[t + 2];
        const isl = this.islands[island[a]];
        const ax = uv[a * 2] * ATLAS;
        const ay = (1 - uv[a * 2 + 1]) * ATLAS;
        const bx = uv[b * 2] * ATLAS;
        const by = (1 - uv[b * 2 + 1]) * ATLAS;
        const cx = uv[c * 2] * ATLAS;
        const cy = (1 - uv[c * 2 + 1]) * ATLAS;
        const s = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        const k = s > 0 ? 0 : 1;
        const p = isl.paths[k];
        p.moveTo(ax, ay);
        p.lineTo(bx, by);
        p.lineTo(cx, cy);
        p.closePath();
        isl.areas[k] += Math.abs(s);
        isl.minX = Math.min(isl.minX, ax, bx, cx);
        isl.minY = Math.min(isl.minY, ay, by, cy);
        isl.maxX = Math.max(isl.maxX, ax, bx, cx);
        isl.maxY = Math.max(isl.maxY, ay, by, cy);
      }
    }
    // The garment has an inner and an outer shell that share UVs with
    // opposite winding; one winding covers the whole piece.
    for (const isl of this.islands) isl.path = isl.areas[0] >= isl.areas[1] ? isl.paths[0] : isl.paths[1];
    this.raycaster = new THREE.Raycaster();
    this.cache = new Map();
    this.measure();
    this.neckStyle = 'round';
    this.prepareNeck();
  }

  // Neck geometry: the collar ring, and a height field of the front panel
  // so reshaped vertices can slide down the chest surface.
  prepareNeck() {
    const m = this.meshes[0];
    const P = m.pos;
    this.pos0 = P.slice();
    let n = 0, sx = 0, zmin = Infinity, zmax = -Infinity;
    const collar = [];
    for (let i = 0; i < P.length / 3; i++) {
      const part = this.islands[m.island[i]].part;
      if (part !== 'collar') continue;
      collar.push(i);
      sx += P[i * 3];
      n++;
      zmin = Math.min(zmin, P[i * 3 + 2]);
      zmax = Math.max(zmax, P[i * 3 + 2]);
    }
    if (!n) return;
    const cx = sx / n;
    const cz = (zmin + zmax) / 2;
    // top edge of the collar band, per angle (0 = front)
    const B = 72;
    const top = Array.from({ length: B }, () => null);
    for (const i of collar) {
      const x = P[i * 3] - cx, y = P[i * 3 + 1], z = P[i * 3 + 2] - cz;
      const b = Math.floor(((Math.atan2(x, z) + TAU) % TAU) / TAU * B) % B;
      const r = Math.hypot(x, z);
      if (!top[b] || y > top[b].y + 0.4) top[b] = { y, r };
      else if (y > top[b].y - 0.4) top[b] = { y: Math.max(y, top[b].y), r: Math.max(r, top[b].r) };
    }
    for (let b = 0; b < B; b++) {
      if (top[b]) continue;
      let l = b, r = b;
      while (!top[(l + B) % B]) l--;
      while (!top[r % B]) r++;
      const A = top[(l + B) % B], C = top[r % B], t = (b - l) / (r - l);
      top[b] = { y: A.y + (C.y - A.y) * t, r: A.r + (C.r - A.r) * t };
    }
    // smooth the ring so the collar built on it has a clean edge
    for (let pass = 0; pass < 3; pass++) {
      const src = top.map((t) => ({ ...t }));
      for (let b = 0; b < B; b++) {
        let y = 0, r = 0;
        for (let k = -3; k <= 3; k++) {
          y += src[(b + k + B) % B].y;
          r += src[(b + k + B) % B].r;
        }
        top[b] = { y: y / 7, r: r / 7 };
      }
    }
    // body surface around the neck: outermost radius per angle and height,
    // so the polo collar can lie on the shoulders and chest
    const ymin = Math.min(...top.map((t) => t.y));
    const body = { y0: ymin - 16, dy: 0.5, ny: 44 };
    body.cols = top.map((t) => new Float32Array(body.ny).fill(-1));
    const wanted = new Set(['front', 'back', 'sleeveL', 'sleeveR', 'collar']);
    const splat = (x, y, z) => {
      x -= cx;
      z -= cz;
      const yi = Math.round((y - body.y0) / body.dy);
      if (yi < 0 || yi >= body.ny) return;
      const b = Math.floor(((Math.atan2(x, z) + TAU) % TAU) / TAU * B) % B;
      const r = Math.hypot(x, z);
      if (r > top[b].r + 16) return;
      if (r > body.cols[b][yi]) body.cols[b][yi] = r;
    };
    // sample every triangle densely so sparse vertices leave no holes
    const I = m.index;
    const yHi = body.y0 + body.dy * body.ny;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2];
      if (!wanted.has(this.islands[m.island[a]].part)) continue;
      const ya = P[a * 3 + 1], yb = P[b * 3 + 1], yc = P[c * 3 + 1];
      if (Math.max(ya, yb, yc) < body.y0 || Math.min(ya, yb, yc) > yHi) continue;
      const V = [a, b, c].map((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
      const e = Math.max(...[[0, 1], [1, 2], [2, 0]].map(([u, v]) => Math.hypot(V[u][0] - V[v][0], V[u][1] - V[v][1], V[u][2] - V[v][2])));
      const n = Math.min(24, Math.ceil(e / 0.3));
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) {
          const u = i / n, v = j / n, w = 1 - u - v;
          splat(V[0][0] * w + V[1][0] * u + V[2][0] * v, V[0][1] * w + V[1][1] * u + V[2][1] * v, V[0][2] * w + V[1][2] * u + V[2][2] * v);
        }
    }
    for (let b = 0; b < B; b++) {
      const c = body.cols[b];
      // cells above the shirt sit at the neck; others interpolate
      let last = top[b].r;
      for (let yi = body.ny - 1; yi >= 0; yi--) {
        if (c[yi] >= 0) { last = c[yi]; continue; }
        let lo = yi;
        while (lo >= 0 && c[lo] < 0) lo--;
        const end = lo >= 0 ? c[lo] : last;
        for (let q = yi; q > lo; q--) c[q] = last + ((end - last) * (yi - q + 1)) / (yi - lo + 1);
        yi = lo + 1;
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      const src = body.cols.map((c) => c.slice());
      for (let b = 0; b < B; b++)
        for (let yi = 0; yi < body.ny; yi++) {
          let acc = 0;
          for (let k = -2; k <= 2; k++) acc += src[(b + k + B) % B][yi];
          body.cols[b][yi] = acc / 5;
        }
    }
    this.neck = { cx, cz, top, B, body };
    // front panel height field: outermost z per 1 cm cell
    const H = new Map();
    for (let i = 0; i < P.length / 3; i++) {
      const part = this.islands[m.island[i]].part;
      if (part !== 'front' && part !== 'collar') continue;
      const key = Math.round(P[i * 3]) + ',' + Math.round(P[i * 3 + 1]);
      const z = P[i * 3 + 2];
      if (!H.has(key) || z > H.get(key)) H.set(key, z);
    }
    this.heightField = H;
  }

  frontZ(x, y) {
    const H = this.heightField;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    let acc = 0, w = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const v = H.get(x0 + dx + ',' + (y0 + dy));
      if (v === undefined) continue;
      const wt = (1 - Math.abs(x - x0 - dx)) * (1 - Math.abs(y - y0 - dy)) + 1e-3;
      acc += v * wt;
      w += wt;
    }
    if (w) return acc / w;
    for (let r = 1; r < 4; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      const v = H.get(Math.round(x) + dx + ',' + (Math.round(y) + dy));
      if (v !== undefined) return v;
    }
    return null;
  }

  setNeck(style) {
    if (!this.neck || style === this.neckStyle) return;
    this.neckStyle = style;
    const m = this.meshes[0];
    const P = m.pos;
    P.set(this.pos0);
    if (style === 'v') {
      const { cz } = this.neck;
      const D = 10; // depth of the V below the round neckline
      const W = 7.6; // half width of the neck opening
      const F = 7; // fabric below the neckline that eases into the V
      for (let i = 0; i < P.length / 3; i++) {
        const part = this.islands[m.island[i]].part;
        if (part !== 'front' && part !== 'collar') continue;
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        if (z < cz + 1) continue;
        const d = D * Math.max(0, 1 - Math.abs(x) / W);
        if (d <= 0) continue;
        const neckY = this.neckFront + (x * x) / 26;
        let y2;
        if (y >= neckY) y2 = y - d;
        else if (y > neckY - d - F) {
          // squeeze [neckY-d-F, neckY] into [neckY-d-F, neckY-d]
          const lo = neckY - d - F;
          y2 = lo + ((y - lo) * F) / (d + F);
        } else continue;
        const h0 = this.frontZ(x, Math.min(y, neckY - 0.5));
        const h1 = this.frontZ(x, y2);
        P[i * 3 + 1] = y2;
        if (h0 !== null && h1 !== null) P[i * 3 + 2] = z + (h1 - h0);
      }
    }
    m.geo.getAttribute('position').needsUpdate = true;
    m.geo.computeBoundingSphere();
    this.cache.clear();
    for (const isl of this.islands) isl._frame = undefined;
  }

  // A polo collar: a stand rising from the round collar band, folding over
  // into a leaf that drapes on the shoulders and ends in pointed tips at
  // the front, either side of the placket (cm).
  poloCollarGeometry() {
    if (!this.neck) return null;
    const { cx, cz, top, B, body } = this.neck;
    const gap = 0.1; // radians left open at the front, over the placket
    const N = 180;
    const L = 9; // leaf samples
    const ring = (arr, phi) => {
      const f = (((phi % TAU) + TAU) % TAU) / TAU * B;
      const b0 = Math.floor(f) % B, b1 = (b0 + 1) % B, t = f - Math.floor(f);
      return [arr[b0], arr[b1], t];
    };
    const sampleTop = (phi) => {
      const [a, b, t] = ring(top, phi);
      return { y: a.y + (b.y - a.y) * t, r: a.r + (b.r - a.r) * t };
    };
    const bodyR = (phi, y) => {
      const fy = clamp((y - body.y0) / body.dy, 0, body.ny - 1.001);
      const i0 = Math.floor(fy), ty = fy - i0;
      const [a, b, t] = ring(body.cols, phi);
      const v = (c) => c[i0] + (c[i0 + 1] - c[i0]) * ty;
      return v(a) + (v(b) - v(a)) * t;
    };
    const smooth = (x) => x * x * (3 - 2 * x);
    const pos = [];
    const uv = [];
    const idx = [];
    let rows = 0;
    for (let j = 0; j <= N; j++) {
      const phi = gap + ((TAU - 2 * gap) * j) / N;
      const side = phi < Math.PI ? 1 : -1;
      const dist = Math.min(phi, TAU - phi); // 0 at the front
      const front = 1 - smooth(clamp((dist - gap) / 1.7, 0, 1)); // 1 at the tips
      const { y, r } = sampleTop(phi);
      const hs = 1.9 - 0.8 * front; // stand height, lower at the front
      const w = 4.2 + 4.2 * Math.pow(front, 1.6); // leaf depth, longer tips
      const col = [];
      const put = (ph, rr, yy) => col.push([cx + Math.sin(ph) * rr, yy, cz + Math.cos(ph) * rr]);
      put(phi, r - 0.15, y - 0.8); // inside the band
      put(phi, r - 0.12, y + hs - 0.2); // stand
      put(phi, r + 0.12, y + hs + 0.12); // fold
      put(phi, r + 0.45, y + hs - 0.05);
      // drape the leaf down the body until it is w long
      const y0 = y + hs - 0.05;
      let R = r + 0.45, Y = y0, s = 0, k = 1;
      const step = 0.1;
      while (k <= L) {
        const target = (w * k) / L;
        const t = target / w;
        const ph = phi + side * 0.45 * t * front * front; // tips spread out
        const Y2 = Y - step;
        const R2 = Math.max(R + step * 0.2, bodyR(ph, Y2) + 0.25, r + 0.45 + (y0 - Y2) * 0.35);
        const d = Math.hypot(R2 - R, step);
        if (s + d >= target) {
          const f = (target - s) / d;
          put(ph, R + (R2 - R) * f, Y - step * f);
          k++;
        }
        s += d;
        R = R2;
        Y = Y2;
      }
      rows = col.length;
      col.forEach((p, k) => {
        pos.push(...p);
        uv.push((phi * r) / 6, k * 0.25);
      });
    }
    for (let j = 0; j < N; j++)
      for (let k = 0; k < rows - 1; k++) {
        const a = j * rows + k, b = a + rows;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // Cast a ray at the model and return a local print frame at the hit:
  // canvas origin plus canvas-pixel vectors per centimetre to the right
  // and up, as seen by someone looking at that spot of the garment.
  frame(origin, dir, wantParts) {
    const key = origin.join(',') + '|' + dir.join(',') + '|' + (wantParts ? [...wantParts].join(',') : '');
    if (this.cache.has(key)) return this.cache.get(key);
    const rc = this.raycaster;
    rc.set(new THREE.Vector3(...origin), new THREE.Vector3(...dir).normalize());
    let found = null;
    for (const rm of this.rayMeshes) {
      for (const hit of rc.intersectObject(rm, false)) {
        const mi = this.rayMeshes.indexOf(rm);
        const m = this.meshes[mi];
        const isl = this.islands[m.island[hit.face.a]];
        if (wantParts && !wantParts.has(isl.part)) continue;
        if (!found || hit.distance < found.hit.distance) found = { hit, m, isl };
        break;
      }
    }
    const out = found ? this.frameFromHit(found.m, found.hit, found.isl, dir) : null;
    this.cache.set(key, out);
    return out;
  }

  frameFromHit(m, hit, isl, dir) {
    const { a, b, c } = hit.face;
    const P = (i) => new THREE.Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
    const T = (i) => new THREE.Vector2(m.uv[i * 2] * ATLAS, (1 - m.uv[i * 2 + 1]) * ATLAS);
    const pa = P(a);
    const e1 = P(b).sub(pa);
    const e2 = P(c).sub(pa);
    const ta = T(a);
    const d1 = T(b).sub(ta);
    const d2 = T(c).sub(ta);
    const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
    if (n.dot(new THREE.Vector3(...dir)) > 0) n.negate();
    const g11 = e1.dot(e1);
    const g12 = e1.dot(e2);
    const g22 = e2.dot(e2);
    const det = g11 * g22 - g12 * g12 || 1e-9;
    const map = (w) => {
      const r1 = w.dot(e1);
      const r2 = w.dot(e2);
      const s = (g22 * r1 - g12 * r2) / det;
      const t = (g11 * r2 - g12 * r1) / det;
      return new THREE.Vector2(d1.x * s + d2.x * t, d1.y * s + d2.y * t);
    };
    const Y = new THREE.Vector3(0, 1, 0);
    let up = Y.clone().addScaledVector(n, -n.dot(Y));
    if (up.lengthSq() < 1e-6) up = new THREE.Vector3(0, 0, -1);
    up.normalize();
    const right = new THREE.Vector3().crossVectors(up, n).normalize();
    const uv = hit.uv;
    return {
      mesh: m,
      island: isl,
      point: hit.point.clone(),
      normal: n,
      rightW: right,
      upW: up,
      O: new THREE.Vector2(uv.x * ATLAS, (1 - uv.y) * ATLAS),
      R: map(right),
      U: map(up),
    };
  }

  // Landmarks used to place graphics, in centimetres.
  measure() {
    const front = new Set(['front']);
    const back = new Set(['back']);
    const scan = (z, dir, parts) => {
      for (let y = 160; y > 100; y -= 0.25) if (this.frame([0, y, z], dir, parts)) return y;
      return 140;
    };
    this.neckFront = scan(80, [0, 0, -1], front);
    this.neckBack = scan(-80, [0, 0, 1], back);
    this.cache.clear();
    const hemIsl = this.islands.filter((i) => i.part === 'hem');
    this.hemY = hemIsl.length ? Math.max(...hemIsl.map((i) => i.centroid[1])) : 93;
    const sl = this.islands.find((i) => i.part === 'sleeveL');
    const sr = this.islands.find((i) => i.part === 'sleeveR');
    this.sleeve = { 1: sl ? sl.centroid : [23, 140, -7], [-1]: sr ? sr.centroid : [-23, 140, -7] };
    const sock = this.islands.find((i) => i.part === 'sockL');
    this.sockTop = sock ? sock.ymax : 50;
  }

  // Island frame for drawing patterns in world X/Y centimetres.
  islandFrame(isl) {
    if (isl._frame !== undefined) return isl._frame;
    const c = isl.centroid;
    const parts = new Set([isl.part]);
    const tries = [
      [[c[0], c[1], 90], [0, 0, -1]],
      [[c[0], c[1], -90], [0, 0, 1]],
      [[90, c[1], c[2]], [-1, 0, 0]],
      [[-90, c[1], c[2]], [1, 0, 0]],
    ];
    let best = null;
    for (const [o, d] of tries) {
      const f = this.frame(o, d, parts);
      if (f && f.island.id === isl.id) {
        const score = Math.abs(f.normal.dot(new THREE.Vector3(...d)));
        if (!best || score > best.score) best = { f, score };
      }
    }
    isl._frame = best ? best.f : null;
    return isl._frame;
  }
}

// Canvas transform that maps world (X, Y) centimetres onto an island,
// using the island frame. sx is +1 when the frame's right points to +X.
function worldTransform(ctx, f) {
  const sx = f.rightW.x >= 0 ? 1 : -1;
  const x0 = f.point.x;
  const y0 = f.point.y;
  const a = f.R.x * sx;
  const b = f.R.y * sx;
  const c = f.U.x;
  const d = f.U.y;
  ctx.setTransform(a, b, c, d, f.O.x - a * x0 - c * y0, f.O.y - b * x0 - d * y0);
}

// Draw an image centred on a frame, wM x hM centimetres, upright.
function drawDecal(ctx, f, img, wM, hM) {
  ctx.setTransform(f.R.x, f.R.y, -f.U.x, -f.U.y, f.O.x, f.O.y);
  ctx.drawImage(img, -wM / 2, -hM / 2, wM, hM);
}

/* ------------------------------------------------------------------ */
/* Texture painting                                                    */
/* ------------------------------------------------------------------ */

class Painter {
  constructor(kit) {
    this.kit = kit;
  }

  // Where each zone sits on the garment: a ray to cast and the parts it may hit.
  zoneFrame(zoneId, dx = 0, dy = 0) {
    const k = this.kit;
    const z = ZONES[zoneId];
    if (!z) return [];
    const F = (o, d, parts) => k.frame(o.map((v) => Math.round(v * 10) / 10), d, new Set(parts));
    switch (z.piece) {
      case 'front':
        return [F([z.across + dx, k.neckFront - z.down + dy, 90], [0, 0, -1], ['front'])];
      case 'back':
        return [F([z.across - dx, k.neckBack - z.down + dy, -90], [0, 0, 1], ['back'])];
      case 'sleeve': {
        const c = k.sleeve[z.side];
        return [F([z.side * 90, c[1] + 1 + dy, c[2] - z.side * dx], [-z.side, 0, 0], [z.side > 0 ? 'sleeveL' : 'sleeveR'])];
      }
      case 'shorts':
        return [F([z.side * 9 + dx, 72 + dy, 90], [0, 0, -1], [z.side > 0 ? 'shortsFL' : 'shortsFR'])];
      case 'socks':
        return [1, -1].map((s) => F([s * 11.5 + dx * s, k.sockTop - 14 + dy, 90], [0, 0, -1], [s > 0 ? 'sockL' : 'sockR']));
      default:
        return [];
    }
  }

  baseColour(part, col, st) {
    switch (part) {
      case 'front':
      case 'back':
      case 'hem':
        return col.primary;
      case 'sleeveL':
      case 'sleeveR':
        return col.sleeve;
      case 'collar':
        return st && st.collar === 'polo' ? col.collar : col.accent;
      case 'cuff':
        return col.accent;
      case 'waistband':
        return shade(col.shorts, luminance(col.shorts) > 0.5 ? -0.1 : 0.1);
      case 'shortsHem':
        return col.shortsTrim;
      case 'sockCuff':
        return st.sockPattern === 'solid' ? col.socks : col.socksTrim;
      case 'sockL':
      case 'sockR':
        return col.socks;
      default:
        return col.shorts;
    }
  }

  paint(st, images) {
    const k = this.kit;
    const col = st.colors;
    this.st = st;
    this.images = images;
    // decals grouped by island
    const decals = new Map();
    const addDecal = (f, src, wM, hM) => {
      if (!f || !src) return;
      if (!decals.has(f.island.id)) decals.set(f.island.id, []);
      decals.get(f.island.id).push({ f, src, wM, hM });
    };
    for (const layer of st.layers) {
      const img = images.get(layer.id);
      const z = ZONES[layer.zone];
      if (!img || !z) continue;
      if ((z.piece === 'shorts' && st.kit === 'jersey') || (z.piece === 'socks' && st.kit !== 'full')) continue;
      const [wM, hM] = layerSize(layer, img);
      for (const f of this.zoneFrame(layer.zone, layer.dx, layer.dy)) addDecal(f, img, wM, hM);
    }
    const brand = images.get('__brand');
    if (brand && st.brand) {
      const [wM, hM] = layerSize(st.brand, brand);
      for (const f of this.zoneFrame(st.brand.zone, st.brand.dx || 0, st.brand.dy || 0)) addDecal(f, brand, wM, hM);
    }
    const tx = st.text;
    const p = st.preview;
    const outline = tx.outline ? col.textOutline : null;
    if (tx.backName && p.name) {
      const c = textCanvas(p.name.toUpperCase(), tx.font, col.text, outline);
      const hM = tx.backNameSize || 6;
      const wM = Math.min((hM * c.width) / c.height, 34);
      addDecal(k.frame([0, k.neckBack - 8 - hM / 2, -90], [0, 0, 1], new Set(['back'])), c, wM, (wM * c.height) / c.width);
    }
    if (tx.backNumber && p.number !== '') {
      const c = textCanvas(String(p.number), tx.font, col.text, outline);
      const hM = tx.backNumberSize || 22;
      const wM = Math.min((hM * c.width) / c.height, 34);
      const nameGap = tx.backName && p.name ? 8 + (tx.backNameSize || 6) + 2 : 8;
      addDecal(k.frame([0, k.neckBack - nameGap - hM / 2, -90], [0, 0, 1], new Set(['back'])), c, wM, (wM * c.height) / c.width);
    }
    if (tx.frontNumber !== 'none' && p.number !== '') {
      const c = textCanvas(String(p.number), tx.font, col.text, outline);
      const hM = tx.frontNumberSize || 8.5;
      const x = tx.frontNumber === 'centre' ? 0 : -9.5;
      addDecal(k.frame([x, k.neckFront - 16, 90], [0, 0, -1], new Set(['front'])), c, (hM * c.width) / c.height, hM);
    }
    if (tx.shortsNumber && st.kit !== 'jersey' && p.number !== '') {
      const c = textCanvas(String(p.number), tx.font, col.text, outline);
      const hM = tx.shortsNumberSize || 7;
      addDecal(k.frame([10, 67 + hM / 2, 90], [0, 0, -1], new Set(['shortsFL'])), c, (hM * c.width) / c.height, hM);
    }

    for (const m of k.meshes) {
      const ctx = m.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = col.primary;
      ctx.fillRect(0, 0, ATLAS, ATLAS);
      const isls = k.islands.filter((i) => i.mesh === m.mi);
      // bleed: fill each piece's box first so filtering never shows seams
      for (const isl of isls) {
        ctx.fillStyle = this.baseColour(isl.part, col, st);
        ctx.fillRect(isl.minX - 6, isl.minY - 6, isl.maxX - isl.minX + 12, isl.maxY - isl.minY + 12);
      }
      for (const isl of isls) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clip(isl.path);
        ctx.fillStyle = this.baseColour(isl.part, col, st);
        ctx.fillRect(isl.minX - 2, isl.minY - 2, isl.maxX - isl.minX + 4, isl.maxY - isl.minY + 4);
        const f = k.islandFrame(isl);
        if (f) {
          ctx.save();
          worldTransform(ctx, f);
          this.paintPiece(ctx, isl, col, st);
          ctx.restore();
        }
        for (const d of decals.get(isl.id) || []) {
          ctx.save();
          drawDecal(ctx, d.f, d.src, d.wM, d.hM);
          ctx.restore();
        }
        ctx.restore();
      }
    }
  }

  // Patterns, drawn in world centimetres (X across, Y up).
  paintPiece(ctx, isl, col, st) {
    const k = this.kit;
    const part = isl.part;
    const body = part === 'front' || part === 'back';
    const front = part === 'front';
    const hem = k.hemY - 2;
    const R = (x0, y0, x1, y1) => ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    const poly = (pts, fill) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      if (fill) ctx.fillStyle = fill;
      ctx.fill();
    };
    const T = st.patternMove || { x: 0, y: 0, scale: 100 };
    const top = k.neckFront; // one reference so front and back line up at the side seams
    const inv = Math.max(1, 100 / T.scale);
    const g = {
      ctx, R, poly: (pts) => poly(pts, ctx.fillStyle), col, front, top, hem, mid: (top + hem) / 2,
      xw: (60 + Math.abs(T.x)) * inv,
      lo: hem - 5 - (40 + Math.abs(T.y)) * inv,
      hi: 170 + (40 + Math.abs(T.y)) * inv,
    };
    // pattern colour at the chosen strength, moved and sized around the chest
    const styled = (fill, opacity, fn, move) => {
      ctx.save();
      ctx.globalAlpha = (opacity ?? 100) / 100;
      ctx.fillStyle = ctx.strokeStyle = fill;
      if (move) {
        ctx.translate(T.x, T.y + g.mid);
        ctx.scale(T.scale / 100, T.scale / 100);
        ctx.translate(0, -g.mid);
      }
      fn();
      ctx.restore();
    };
    const pat = PATTERNS.find((x) => x.id === st.pattern) || PATTERNS[0];
    if (body) {
      styled(col.secondary, st.patternOpacity, () => pat.draw(g), true);
      this.paintTonal(ctx, col.primary, hem);
    }
    if ((part === 'sleeveL' || part === 'sleeveR') && pat.sleeves) {
      g.hem = k.hemY + 1;
      styled(col.secondary, st.patternOpacity, () => pat.sleeves(g), true);
    }
    if (part.startsWith('shorts') && part !== 'shortsHem') {
      const sp = SHORTS_PATTERNS.find((x) => x.id === st.shortsPattern) || SHORTS_PATTERNS[0];
      styled(col.shortsTrim, st.shortsPatternOpacity, () => sp.draw(g));
    }
    if (front && st.collar === 'polo') {
      // two-button placket in the body fabric, edged with stitching
      const t = k.neckFront + 1;
      const b = k.neckFront - 12.5;
      const hw = 1.75;
      const dark = luminance(col.primary) > 0.5;
      ctx.save();
      ctx.lineCap = 'round';
      // seam and a soft shadow where the top flap overlaps
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.28)' : 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 0.12;
      ctx.strokeRect(-hw, b, hw * 2, t - b);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      R(hw, b, hw + 0.35, t);
      R(-hw, b - 0.35, hw + 0.35, b);
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.12)';
      R(-hw + 0.06, b + 0.06, -hw + 0.22, t);
      // topstitching
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 0.06;
      ctx.setLineDash([0.22, 0.14]);
      ctx.strokeRect(-hw + 0.3, b + 0.3, hw * 2 - 0.6, t - b);
      ctx.beginPath();
      ctx.moveTo(-hw + 0.3, b + 0.75);
      ctx.lineTo(hw - 0.3, b + 0.75);
      ctx.stroke();
      ctx.setLineDash([]);
      // buttons
      for (const y of [t - 2.6, t - 6.6]) {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(0.08, y - 0.08, 0.62, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#E6E7E8';
        ctx.beginPath();
        ctx.arc(0, y, 0.58, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 0.06;
        ctx.beginPath();
        ctx.arc(0, y, 0.42, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        for (const dx of [-0.16, 0.16]) {
          ctx.beginPath();
          ctx.arc(dx, y, 0.08, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    if (part === 'sockL' || part === 'sockR') {
      g.top = k.sockTop;
      const kp = SOCK_PATTERNS.find((x) => x.id === st.sockPattern) || SOCK_PATTERNS[0];
      styled(col.socksTrim, st.sockPatternOpacity, () => kp.draw(g));
    }
  }

  paintTonal(ctx, base, hem) {
    const kind = this.st.tonal;
    if (kind === 'none') return;
    ctx.save();
    const ink = luminance(base) > 0.55 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    if (kind === 'hex') {
      const r = 2.6;
      const hh = Math.sqrt(3) * r;
      ctx.lineWidth = 0.35;
      for (let y = hem - 5, row = 0; y < 170; y += hh / 2, row++) {
        for (let x = -60 + (row % 2 ? 1.5 * r : 0); x < 60; x += 3 * r) {
          ctx.beginPath();
          for (let q = 0; q < 6; q++) ctx.lineTo(x + r * Math.cos((q / 6) * TAU), y + r * Math.sin((q / 6) * TAU));
          ctx.closePath();
          ctx.stroke();
        }
      }
    } else if (kind === 'speed') {
      ctx.lineWidth = 0.5;
      for (let x = -140; x < 60; x += 1.8) {
        ctx.beginPath();
        ctx.moveTo(x, hem - 5);
        ctx.lineTo(x + 80, 170);
        ctx.stroke();
      }
    } else if (kind === 'dots') {
      const gap = 1.6;
      for (let y = hem - 5; y < hem + 50; y += gap) {
        const r = gap * 0.45 * (1 - (y - hem) / 50);
        if (r < 0.08) continue;
        for (let x = -60; x < 60; x += gap) {
          ctx.beginPath();
          ctx.arc(x + ((Math.round(y / gap) % 2) * gap) / 2, y, r, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

function layerSize(layer, img) {
  const s = layer.size;
  const w = img.width || img.naturalWidth || 1;
  const h = img.height || img.naturalHeight || 1;
  const ar = w / h;
  return ar >= 1 ? [s, s / ar] : [s * ar, s];
}

function fabricNormalMap() {
  const N = 128;
  const c = makeCanvas(N, N);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(N, N);
  // knitted mesh: rows of small raised loops
  const hgt = (x, y) => {
    const cell = 8;
    const fx = ((((x + (Math.floor(y / cell) % 2) * 4) % cell) + cell) % cell) - cell / 2;
    const fy = (((y % cell) + cell) % cell) - cell / 2;
    const r = Math.hypot(fx * 0.85, fy);
    return r < 3.2 ? Math.cos((r / 3.2) * (Math.PI / 2)) : 0;
  };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = hgt(x + 1, y) - hgt(x - 1, y);
      const dy = hgt(x, y + 1) - hgt(x, y - 1);
      const nx = -dx * 0.8;
      const ny = -dy * 0.8;
      const l = Math.hypot(nx, ny, 1);
      const k = (y * N + x) * 4;
      img.data[k] = ((nx / l) * 0.5 + 0.5) * 255;
      img.data[k + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      img.data[k + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function shadowTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.45)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.12)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return c;
}

// A soft studio environment for reflections, built from a few glowing panels.
function studioEnvironment(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const sc = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 12), new THREE.MeshBasicMaterial({ color: 0x5c6068, side: THREE.BackSide }));
  sc.add(room);
  const panel = (w, h, pos, rot, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.rotation.set(...rot);
    sc.add(m);
  };
  panel(6, 3, [0, 3.9, 0], [Math.PI / 2, 0, 0], 3.2);
  panel(3, 4, [4, 1, 4], [0, -Math.PI / 4, 0], 4.5);
  panel(3, 4, [-5, 0.5, 2], [0, Math.PI / 3, 0], 2);
  panel(4, 3, [0, 1, -5.9], [0, 0, 0], 2.6);
  const tex = pm.fromScene(sc, 0.04).texture;
  pm.dispose();
  return tex;
}

/* ------------------------------------------------------------------ */
/* 3D viewer                                                           */
/* ------------------------------------------------------------------ */

class Viewer {
  constructor(host) {
    this.host = host;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    host.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;
    scene.environment = studioEnvironment(renderer);
    scene.environmentIntensity = 0.75;
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.05, 30);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3d44, 0.8));
    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(1.6, 2.4, 2.8);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xe3ebff, 0.5);
    fill.position.set(-2.4, 0.8, 1.2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 1.4);
    rim.position.set(-1, 1.8, -2.8);
    scene.add(rim);

    this.pivot = new THREE.Group();
    scene.add(this.pivot);
    this.rotY = 0;
    this.rotX = 0.04;
    this.targetY = null;
    this.velY = 0;
    this.zoom = 1;
    this.center = new THREE.Vector3(0, 1, 0);
    this.size = 1.2;

    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowTexture()), transparent: true, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    this.shadow = sh;
    scene.add(sh);

    this.bindPointer();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }

  setModel(group) {
    if (this.model !== group) {
      if (this.model) this.pivot.remove(this.model);
      this.model = group;
      this.pivot.add(group);
    }
    this.refit();
  }

  refit() {
    const group = this.model;
    group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    group.traverse((o) => {
      if (o.isMesh && o.visible) box.expandByObject(o);
    });
    if (box.isEmpty()) return;
    box.getCenter(this.center);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    this.size = Math.max(sz.y, sz.x * 0.9);
    this.shadow.position.set(this.center.x, box.min.y - 0.01, this.center.z);
    this.shadow.scale.set(sz.x * 1.4, sz.z * 3, 1);
    this.frame();
    this.request();
  }

  frame() {
    const cam = this.camera;
    const dist = ((this.size / 2) / Math.tan((cam.fov * Math.PI) / 360)) * 1.3 / this.zoom;
    const portrait = cam.aspect < 0.85 ? 1 / Math.max(cam.aspect / 0.85, 0.55) : 1;
    cam.position.set(0, this.center.y + this.size * 0.04, Math.min(dist * portrait, 20));
    cam.lookAt(0, this.center.y, 0);
    this.pivot.position.set(-this.center.x, 0, -this.center.z);
  }

  resize() {
    const w = Math.max(this.host.clientWidth, 1);
    const h = Math.max(this.host.clientHeight, 1);
    this.renderer.setSize(w, h, true);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frame();
    this.request();
  }

  bindPointer() {
    const el = this.renderer.domElement;
    el.style.touchAction = 'pan-y';
    let drag = null;
    const pointers = new Map();
    let pinch = null;
    el.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, e);
      el.setPointerCapture(e.pointerId);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: this.zoom };
        drag = null;
      } else {
        drag = { x: e.clientX, y: e.clientY, t: performance.now() };
        this.targetY = null;
        this.velY = 0;
      }
      this.host.classList.add('is-dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, e);
      if (pinch && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        this.setZoom(pinch.z * (d / pinch.d));
        return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      const now = performance.now();
      this.rotY += dx * 0.009;
      this.rotX = clamp(this.rotX + dy * 0.004, -0.35, 0.45);
      this.velY = ((dx * 0.009) / Math.max(now - drag.t, 8)) * 16;
      drag = { x: e.clientX, y: e.clientY, t: now };
      this.request();
    });
    const end = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) {
        drag = null;
        this.host.classList.remove('is-dragging');
        this.request();
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.setZoom(this.zoom * (e.deltaY > 0 ? 0.92 : 1.08));
      },
      { passive: false }
    );
  }

  setZoom(z) {
    this.zoom = clamp(z, 0.8, 3.2);
    this.frame();
    this.request();
  }

  view(angle) {
    const cur = this.rotY;
    let d = (angle - cur) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    this.targetY = cur + d;
    this.velY = 0;
    this.request();
  }

  request() {
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.tick();
    });
  }

  tick() {
    let moving = false;
    if (this.targetY !== null) {
      const d = this.targetY - this.rotY;
      this.rotY += d * 0.16;
      this.rotX += (0.04 - this.rotX) * 0.16;
      if (Math.abs(d) < 0.001) {
        this.rotY = this.targetY;
        this.targetY = null;
      } else moving = true;
    } else if (Math.abs(this.velY) > 0.0005) {
      this.rotY += this.velY;
      this.velY *= 0.92;
      moving = true;
    }
    this.pivot.rotation.set(this.rotX, this.rotY, 0);
    this.renderer.render(this.scene, this.camera);
    if (moving) this.request();
  }

  snapshot(angle, w, h) {
    const r = this.renderer;
    const prevRatio = r.getPixelRatio();
    const prev = new THREE.Vector2();
    r.getSize(prev);
    const prevAspect = this.camera.aspect;
    const prevRot = [this.rotX, this.rotY];
    const prevZoom = this.zoom;
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.zoom = 1;
    this.frame();
    this.pivot.rotation.set(0.02, angle, 0);
    r.render(this.scene, this.camera);
    const out = makeCanvas(w, h);
    out.getContext('2d').drawImage(r.domElement, 0, 0, w, h);
    r.setPixelRatio(prevRatio);
    r.setSize(prev.x, prev.y, false);
    this.camera.aspect = prevAspect;
    this.camera.updateProjectionMatrix();
    [this.rotX, this.rotY] = prevRot;
    this.zoom = prevZoom;
    this.frame();
    this.tick();
    return out;
  }
}

/* ------------------------------------------------------------------ */
/* Kit model (meshes + materials)                                      */
/* ------------------------------------------------------------------ */

class KitModel {
  constructor(viewer, kit) {
    this.viewer = viewer;
    this.kit = kit;
    this.painter = new Painter(kit);
    const aniso = viewer.renderer.capabilities.getMaxAnisotropy();
    const knit = fabricNormalMap();
    const group = new THREE.Group();
    group.scale.setScalar(0.01);
    this.parts = { jersey: [], shorts: [], socks: [] };
    this.textures = [];
    kit.meshes.forEach((m, mi) => {
      const tex = new THREE.CanvasTexture(m.canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = aniso;
      this.textures.push(tex);
      const nrm = new THREE.CanvasTexture(knit);
      nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping;
      nrm.repeat.set(mi === 0 ? 34 : 46, mi === 0 ? 34 : 46);
      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        normalMap: nrm,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.82,
        metalness: 0,
        sheen: 0.55,
        sheenRoughness: 0.7,
        sheenColor: new THREE.Color(0.35, 0.35, 0.35),
        side: THREE.DoubleSide,
      });
      // split the mesh into jersey / shorts / socks so each can be hidden
      const buckets = { jersey: [], shorts: [], socks: [] };
      for (let t = 0; t < m.index.length; t += 3) {
        const part = kit.islands[m.island[m.index[t]]].part;
        const b = SOCK_PARTS.has(part) ? 'socks' : SHORTS_PARTS.has(part) ? 'shorts' : 'jersey';
        buckets[b].push(m.index[t], m.index[t + 1], m.index[t + 2]);
      }
      for (const [name, idx] of Object.entries(buckets)) {
        if (!idx.length) continue;
        const g = new THREE.BufferGeometry();
        for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, m.geo.getAttribute(a));
        g.setIndex(idx);
        const mesh = new THREE.Mesh(g, mat);
        this.parts[name].push(mesh);
        group.add(mesh);
      }
    });
    const pg = kit.poloCollarGeometry();
    if (pg) {
      this.poloMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        normalMap: (() => {
          const t = new THREE.CanvasTexture(knit);
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          return t;
        })(),
        normalScale: new THREE.Vector2(0.3, 0.3),
        roughness: 0.85,
        sheen: 0.5,
        sheenRoughness: 0.7,
        sheenColor: new THREE.Color(0.35, 0.35, 0.35),
        side: THREE.DoubleSide,
      });
      this.polo = new THREE.Mesh(pg, this.poloMat);
      this.polo.visible = false;
      group.add(this.polo);
    }
    this.group = group;
    this.kitKey = null;
    viewer.setModel(group);
  }

  build(st) {
    const key = st.kit + '|' + st.collar;
    if (key === this.kitKey) return false;
    this.kitKey = key;
    this.kit.setNeck(st.collar === 'v' ? 'v' : 'round');
    if (this.polo) this.polo.visible = st.collar === 'polo';
    for (const m of this.parts.shorts) m.visible = st.kit !== 'jersey';
    for (const m of this.parts.socks) m.visible = st.kit === 'full';
    this.viewer.refit();
    return true;
  }

  paint(st, images) {
    if (this.poloMat) this.poloMat.color.set(st.colors.collar).convertSRGBToLinear();
    this.painter.paint(st, images);
    for (const t of this.textures) t.needsUpdate = true;
    this.viewer.request();
  }
}

/* ------------------------------------------------------------------ */
/* Image helpers                                                       */
/* ------------------------------------------------------------------ */

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image'));
    img.src = src;
  });
}

// Draw an image into a canvas (max 1600px) and optionally turn a white
// background transparent.
function prepareImage(img, knockout, tint) {
  const max = 1600;
  let w = img.naturalWidth || img.width || 800;
  let h = img.naturalHeight || img.height || 800;
  const s = Math.min(1, max / Math.max(w, h));
  w = Math.max(1, Math.round(w * s));
  h = Math.max(1, Math.round(h * s));
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  if (knockout) {
    const d = ctx.getImageData(0, 0, w, h);
    const a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      const m = Math.min(a[i], a[i + 1], a[i + 2]);
      if (m > 238) a[i + 3] = 0;
      else if (m > 215) a[i + 3] = Math.round(a[i + 3] * ((238 - m) / 23));
    }
    ctx.putImageData(d, 0, 0);
  }
  if (tint) {
    // one-colour version: keep the artwork's shape, fill it with the colour
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  return c;
}

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function dataURLToFile(url, name) {
  const res = await fetch(url);
  const blob = await res.blob();
  return new File([blob], name, { type: blob.type });
}

/* ------------------------------------------------------------------ */
/* UI helpers                                                          */
/* ------------------------------------------------------------------ */

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

function formatMoney(cents, format) {
  const fmt = format || '${{amount}}';
  const value = (cents || 0) / 100;
  const withDelims = (n, dec, th, ds) => {
    const parts = n.toFixed(dec).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, th);
    return parts.join(ds);
  };
  return fmt.replace(/\{\{\s*(\w+)\s*\}\}/, (_, key) => {
    switch (key) {
      case 'amount_no_decimals':
        return withDelims(value, 0, ',', '.');
      case 'amount_with_comma_separator':
        return withDelims(value, 2, '.', ',');
      case 'amount_no_decimals_with_comma_separator':
        return withDelims(value, 0, '.', ',');
      default:
        return withDelims(value, 2, ',', '.');
    }
  });
}

const ICONS = {
  short:
    '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M22 8l-14 8 5 13 6-3v30h26V26l6 3 5-13-14-8c-1 4-5 7-10 7s-9-3-10-7z"/></svg>',
  long:
    '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M22 8L8 14l-3 40h7l4-28 3-1v31h26V25l3 1 4 28h7l-3-40-14-6c-1 4-5 7-10 7s-9-3-10-7z"/></svg>',
  kit: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M22 4l-12 7 4 11 5-2v18h26V20l5 2 4-11-12-7c-1 3-5 6-10 6s-9-3-10-6zM19 40h26l2 20H35l-3-12-3 12H17z"/></svg>',
  full: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M24 2l-10 6 3 9 4-2v14h22V15l4 2 3-9-10-6c-1 3-4 5-8 5s-7-2-8-5zM21 31h22l2 13h-9l-4-8-4 8h-9zM21 46h7v10l3 4h-11zM36 46h7v14H32l4-4z"/></svg>',
  crew: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 22c6-6 14-10 24-10s18 4 24 10M18 16c2 7 8 11 14 11s12-4 14-11" fill="none" stroke-width="4"/></svg>',
  vneck: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 22c6-6 14-10 24-10s18 4 24 10M18 16l14 20 14-20" fill="none" stroke-width="4"/></svg>',
  polo: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 24c6-6 14-10 24-10s18 4 24 10M18 14l8 14 6-8 6 8 8-14M32 20v24" fill="none" stroke-width="4"/><circle cx="32" cy="30" r="2"/><circle cx="32" cy="38" r="2"/></svg>',
  upload:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l5 5h-3v6h-4V8H7l5-5zM5 16h2v3h10v-3h2v5H5v-5z"/></svg>',
  rotate:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c4.4 0 8 1.8 8 4 0 1.6-1.8 2.9-4.5 3.6l-.5-2c1.9-.5 3-1.1 3-1.6 0-.8-2.6-2-6-2s-6 1.2-6 2c0 .6 1.6 1.4 4 1.8V8l3 3-3 3v-1.2C6.6 12.3 4 10.8 4 9c0-2.2 3.6-4 8-4zm-6 9v5h12v-5h2v7H4v-7h2z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h12l-1 12H7L6 9z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c5 0 9 4.5 10 7-1 2.5-5 7-10 7S3 14.5 2 12c1-2.5 5-7 10-7zm0 3a4 4 0 100 8 4 4 0 000-8z"/></svg>',
};


/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

const STEPS = [
  { id: 'style', label: 'Style' },
  { id: 'colours', label: 'Colours' },
  { id: 'graphics', label: 'Logos' },
  { id: 'text', label: 'Names' },
  { id: 'team', label: 'Order' },
];

class KitDesigner {
  constructor(root, config) {
    this.root = root;
    this.cfg = config;
    this.images = new Map(); // layer id -> canvas used for painting
    this.files = new Map(); // layer id -> original File
    this.sources = new Map(); // layer id -> loaded HTMLImageElement
    this.step = 0;
    this.state = this.defaultState();
  }

  defaultState() {
    const d = this.cfg.defaults || {};
    return {
      fit: 'men',
      sport: 'soccer',
      collar: 'round',
      kit: this.cfg.kitDefault || 'full',
      pattern: 'stripes',
      patternOpacity: 100,
      patternMove: { x: 0, y: 0, scale: 100 },
      shortsPattern: 'panel',
      shortsPatternOpacity: 100,
      sockPattern: 'bands',
      sockPatternOpacity: 100,
      tonal: 'none',
      colors: {
        primary: d.primary || '#0E1B4D',
        secondary: d.secondary || '#FFD100',
        accent: d.accent || '#FFFFFF',
        sleeve: d.primary || '#0E1B4D',
        shorts: d.primary || '#0E1B4D',
        shortsTrim: d.accent || '#FFFFFF',
        socks: d.primary || '#0E1B4D',
        socksTrim: d.accent || '#FFFFFF',
        text: d.accent || '#FFFFFF',
        textOutline: d.primary || '#0E1B4D',
        brand: '#FFFFFF',
        collar: d.accent || '#FFFFFF',
      },
      layers: [
        { id: uid(), label: 'Team logo', zone: 'chest-left', size: 8.5, dx: 0, dy: 0, knockout: false, tint: null },
        { id: uid(), label: 'Main sponsor', zone: 'front-main', size: 24, dx: 0, dy: 0, knockout: false, tint: null },
      ],
      brand: { zone: 'chest-right', size: 7, dx: 0, dy: 5 },
      text: {
        font: 'oswald', backName: true, backNumber: true, frontNumber: 'none', shortsNumber: true, outline: true,
        backNameSize: 6, backNumberSize: 22, shortsNumberSize: 7, frontNumberSize: 8.5,
      },
      preview: { name: 'Player', number: '10' },
      roster: [{ id: uid(), name: '', number: '', size: 'M' }],
      notes: '',
    };
  }

  async init() {
    if (!document.querySelector('link[data-fkd-fonts]')) {
      document.head.appendChild(h('link', { rel: 'stylesheet', href: FONTS_CSS, 'data-fkd-fonts': '' }));
    }
    const url = this.root.dataset.threeUrl;
    THREE = await import(new URL(url, document.baseURI).href);
    this.renderShell();
    this.viewer = new Viewer(this.stage);
    const brandUrl = this.root.dataset.brandLogo;
    if (brandUrl) {
      try {
        this.brandSrc = await loadImage(new URL(brandUrl, document.baseURI).href);
      } catch (e) {
        console.warn('FITZ logo did not load', e);
      }
    }
    await this.restore();
    if (!this.modelUrl(this.state.sport)) this.state.sport = 'soccer';
    await this.loadSport(this.state.sport);
    this.renderPanel();
    this.update(true);
    this.root.classList.add('is-ready');
    this.loadFont(this.state.text.font);
  }

  // Font files download only when a font is used: here, or by its sample tile.
  loadFont(id) {
    const f = fontById(id);
    if (!document.fonts) return;
    document.fonts.load(`${f.weight} 64px ${f.family}`).then(() => this.update(), () => null);
  }

  modelUrl(sport) {
    const models = this.cfg.models || {};
    const url = models[sport] || (sport === 'soccer' ? this.root.dataset.modelUrl : '');
    return url ? new URL(url, document.baseURI).href : '';
  }

  async loadSport(sport) {
    const url = this.modelUrl(sport);
    if (!url || url === this.loadedModel) return;
    const data = await loadKitData(url);
    this.kit = new Kit(data);
    this.model = new KitModel(this.viewer, this.kit);
    this.loadedModel = url;
  }

  async pickSport(sport) {
    if (!this.modelUrl(sport) || sport === this.state.sport) return;
    this.root.classList.add('is-loading');
    try {
      await this.loadSport(sport);
      this.state.sport = sport;
    } catch (e) {
      console.error(e);
    }
    this.root.classList.remove('is-loading');
    this.renderPanel();
    this.update();
  }

  /* ---------- state ---------- */

  set(path, value, opts = {}) {
    const keys = path.split('.');
    let o = this.state;
    for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    o[keys[keys.length - 1]] = value;
    if (path === 'fit') {
      const sizes = SIZES[value];
      this.state.roster.forEach((r) => {
        if (!sizes.includes(r.size)) r.size = sizes[Math.min(1, sizes.length - 1)];
      });
    }
    this.update();
    if (opts.rerender) this.renderPanel();
    else this.refreshSummary();
  }

  // Re-process artwork when its colour or background setting changed.
  syncImages() {
    this.imageKeys = this.imageKeys || new Map();
    for (const layer of this.state.layers) {
      const src = this.sources.get(layer.id);
      if (!src) continue;
      const key = layer.knockout + '|' + (layer.tint || '');
      if (this.imageKeys.get(layer.id) === key && this.images.has(layer.id)) continue;
      this.images.set(layer.id, prepareImage(src, layer.knockout, layer.tint));
      this.imageKeys.set(layer.id, key);
    }
    if (this.brandSrc) {
      const key = this.state.colors.brand;
      if (this.imageKeys.get('__brand') !== key) {
        this.images.set('__brand', prepareImage(this.brandSrc, false, key));
        this.imageKeys.set('__brand', key);
      }
    }
  }

  update() {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => {
      this.syncImages();
      this.model.build(this.state);
      this.model.paint(this.state, this.images);
      this.save();
    });
  }

  save() {
    clearTimeout(this.saveT);
    this.saveT = setTimeout(async () => {
      try {
        const art = {};
        let total = 0;
        for (const [id, file] of this.files) {
          if (file.size > 1.2e6 || total > 2.5e6) continue;
          art[id] = { name: file.name, data: await fileToDataURL(file) };
          total += file.size;
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: this.state, art }));
      } catch (e) {
        /* storage full or unavailable: ignore */
      }
    }, 600);
  }

  async restore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const { state, art } = JSON.parse(raw);
      if (!state || !state.colors) return;
      const def = this.defaultState();
      this.state = Object.assign(def, state, { colors: Object.assign(def.colors, state.colors) });
      if (!state.colors.collar) this.state.colors.collar = this.state.colors.accent;
      if (!KIT_LABEL[this.state.kit]) this.state.kit = def.kit;
      if (!SPORTS.some((x) => x.id === this.state.sport)) this.state.sport = def.sport;
      if (!COLLARS.some((x) => x.id === this.state.collar)) this.state.collar = def.collar;
      const fresh = this.defaultState(); // def was merged with the saved state above
      this.state.patternMove = Object.assign(fresh.patternMove, state.patternMove);
      this.state.brand = Object.assign(fresh.brand, state.brand, { zone: fresh.brand.zone, size: fresh.brand.size, dx: fresh.brand.dx, dy: fresh.brand.dy });
      // older saved designs may have artwork where the FITZ logo now sits
      for (const l of this.state.layers) {
        if (l.zone === this.state.brand.zone && !this.state.layers.some((o) => o.zone === 'chest-left')) l.zone = 'chest-left';
      }
      this.state.text = Object.assign(fresh.text, state.text);
      if (!FONTS.some((x) => x.id === this.state.text.font)) this.state.text.font = def.text.font;
      for (const layer of this.state.layers) {
        const a = art && art[layer.id];
        if (!a) continue;
        const file = await dataURLToFile(a.data, a.name);
        await this.setLayerFile(layer, file, true);
      }
    } catch (e) {
      /* ignore broken saved designs */
    }
  }

  reset() {
    localStorage.removeItem(STORAGE_KEY);
    this.images.clear();
    this.files.clear();
    this.sources.clear();
    if (this.imageKeys) this.imageKeys.clear();
    this.state = this.defaultState();
    this.step = 0;
    this.renderPanel();
    this.update();
  }

  async setLayerFile(layer, file, silent) {
    const okType = /^image\/(png|jpe?g|webp|svg\+xml|gif)$/.test(file.type);
    if (!okType) throw new Error('Please upload a PNG, JPG, SVG or WEBP image.');
    if (file.size > 15 * 1024 * 1024) throw new Error('That file is over 15 MB. Please upload a smaller version.');
    const url = URL.createObjectURL(file);
    const img = await loadImage(url);
    this.sources.set(layer.id, img);
    this.files.set(layer.id, file);
    this.images.set(layer.id, prepareImage(img, layer.knockout, layer.tint));
    (this.imageKeys = this.imageKeys || new Map()).set(layer.id, layer.knockout + '|' + (layer.tint || ''));
    if (!silent) this.update();
  }

  /* ---------- shell ---------- */

  renderShell() {
    const c = this.cfg.copy || {};
    this.stage = h('div', { class: 'fkd-stage__canvas' });
    const viewBtn = (label, angle) =>
      h('button', { type: 'button', class: 'fkd-chip', onclick: () => this.viewer.view(angle) }, label);
    this.root.innerHTML = '';
    this.panelBody = h('div', { class: 'fkd-panel__body' });
    this.stepNav = h('nav', { class: 'fkd-steps', 'aria-label': 'Design steps' });
    this.footer = h('div', { class: 'fkd-panel__footer' });
    this.root.append(
      h(
        'div',
        { class: 'fkd-stage' },
        this.stage,
        h('div', { class: 'fkd-stage__loading', text: 'Loading 3D preview…' }),
        h(
          'div',
          { class: 'fkd-stage__views', role: 'group', 'aria-label': 'Camera view' },
          viewBtn('Front', 0),
          viewBtn('Side', -Math.PI / 2),
          viewBtn('Back', Math.PI),
          viewBtn('Other side', Math.PI / 2)
        ),
        h('p', { class: 'fkd-stage__hint', html: ICONS.rotate + '<span>Drag to rotate · pinch or scroll to zoom</span>' })
      ),
      h(
        'div',
        { class: 'fkd-panel' },
        h(
          'header',
          { class: 'fkd-panel__head' },
          c.eyebrow ? h('p', { class: 'fkd-panel__eyebrow', text: c.eyebrow }) : null,
          h('h1', { class: 'fkd-panel__title', text: c.heading || this.cfg.product.title }),
          c.intro ? h('div', { class: 'fkd-panel__intro', html: c.intro }) : null
        ),
        this.stepNav,
        this.panelBody,
        this.footer
      )
    );
  }

  renderPanel() {
    this.stepNav.innerHTML = '';
    STEPS.forEach((s, i) => {
      this.stepNav.appendChild(
        h(
          'button',
          {
            type: 'button',
            class: 'fkd-steps__btn' + (i === this.step ? ' is-active' : '') + (i < this.step ? ' is-done' : ''),
            'aria-current': i === this.step ? 'step' : false,
            onclick: () => this.goto(i),
          },
          h('span', { class: 'fkd-steps__num', text: String(i + 1) }),
          h('span', { class: 'fkd-steps__label', text: s.label })
        )
      );
    });
    this.panelBody.innerHTML = '';
    const id = STEPS[this.step].id;
    this.panelBody.appendChild(this['panel_' + id]());
    this.renderFooter();
  }

  goto(i) {
    this.step = clamp(i, 0, STEPS.length - 1);
    this.renderPanel();
    const id = STEPS[this.step].id;
    if (id === 'text') this.viewer.view(Math.PI);
    else if (id !== 'team') this.viewer.view(0);
    if (window.matchMedia('(max-width: 989px)').matches) {
      this.stepNav.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  renderFooter() {
    this.footer.innerHTML = '';
    const last = this.step === STEPS.length - 1;
    this.summaryEl = h('div', { class: 'fkd-summary' });
    this.footer.append(
      this.summaryEl,
      h(
        'div',
        { class: 'fkd-panel__nav' },
        this.step > 0
          ? h('button', { type: 'button', class: 'fkd-btn fkd-btn--ghost', onclick: () => this.goto(this.step - 1) }, 'Back')
          : h('button', { type: 'button', class: 'fkd-btn fkd-btn--ghost', onclick: () => this.confirmReset() }, 'Start over'),
        last
          ? (this.cartBtn = h(
              'button',
              { type: 'button', class: 'fkd-btn fkd-btn--primary', onclick: () => this.addToCart() },
              (this.cfg.copy && this.cfg.copy.cta) || 'Add team kit to cart'
            ))
          : h(
              'button',
              { type: 'button', class: 'fkd-btn fkd-btn--primary', onclick: () => this.goto(this.step + 1) },
              'Next: ' + STEPS[this.step + 1].label
            )
      )
    );
    this.refreshSummary();
  }

  confirmReset() {
    if (this.resetArmed) {
      this.resetArmed = false;
      this.reset();
      return;
    }
    this.resetArmed = true;
    const btn = this.footer.querySelector('.fkd-btn--ghost');
    if (btn) btn.textContent = 'Tap again to clear design';
    setTimeout(() => {
      this.resetArmed = false;
      if (btn) btn.textContent = 'Start over';
    }, 3000);
  }

  /* ---------- pricing ---------- */

  optionIndex(name) {
    const opts = this.cfg.product.options || [];
    return opts.findIndex((o) => o.toLowerCase() === name);
  }

  variantFor(size) {
    const vs = this.cfg.product.variants || [];
    const fitI = this.optionIndex('fit');
    const sizeI = this.optionIndex('size');
    const kitI = this.optionIndex('kit');
    const want = (v, i, val) => i < 0 || String(v.options[i]).toLowerCase() === String(val).toLowerCase();
    const kitVal = KIT_VARIANT[this.state.kit];
    return (
      vs.find((v) => want(v, fitI, FIT_LABEL[this.state.fit]) && want(v, sizeI, size) && want(v, kitI, kitVal)) ||
      vs.find((v) => want(v, fitI, FIT_LABEL[this.state.fit]) && want(v, kitI, kitVal)) ||
      vs.find((v) => want(v, fitI, FIT_LABEL[this.state.fit]) && want(v, sizeI, size) && want(v, kitI, KIT_VARIANT.shorts)) ||
      vs[0]
    );
  }

  refreshSummary() {
    if (!this.summaryEl) return;
    const players = this.state.roster.length;
    const v = this.variantFor(this.state.roster[0] ? this.state.roster[0].size : SIZES[this.state.fit][0]);
    const total = this.state.roster.reduce((s, r) => s + ((this.variantFor(r.size) || {}).price || 0), 0);
    const money = (c) => formatMoney(c, this.cfg.moneyFormat);
    this.summaryEl.innerHTML = '';
    this.summaryEl.append(
      h('span', { class: 'fkd-summary__line', text: `${KIT_LABEL[this.state.kit]} · ${FIT_LABEL[this.state.fit]}` }),
      h(
        'span',
        { class: 'fkd-summary__price' },
        h('strong', { text: v ? money(v.price) : '' }),
        ' per kit',
        h('span', { class: 'fkd-summary__total', text: ` · ${players} ${players === 1 ? 'player' : 'players'} · ${money(total)}` })
      )
    );
  }

  /* ---------- panels ---------- */

  field(label, ...children) {
    return h('div', { class: 'fkd-field' }, h('p', { class: 'fkd-field__label', text: label }), ...children);
  }

  tiles(name, options, current, onPick, extraClass = '') {
    return h(
      'div',
      { class: 'fkd-tiles ' + extraClass, role: 'radiogroup', 'aria-label': name },
      options.map((o) =>
        h(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(o.id === current),
            class: 'fkd-tile' + (o.id === current ? ' is-active' : '') + (o.disabled ? ' is-disabled' : ''),
            disabled: o.disabled || undefined,
            onclick: () => onPick(o.id),
          },
          o.icon ? h('span', { class: 'fkd-tile__icon', html: o.icon }) : null,
          o.swatch ? h('span', { class: 'fkd-tile__swatch', style: { background: o.swatch } }) : null,
          o.sample ? h('span', { class: 'fkd-tile__sample', style: o.sampleStyle, text: o.sample }) : null,
          h('span', { class: 'fkd-tile__label', text: o.label }),
          o.badge ? h('span', { class: 'fkd-tile__badge', text: o.badge }) : null
        )
      )
    );
  }

  panel_style() {
    const st = this.state;
    return h(
      'div',
      { class: 'fkd-pane' },
      this.field(
        '1. Choose your sport',
        this.tiles(
          'Sport',
          SPORTS.map((x) => ({ ...x, disabled: !this.modelUrl(x.id), badge: this.modelUrl(x.id) ? '' : 'Coming soon' })),
          st.sport,
          (v) => this.pickSport(v),
          'fkd-tiles--compact fkd-tiles--sports'
        ),
        SPORTS.some((x) => !this.modelUrl(x.id))
          ? h('p', { class: 'fkd-note', text: 'More sports are on the way. Need one now? Contact us for a quote.' })
          : null
      ),
      this.field(
        '2. Choose your kit',
        this.tiles(
          'Kit',
          [
            { id: 'jersey', label: 'Jersey only', icon: ICONS.short },
            { id: 'shorts', label: 'Jersey + shorts', icon: ICONS.kit },
            { id: 'full', label: 'Full kit with socks', icon: ICONS.full },
          ],
          st.kit,
          (v) => this.set('kit', v, { rerender: true }),
          'fkd-tiles--icons'
        )
      ),
      this.field(
        '3. Choose the collar',
        this.tiles(
          'Collar',
          COLLARS.map((x) => ({ id: x.id, label: x.label, icon: ICONS[x.icon] })),
          st.collar,
          (v) => this.set('collar', v, { rerender: true }),
          'fkd-tiles--icons'
        )
      ),
      this.field(
        '4. Choose the fit',
        this.tiles(
          'Fit',
          Object.entries(FIT_LABEL).map(([id, label]) => ({ id, label })),
          st.fit,
          (v) => this.set('fit', v, { rerender: true }),
          'fkd-tiles--compact'
        ),
        h('p', { class: 'fkd-note', text: 'Short-sleeve jersey in performance mesh. Sizes are chosen per player in the last step.' })
      )
    );
  }

  colourRow(label, key) {
    const cur = this.state.colors[key];
    const input = h('input', {
      type: 'color',
      value: cur,
      'aria-label': label + ' custom colour',
      oninput: (e) => {
        this.state.colors[key] = e.target.value.toUpperCase();
        this.update();
        row.querySelectorAll('.fkd-swatch').forEach((b) => b.classList.remove('is-active'));
        hex.textContent = e.target.value.toUpperCase();
      },
      onchange: () => this.renderPanel(),
    });
    const hex = h('span', { class: 'fkd-colour__hex', text: cur.toUpperCase() });
    const row = h(
      'div',
      { class: 'fkd-colour' },
      h('div', { class: 'fkd-colour__head' }, h('span', { class: 'fkd-field__label', text: label }), hex),
      h(
        'div',
        { class: 'fkd-swatches', role: 'radiogroup', 'aria-label': label },
        PALETTE.map(([name, val]) =>
          h('button', {
            type: 'button',
            role: 'radio',
            'aria-checked': String(val.toUpperCase() === cur.toUpperCase()),
            'aria-label': name,
            title: name,
            class: 'fkd-swatch' + (val.toUpperCase() === cur.toUpperCase() ? ' is-active' : ''),
            style: { background: val },
            onclick: () => this.set('colors.' + key, val, { rerender: true }),
          })
        ),
        h('label', { class: 'fkd-swatch fkd-swatch--custom', title: 'Custom colour' }, input, h('span', { 'aria-hidden': 'true', text: '+' }))
      )
    );
    return row;
  }

  slider(label, path, min, max, step, unit) {
    const get = () => path.split('.').reduce((o, k) => o[k], this.state);
    const out = h('output', { text: get() + unit });
    return h(
      'label',
      { class: 'fkd-range' },
      h('span', { class: 'fkd-range__label' }, label, out),
      h('input', {
        type: 'range', min, max, step, value: get(),
        oninput: (e) => {
          this.set(path, Number(e.target.value));
          out.textContent = e.target.value + unit;
        },
      })
    );
  }

  panel_colours() {
    const st = this.state;
    const c = st.colors;
    const sub = (t) => h('h3', { class: 'fkd-subhead', text: t });
    const patternTiles = (name, list, key, a, b, cc) =>
      this.tiles(
        name,
        list.map((p) => ({ id: p.id, label: p.label, swatch: p.preview(a, b, cc) })),
        st[key],
        (v) => this.set(key, v, { rerender: true }),
        'fkd-tiles--patterns'
      );
    return h(
      'div',
      { class: 'fkd-pane' },
      sub('Jersey'),
      this.field('Pattern', patternTiles('Jersey pattern', PATTERNS, 'pattern', c.primary, c.secondary, c.accent)),
      st.pattern !== 'solid'
        ? h(
            'div',
            { class: 'fkd-layer__grid fkd-pattern-move' },
            this.slider('Pattern strength', 'patternOpacity', 10, 100, 5, '%'),
            this.slider('Pattern size', 'patternMove.scale', 50, 160, 5, '%'),
            this.slider('Move up / down', 'patternMove.y', -30, 30, 1, ' cm'),
            this.slider('Move left / right', 'patternMove.x', -20, 20, 1, ' cm'),
            h('button', {
              type: 'button',
              class: 'fkd-link',
              text: 'Reset pattern position',
              onclick: () => {
                st.patternMove = { x: 0, y: 0, scale: 100 };
                st.patternOpacity = 100;
                this.renderPanel();
                this.update();
              },
            })
          )
        : null,
      this.colourRow('Main colour', 'primary'),
      this.colourRow('Pattern colour', 'secondary'),
      this.colourRow(st.collar === 'polo' ? 'Trim (cuffs, piping)' : 'Trim (collar, cuffs, piping)', 'accent'),
      st.collar === 'polo' ? this.colourRow('Polo collar', 'collar') : null,
      this.colourRow('Sleeves', 'sleeve'),
      this.field(
        'Tonal print',
        this.tiles('Tonal print', TONALS, st.tonal, (v) => this.set('tonal', v, { rerender: true }), 'fkd-tiles--compact')
      ),
      st.kit !== 'jersey' ? sub('Shorts') : null,
      st.kit !== 'jersey'
        ? this.field('Design', patternTiles('Shorts design', SHORTS_PATTERNS, 'shortsPattern', c.shorts, c.shortsTrim))
        : null,
      st.kit !== 'jersey' && st.shortsPattern !== 'solid' ? this.slider('Design strength', 'shortsPatternOpacity', 10, 100, 5, '%') : null,
      st.kit !== 'jersey' ? this.colourRow('Shorts colour', 'shorts') : null,
      st.kit !== 'jersey' ? this.colourRow('Shorts trim (stripes, leg hems)', 'shortsTrim') : null,
      st.kit === 'full' ? sub('Socks') : null,
      st.kit === 'full'
        ? this.field('Design', patternTiles('Socks design', SOCK_PATTERNS, 'sockPattern', c.socks, c.socksTrim))
        : null,
      st.kit === 'full' && st.sockPattern !== 'solid' ? this.slider('Design strength', 'sockPatternOpacity', 10, 100, 5, '%') : null,
      st.kit === 'full' ? this.colourRow('Socks colour', 'socks') : null,
      st.kit === 'full' ? this.colourRow('Socks trim (bands, top cuff)', 'socksTrim') : null
    );
  }

  zoneAvailable(id) {
    const z = ZONES[id];
    if (!z) return false;
    if (z.piece === 'shorts') return this.state.kit !== 'jersey';
    if (z.piece === 'socks') return this.state.kit === 'full';
    return true;
  }

  viewZone(id) {
    const z = ZONES[id];
    if (!z) return;
    if (z.piece === 'back') this.viewer.view(Math.PI);
    else if (z.piece === 'sleeve') this.viewer.view(z.side > 0 ? -Math.PI / 2 : Math.PI / 2);
    else this.viewer.view(0);
  }

  panel_graphics() {
    const st = this.state;
    const list = h('div', { class: 'fkd-layers' });
    st.layers.forEach((layer, i) => list.appendChild(this.layerCard(layer, i)));
    const c = this.cfg.copy || {};
    return h(
      'div',
      { class: 'fkd-pane' },
      h('p', { class: 'fkd-note', text: c.uploadNote || 'Upload your team logo, sponsors and any other artwork. PNG or SVG with a transparent background looks best. Left and right are as worn.' }),
      this.brandSrc
        ? h(
            'div',
            { class: 'fkd-layer fkd-layer--brand' },
            h('div', { class: 'fkd-layer__head' }, h('strong', { text: 'FITZ logo' }), h('span', { class: 'fkd-note', text: `${ZONES[st.brand.zone].label} · ${st.brand.size} cm` })),
            this.colourRow('FITZ logo colour', 'brand')
          )
        : null,
      list,
      st.layers.length < 10
        ? h(
            'button',
            {
              type: 'button',
              class: 'fkd-btn fkd-btn--outline fkd-btn--block',
              onclick: () => {
                const used = new Set(st.layers.map((l) => l.zone));
                const zone = Object.keys(ZONES).find((z) => !used.has(z) && this.zoneAvailable(z)) || 'back-lower';
                st.layers.push({ id: uid(), label: 'Graphic ' + (st.layers.length + 1), zone, size: ZONES[zone].size, dx: 0, dy: 0, knockout: false, tint: null });
                this.renderPanel();
              },
            },
            '+ Add another logo or sponsor'
          )
        : null
    );
  }

  layerCard(layer, index) {
    const st = this.state;
    const z = ZONES[layer.zone];
    const img = this.sources.get(layer.id);
    const err = h('p', { class: 'fkd-error', role: 'alert' });
    const fileInput = h('input', {
      type: 'file',
      accept: 'image/png,image/jpeg,image/svg+xml,image/webp',
      class: 'fkd-visually-hidden',
      id: 'fkd-file-' + layer.id,
      onchange: async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try {
          await this.setLayerFile(layer, f);
          this.renderPanel();
          this.viewZone(layer.zone);
        } catch (ex) {
          err.textContent = ex.message;
        }
      },
    });
    const drop = h(
      'label',
      { class: 'fkd-drop' + (img ? ' has-image' : ''), for: 'fkd-file-' + layer.id },
      img
        ? h('img', { src: img.src, alt: '', class: 'fkd-drop__thumb' })
        : h('span', { class: 'fkd-drop__icon', html: ICONS.upload }),
      h('span', { class: 'fkd-drop__text', text: img ? (this.files.get(layer.id) || {}).name || 'Replace image' : 'Upload image' }),
      img ? h('span', { class: 'fkd-drop__replace', text: 'Replace' }) : null
    );
    ['dragover', 'dragenter'].forEach((ev) =>
      drop.addEventListener(ev, (e) => {
        e.preventDefault();
        drop.classList.add('is-over');
      })
    );
    drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
    drop.addEventListener('drop', async (e) => {
      e.preventDefault();
      drop.classList.remove('is-over');
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      try {
        await this.setLayerFile(layer, f);
        this.renderPanel();
      } catch (ex) {
        err.textContent = ex.message;
      }
    });

    const zoneOptions = Object.entries(ZONES)
      .filter(([id]) => this.zoneAvailable(id))
      .map(([id, zz]) => h('option', { value: id, selected: id === layer.zone }, zz.label));
    const slider = (label, key, min, max, step, unit) => {
      const out = h('output', { text: layer[key] + unit });
      return h(
        'label',
        { class: 'fkd-range' },
        h('span', { class: 'fkd-range__label' }, label, out),
        h('input', {
          type: 'range',
          min,
          max,
          step,
          value: layer[key],
          oninput: (e) => {
            layer[key] = parseFloat(e.target.value);
            out.textContent = layer[key] + unit;
            this.update();
          },
        })
      );
    };
    const maxSize = z ? z.max : 30;
    return h(
      'div',
      { class: 'fkd-layer' },
      h(
        'div',
        { class: 'fkd-layer__head' },
        h('input', {
          class: 'fkd-layer__name',
          value: layer.label,
          'aria-label': 'Graphic name',
          oninput: (e) => (layer.label = e.target.value),
        }),
        h('button', {
          type: 'button',
          class: 'fkd-icon-btn',
          'aria-label': 'Remove ' + layer.label,
          html: ICONS.trash,
          onclick: () => {
            st.layers.splice(index, 1);
            this.images.delete(layer.id);
            this.files.delete(layer.id);
            this.sources.delete(layer.id);
            this.renderPanel();
            this.update();
          },
        })
      ),
      fileInput,
      drop,
      err,
      h(
        'div',
        { class: 'fkd-layer__grid' },
        h(
          'label',
          { class: 'fkd-select' },
          h('span', { class: 'fkd-range__label', text: 'Position' }),
          h(
            'select',
            {
              onchange: (e) => {
                layer.zone = e.target.value;
                const nz = ZONES[layer.zone];
                layer.size = nz.size;
                layer.dx = 0;
                layer.dy = 0;
                this.renderPanel();
                this.update();
                this.viewZone(layer.zone);
              },
            },
            zoneOptions
          )
        ),
        slider('Size', 'size', 3, maxSize, 0.5, ' cm'),
        slider('Move left / right', 'dx', -10, 10, 0.5, ' cm'),
        slider('Move up / down', 'dy', -8, 8, 0.5, ' cm')
      ),
      h(
        'label',
        { class: 'fkd-check' },
        h('input', {
          type: 'checkbox',
          checked: layer.knockout,
          onchange: (e) => {
            layer.knockout = e.target.checked;
            const src = this.sources.get(layer.id);
            if (src) this.update();
          },
        }),
        h('span', { text: 'Remove white background' })
      ),
      this.images.has(layer.id) ? this.tintRow(layer) : null
    );
  }

  tintRow(layer) {
    const pick = (v) => {
      layer.tint = v;
      this.renderPanel();
      this.update();
    };
    const cur = (layer.tint || '').toUpperCase();
    return h(
      'div',
      { class: 'fkd-colour' },
      h('div', { class: 'fkd-colour__head' }, h('span', { class: 'fkd-field__label', text: 'Logo colour' }), h('span', { class: 'fkd-colour__hex', text: cur || 'Original colours' })),
      h(
        'div',
        { class: 'fkd-swatches', role: 'radiogroup', 'aria-label': 'Logo colour' },
        h('button', {
          type: 'button',
          role: 'radio',
          'aria-checked': String(!cur),
          class: 'fkd-swatch fkd-swatch--original' + (!cur ? ' is-active' : ''),
          title: 'Original colours',
          'aria-label': 'Original colours',
          onclick: () => pick(null),
        }),
        PALETTE.map(([name, val]) =>
          h('button', {
            type: 'button',
            role: 'radio',
            'aria-checked': String(val.toUpperCase() === cur),
            'aria-label': name,
            title: name,
            class: 'fkd-swatch' + (val.toUpperCase() === cur ? ' is-active' : ''),
            style: { background: val },
            onclick: () => pick(val),
          })
        ),
        h(
          'label',
          { class: 'fkd-swatch fkd-swatch--custom', title: 'Custom colour' },
          h('input', { type: 'color', value: layer.tint || '#ffffff', 'aria-label': 'Custom logo colour', onchange: (e) => pick(e.target.value.toUpperCase()) }),
          h('span', { 'aria-hidden': 'true', text: '+' })
        )
      )
    );
  }

  panel_text() {
    const st = this.state;
    const tx = st.text;
    const check = (label, key) =>
      h(
        'label',
        { class: 'fkd-check' },
        h('input', { type: 'checkbox', checked: tx[key], onchange: (e) => this.set('text.' + key, e.target.checked) }),
        h('span', { text: label })
      );
    return h(
      'div',
      { class: 'fkd-pane' },
      this.field(
        'Preview player',
        h(
          'div',
          { class: 'fkd-row' },
          h('label', { class: 'fkd-input' }, h('span', { text: 'Name' }), h('input', { value: st.preview.name, maxlength: 14, oninput: (e) => this.set('preview.name', e.target.value) })),
          h(
            'label',
            { class: 'fkd-input fkd-input--short' },
            h('span', { text: 'Number' }),
            h('input', { value: st.preview.number, inputmode: 'numeric', maxlength: 2, oninput: (e) => this.set('preview.number', e.target.value.replace(/\D/g, '')) })
          )
        ),
        h('p', { class: 'fkd-note', text: 'Enter every player on the next step. Click a player there to preview their shirt.' })
      ),
      this.field(
        'Lettering style',
        this.tiles(
          'Font',
          FONTS.map((f) => ({ id: f.id, label: f.label, sample: '10', sampleStyle: { fontFamily: f.family, fontWeight: f.weight } })),
          tx.font,
          (v) => {
            this.set('text.font', v, { rerender: true });
            this.loadFont(v);
          },
          'fkd-tiles--fonts'
        )
      ),
      this.colourRow('Lettering colour', 'text'),
      h('div', { class: 'fkd-field' }, check('Outline around lettering', 'outline')),
      tx.outline ? this.colourRow('Outline colour', 'textOutline') : null,
      this.field(
        'Where to print',
        check('Name on back', 'backName'),
        check('Number on back', 'backNumber'),
        st.kit !== 'jersey' ? check('Number on shorts', 'shortsNumber') : null,
        h(
          'label',
          { class: 'fkd-select' },
          h('span', { class: 'fkd-range__label', text: 'Front number' }),
          h(
            'select',
            { onchange: (e) => this.set('text.frontNumber', e.target.value) },
            [
              ['none', 'No front number'],
              ['chest-right', 'Right chest'],
              ['centre', 'Centre chest'],
            ].map(([v, l]) => h('option', { value: v, selected: tx.frontNumber === v }, l))
          )
        )
      ),
      this.field(
        'Lettering sizes',
        h(
          'div',
          { class: 'fkd-layer__grid fkd-pattern-move' },
          tx.backName ? this.slider('Name on back', 'text.backNameSize', 4, 10, 0.5, ' cm') : null,
          tx.backNumber ? this.slider('Number on back', 'text.backNumberSize', 14, 30, 1, ' cm') : null,
          st.kit !== 'jersey' && tx.shortsNumber ? this.slider('Number on shorts', 'text.shortsNumberSize', 4, 12, 0.5, ' cm') : null,
          tx.frontNumber !== 'none' ? this.slider('Front number', 'text.frontNumberSize', 5, 14, 0.5, ' cm') : null
        )
      )
    );
  }

  panel_team() {
    const st = this.state;
    const sizes = SIZES[st.fit];
    const min = this.cfg.minPlayers || 1;
    const rows = h('div', { class: 'fkd-roster__rows' });
    const renderRows = () => {
      rows.innerHTML = '';
      st.roster.forEach((r, i) => {
        rows.appendChild(
          h(
            'div',
            { class: 'fkd-roster__row' },
            h('span', { class: 'fkd-roster__idx', text: String(i + 1) }),
            h('input', {
              value: r.name,
              placeholder: 'Name',
              maxlength: 14,
              'aria-label': `Player ${i + 1} name`,
              oninput: (e) => {
                r.name = e.target.value;
                this.save();
              },
              onfocus: () => this.previewPlayer(r),
              onchange: () => this.previewPlayer(r),
            }),
            h('input', {
              value: r.number,
              placeholder: 'No.',
              inputmode: 'numeric',
              maxlength: 2,
              class: 'fkd-roster__num',
              'aria-label': `Player ${i + 1} number`,
              oninput: (e) => {
                e.target.value = e.target.value.replace(/\D/g, '');
                r.number = e.target.value;
                this.save();
              },
              onfocus: () => this.previewPlayer(r),
              onchange: () => this.previewPlayer(r),
            }),
            h(
              'select',
              {
                'aria-label': `Player ${i + 1} size`,
                onchange: (e) => {
                  r.size = e.target.value;
                  this.refreshSummary();
                  this.save();
                },
              },
              sizes.map((s) => h('option', { value: s, selected: s === r.size }, s))
            ),
            h('button', { type: 'button', class: 'fkd-icon-btn', 'aria-label': `Preview player ${i + 1}`, html: ICONS.eye, onclick: () => this.previewPlayer(r) }),
            h('button', {
              type: 'button',
              class: 'fkd-icon-btn',
              'aria-label': `Remove player ${i + 1}`,
              html: ICONS.trash,
              disabled: st.roster.length <= 1,
              onclick: () => {
                st.roster.splice(i, 1);
                renderRows();
                this.refreshSummary();
                this.save();
              },
            })
          )
        );
      });
    };
    renderRows();
    const add = (n) => {
      for (let k = 0; k < n; k++) st.roster.push({ id: uid(), name: '', number: '', size: sizes[Math.min(1, sizes.length - 1)] });
      renderRows();
      this.refreshSummary();
      this.save();
    };
    const c = this.cfg.copy || {};
    this.cartError = h('p', { class: 'fkd-error', role: 'alert' });
    return h(
      'div',
      { class: 'fkd-pane' },
      this.field(
        'Team roster',
        h('p', { class: 'fkd-note', text: `One row per player. Leave the name or number empty if you don't want it printed.${min > 1 ? ` Minimum order is ${min} kits.` : ''}` }),
        h('div', { class: 'fkd-roster__head', 'aria-hidden': 'true' }, h('span'), h('span', { text: 'Name' }), h('span', { text: 'No.' }), h('span', { text: 'Size' })),
        rows,
        h(
          'div',
          { class: 'fkd-row' },
          h('button', { type: 'button', class: 'fkd-btn fkd-btn--outline', onclick: () => add(1) }, '+ Add player'),
          h('button', { type: 'button', class: 'fkd-btn fkd-btn--outline', onclick: () => add(5) }, '+ Add 5')
        )
      ),
      this.field(
        'Notes for our design team',
        h('textarea', {
          rows: 3,
          class: 'fkd-textarea',
          placeholder: 'Club name, deadlines, Pantone colours, anything we should know',
          oninput: (e) => {
            st.notes = e.target.value;
            this.save();
          },
          text: st.notes,
        })
      ),
      h('button', { type: 'button', class: 'fkd-btn fkd-btn--outline fkd-btn--block', onclick: () => this.downloadProof() }, 'Download design proof (PNG)'),
      c.productionNote ? h('p', { class: 'fkd-note', text: c.productionNote }) : null,
      this.cartError
    );
  }

  previewPlayer(r) {
    this.state.preview = { name: r.name, number: r.number };
    this.viewer.view(Math.PI);
    this.update();
  }

  /* ---------- proof + cart ---------- */

  summaryLines() {
    const st = this.state;
    const label = (list, id) => (list.find((x) => x.id === id) || { label: id }).label;
    const c = st.colors;
    const pat = PATTERNS.find((p) => p.id === st.pattern);
    return {
      Sport: label(SPORTS, st.sport),
      Style: `${KIT_LABEL[st.kit]}, ${FIT_LABEL[st.fit]}, short sleeve, ${label(COLLARS, st.collar).toLowerCase()}`,
      Colours: [
        `Jersey: ${pat ? pat.label : st.pattern}${st.pattern !== 'solid' && (st.patternOpacity !== 100 || st.patternMove.x || st.patternMove.y || st.patternMove.scale !== 100) ? ` (strength ${st.patternOpacity}%, size ${st.patternMove.scale}%, moved ${st.patternMove.x}/${st.patternMove.y} cm)` : ''}, main ${c.primary}, pattern ${c.secondary}, trim ${c.accent}, sleeves ${c.sleeve}${st.tonal !== 'none' ? `, tonal ${st.tonal}` : ''}`,
        st.kit !== 'jersey' && `Shorts: ${label(SHORTS_PATTERNS, st.shortsPattern)}, ${c.shorts}, trim ${c.shortsTrim}`,
        st.kit === 'full' && `Socks: ${label(SOCK_PATTERNS, st.sockPattern)}, ${c.socks}, trim ${c.socksTrim}`,
      ]
        .filter(Boolean)
        .join(' · '),
      Lettering: `${fontById(st.text.font).label} font · ${c.text}${st.text.outline ? ` outline ${c.textOutline}` : ''} · ${[
        st.text.backName && `name on back ${st.text.backNameSize} cm`,
        st.text.backNumber && `number on back ${st.text.backNumberSize} cm`,
        st.text.frontNumber !== 'none' && `front number (${st.text.frontNumber === 'centre' ? 'centre' : 'right chest'})`,
        st.kit !== 'jersey' && st.text.shortsNumber && `number on shorts ${st.text.shortsNumberSize} cm`,
      ]
        .filter(Boolean)
        .join(', ')}`,
      Graphics: [
        this.brandSrc && `FITZ logo: ${ZONES[st.brand.zone].label}, ${st.brand.size} cm, ${c.brand}`,
        ...st.layers
          .filter((l) => this.images.has(l.id))
          .map((l) => `${l.label}: ${ZONES[l.zone].label}, ${l.size} cm${l.dx || l.dy ? ` (offset ${l.dx}/${l.dy} cm)` : ''}${l.tint ? `, one colour ${l.tint}` : ''}`),
      ]
        .filter(Boolean)
        .join(' · ') || 'None',
    };
  }

  async proofCanvas() {
    const W = 2000;
    const Hh = 1400;
    const sheet = makeCanvas(W, Hh);
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#F4F4F2';
    ctx.fillRect(0, 0, W, Hh);
    const keep = { ...this.state.preview };
    const first = this.state.roster.find((r) => r.name || r.number);
    if (first) this.state.preview = { name: first.name, number: first.number };
    this.model.paint(this.state, this.images);
    const front = this.viewer.snapshot(0, 900, 1060);
    const back = this.viewer.snapshot(Math.PI, 900, 1060);
    this.state.preview = keep;
    this.model.paint(this.state, this.images);
    ctx.drawImage(front, 60, 110);
    ctx.drawImage(back, 1040, 110);
    ctx.fillStyle = '#111214';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.fillText((this.cfg.copy && this.cfg.copy.proofTitle) || 'Custom kit · design proof', 60, 74);
    ctx.font = '500 26px system-ui, sans-serif';
    ctx.fillStyle = '#55585e';
    ctx.textAlign = 'right';
    ctx.fillText(this.designId || '', W - 60, 74);
    ctx.textAlign = 'left';
    ctx.fillText('FRONT', 80, 1150);
    ctx.fillText('BACK', 1060, 1150);
    ctx.font = '400 24px system-ui, sans-serif';
    let y = 1210;
    for (const [k, v] of Object.entries(this.summaryLines())) {
      ctx.fillStyle = '#111214';
      ctx.fillText(k, 60, y);
      ctx.fillStyle = '#3a3d42';
      ctx.fillText(v.length > 140 ? v.slice(0, 137) + '…' : v, 240, y);
      y += 40;
    }
    return sheet;
  }

  async downloadProof() {
    this.designId = this.designId || 'KIT-' + Date.now().toString(36).toUpperCase();
    const sheet = await this.proofCanvas();
    const a = document.createElement('a');
    a.download = `${this.designId}-design-proof.png`;
    a.href = sheet.toDataURL('image/png');
    a.click();
  }

  async addToCart() {
    const st = this.state;
    const min = this.cfg.minPlayers || 1;
    const err = this.cartError;
    if (err) err.textContent = '';
    if (st.roster.length < min) {
      if (err) err.textContent = `Please add at least ${min} players.`;
      return;
    }
    const btn = this.cartBtn;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Preparing your design…';
    try {
      this.designId = 'KIT-' + Date.now().toString(36).toUpperCase();
      const sheet = await this.proofCanvas();
      const proof = await new Promise((r) => sheet.toBlob(r, 'image/png'));
      const lines = this.summaryLines();
      const common = { 'Design ID': this.designId, ...lines };
      if (st.notes) common.Notes = st.notes;
      common._design = JSON.stringify({
        sport: st.sport,
        collar: st.collar,
        kit: st.kit,
        shortsPattern: st.shortsPattern,
        sockPattern: st.sockPattern,
        patternOpacity: st.patternOpacity,
        patternMove: st.patternMove,
        shortsPatternOpacity: st.shortsPatternOpacity,
        sockPatternOpacity: st.sockPatternOpacity,
        fit: st.fit,
        pattern: st.pattern,
        tonal: st.tonal,
        colors: st.colors,
        text: st.text,
        brand: { ...st.brand, colour: st.colors.brand },
        layers: st.layers.map(({ label, zone, size, dx, dy, knockout, tint }) => ({ label, zone, size, dx, dy, knockout, tint })),
      });
      const playerProps = (r) => {
        const p = { Size: r.size };
        if (r.name) p['Player name'] = r.name;
        if (r.number) p['Player number'] = r.number;
        return p;
      };
      const [firstRow, ...rest] = st.roster;
      const v0 = this.variantFor(firstRow.size);
      if (!v0) throw new Error('This product has no variants to add.');

      btn.textContent = 'Uploading artwork…';
      const fd = new FormData();
      fd.append('id', v0.id);
      fd.append('quantity', '1');
      const add = (k, v) => fd.append(`properties[${k}]`, v);
      Object.entries({ ...common, ...playerProps(firstRow) }).forEach(([k, v]) => add(k, v));
      const fileKeys = ['Design proof'];
      add('Design proof', new File([proof], `${this.designId}-proof.png`, { type: 'image/png' }));
      st.layers.forEach((l, i) => {
        const f = this.files.get(l.id);
        if (!f) return;
        const key = `Artwork ${i + 1} (${l.label || ZONES[l.zone].label})`;
        fileKeys.push(key);
        add(key, f);
      });
      const res = await fetch(this.cfg.routes.cartAdd + '.js', {
        method: 'POST',
        body: fd,
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      });
      const first = await res.json();
      if (!res.ok) throw new Error(first.description || first.message || 'Could not add to cart.');
      const item = first.items ? first.items[0] : first;
      const fileProps = {};
      for (const k of fileKeys) if (item.properties && item.properties[k]) fileProps[k] = item.properties[k];

      if (rest.length) {
        btn.textContent = 'Adding your team…';
        const items = rest.map((r) => ({
          id: (this.variantFor(r.size) || v0).id,
          quantity: 1,
          properties: { ...common, ...fileProps, ...playerProps(r) },
        }));
        const res2 = await fetch(this.cfg.routes.cartAdd + '.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ items }),
        });
        const j2 = await res2.json();
        if (!res2.ok) throw new Error(j2.description || j2.message || 'Could not add every player to the cart.');
      }
      btn.textContent = 'Added. Opening cart…';
      window.location.href = this.cfg.routes.cart;
    } catch (e) {
      if (err) err.textContent = e.message || 'Something went wrong. Please try again.';
      btn.disabled = false;
      btn.textContent = label;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

function boot(root) {
  if (root.dataset.fkdBooted) return;
  root.dataset.fkdBooted = '1';
  const cfgEl = root.querySelector('script[type="application/json"]');
  const cfg = cfgEl ? JSON.parse(cfgEl.textContent) : {};
  const app = new KitDesigner(root, cfg);
  root.__fkd = app;
  app.init().catch((e) => {
    console.error('[Fitz kit designer]', e);
    root.classList.add('is-error');
    const msg = document.createElement('p');
    msg.className = 'fkd-fatal';
    msg.textContent = 'The 3D designer could not start in this browser. Please try a recent version of Chrome, Safari, Edge or Firefox.';
    root.appendChild(msg);
  });
}

function bootAll() {
  document.querySelectorAll('[data-fitz-kit-designer]').forEach(boot);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootAll);
else bootAll();
document.addEventListener('shopify:section:load', bootAll);

export { KitDesigner, ZONES, PATTERNS, SHORTS_PATTERNS, SOCK_PATTERNS, SPORTS };
