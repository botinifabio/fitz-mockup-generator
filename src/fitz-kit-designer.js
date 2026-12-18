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

const FONTS = [
  { id: 'oswald', label: 'Classic', family: '"Oswald", Impact, sans-serif', weight: 700 },
  { id: 'bebas', label: 'Modern', family: '"Bebas Neue", Impact, sans-serif', weight: 400 },
  { id: 'teko', label: 'Tech', family: '"Teko", Impact, sans-serif', weight: 600 },
  { id: 'graduate', label: 'College', family: '"Graduate", Georgia, serif', weight: 400 },
  { id: 'russo', label: 'Sport', family: '"Russo One", Arial Black, sans-serif', weight: 400 },
];

const PATTERNS = [
  { id: 'solid', label: 'Solid' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'pinstripe', label: 'Pinstripe' },
  { id: 'hoops', label: 'Hoops' },
  { id: 'halves', label: 'Halves' },
  { id: 'sash', label: 'Sash' },
  { id: 'chevron', label: 'Chevron' },
  { id: 'sides', label: 'Side panels' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'fade', label: 'Fade' },
];

const TONALS = [
  { id: 'none', label: 'None' },
  { id: 'hex', label: 'Hex' },
  { id: 'speed', label: 'Speed lines' },
  { id: 'dots', label: 'Halftone' },
];

// Graphic placement zones. Distances in metres on an adult-size garment.
// across: + is towards the wearer's left. down: distance below the neckline.
const ZONES = {
  'chest-left': { label: 'Left chest', piece: 'torso', side: 'front', across: 0.095, down: 0.15, size: 0.085, max: 0.11 },
  'chest-right': { label: 'Right chest', piece: 'torso', side: 'front', across: -0.095, down: 0.15, size: 0.085, max: 0.11 },
  'chest-centre': { label: 'Centre chest', piece: 'torso', side: 'front', across: 0, down: 0.14, size: 0.085, max: 0.11 },
  'front-main': { label: 'Front sponsor', piece: 'torso', side: 'front', across: 0, down: 0.28, size: 0.24, max: 0.3 },
  'front-lower': { label: 'Lower front', piece: 'torso', side: 'front', across: 0, down: 0.43, size: 0.16, max: 0.26 },
  'back-neck': { label: 'Back of neck', piece: 'torso', side: 'back', across: 0, down: 0.055, size: 0.1, max: 0.16 },
  'back-lower': { label: 'Lower back', piece: 'torso', side: 'back', across: 0, down: 0.5, size: 0.22, max: 0.3 },
  'sleeve-left': { label: 'Left sleeve', piece: 'sleeve', side: 1, along: 0.085, size: 0.075, max: 0.1 },
  'sleeve-right': { label: 'Right sleeve', piece: 'sleeve', side: -1, along: 0.085, size: 0.075, max: 0.1 },
  'shorts-left': { label: 'Shorts, left leg', piece: 'leg', side: 1, along: 0.12, size: 0.07, max: 0.1 },
  'shorts-right': { label: 'Shorts, right leg', piece: 'leg', side: -1, along: 0.12, size: 0.07, max: 0.1 },
};

const SIZES = {
  men: ['S', 'M', 'L', 'XL', '2XL', '3XL'],
  women: ['8', '10', '12', '14', '16', '18'],
  kids: ['6', '8', '10', '12', '14'],
};
const FIT_LABEL = { men: 'Men', women: 'Women', kids: 'Kids' };
const SLEEVE_LABEL = { short: 'Short sleeve', long: 'Long sleeve' };
const NECK_LABEL = { crew: 'Crew neck', vneck: 'V-neck', polo: 'Polo collar' };

const FITS = {
  men: { waist: 1, chest: 1, hip: 1, length: 1 },
  women: { waist: 0.86, chest: 0.95, hip: 0.99, length: 0.97 },
  kids: { waist: 0.98, chest: 0.97, hip: 0.97, length: 0.95 },
};

const STORAGE_KEY = 'fitz-kit-designer:v1';

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

function interpKeys(keys, t) {
  for (let k = 0; k < keys.length - 1; k++) {
    const a = keys[k];
    const b = keys[k + 1];
    if (t <= b[0] || k === keys.length - 2) {
      const s = ease(clamp((t - a[0]) / (b[0] - a[0]), 0, 1));
      return a.slice(1).map((x, i) => lerp(x, b[i + 1], s));
    }
  }
  return keys[keys.length - 1].slice(1);
}

function superPoint(theta, w, d, n) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const e = 2 / n;
  return [-w * Math.sign(c) * Math.pow(Math.abs(c), e), d * Math.sign(s) * Math.pow(Math.abs(s), e)];
}

// A closed super-ellipse ring resampled at equal arc length.
// u = 0 is the wearer's right side (x < 0), 0.25 the front, 0.75 the back.
function ringArc(w, d, n, U) {
  const N = 360;
  const pts = [];
  const cum = [0];
  for (let k = 0; k <= N; k++) {
    pts.push(superPoint((k / N) * TAU, w, d, n));
    if (k > 0) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  }
  const P = cum[N];
  const out = [];
  let k = 0;
  for (let i = 0; i <= U; i++) {
    const target = (i / U) * P;
    while (k < N - 1 && cum[k + 1] < target) k++;
    const t = (target - cum[k]) / (cum[k + 1] - cum[k] || 1);
    out.push([lerp(pts[k][0], pts[k + 1][0], t), lerp(pts[k][1], pts[k + 1][1], t)]);
  }
  return { pts: out, P };
}

function torsoProfile(v, fit) {
  const F = FITS[fit];
  const BODY = 0.8;
  const yS = 0.56 * F.length;
  const wTop = 0.292 * F.chest;
  if (v <= BODY) {
    const t = v / BODY;
    const [w, d] = interpKeys(
      [
        [0, 0.262 * F.hip, 0.15],
        [0.38, 0.25 * F.waist, 0.145],
        [0.74, 0.288 * F.chest, 0.168],
        [1, wTop, 0.16],
      ],
      t
    );
    return { w, d, y: t * yS, z: 0, n: 2.7 };
  }
  const s = (v - BODY) / (1 - BODY);
  const e = Math.pow(s, 1.15);
  return {
    w: lerp(wTop, 0.09, e),
    d: lerp(0.16, 0.084, e),
    y: yS + 0.112 * (1 - Math.pow(1 - s, 2)),
    z: 0.014 * s,
    n: lerp(2.7, 2.1, s),
  };
}

function rowsToGeometry(rows, flipV) {
  const V = rows.length - 1;
  const U = rows[0].length - 1;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= V; j++) {
    for (let i = 0; i <= U; i++) {
      const p = rows[j][i];
      pos.push(p.x, p.y, p.z);
      uv.push(i / U, flipV ? 1 - j / V : j / V);
    }
  }
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < U; i++) {
      const a = j * (U + 1) + i;
      const b = a + 1;
      const c = a + U + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { g, U, V };
}

// Average the normals across the closed seam and make sure normals point
// away from `inside` (a function returning the axis point for row j).
function finishTube({ g, U, V }, inside) {
  const n = g.attributes.normal;
  const p = g.attributes.position;
  for (let j = 0; j <= V; j++) {
    const a = j * (U + 1);
    const b = a + U;
    const x = n.getX(a) + n.getX(b);
    const y = n.getY(a) + n.getY(b);
    const z = n.getZ(a) + n.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l);
    n.setXYZ(b, x / l, y / l, z / l);
  }
  const j = Math.floor(V / 2);
  const k = j * (U + 1) + Math.floor(U / 4);
  const c = inside(j);
  const out = (p.getX(k) - c.x) * n.getX(k) + (p.getY(k) - c.y) * n.getY(k) + (p.getZ(k) - c.z) * n.getZ(k);
  if (out < 0) {
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
    g.index.needsUpdate = true;
    g.computeVertexNormals();
    for (let r = 0; r <= V; r++) {
      const a = r * (U + 1);
      const b = a + U;
      const x = n.getX(a) + n.getX(b);
      const y = n.getY(a) + n.getY(b);
      const z = n.getZ(a) + n.getZ(b);
      const l = Math.hypot(x, y, z) || 1;
      n.setXYZ(a, x / l, y / l, z / l);
      n.setXYZ(b, x / l, y / l, z / l);
    }
  }
  n.needsUpdate = true;
  return g;
}

function buildTorso(fit) {
  const U = 160;
  const V = 80;
  const rows = [];
  const perims = [];
  const centres = [];
  for (let j = 0; j <= V; j++) {
    const pr = torsoProfile(j / V, fit);
    const { pts, P } = ringArc(pr.w, pr.d, pr.n, U);
    rows.push(pts.map(([x, z]) => new THREE.Vector3(x, pr.y, z + pr.z)));
    perims.push(P);
    centres.push(new THREE.Vector3(0, pr.y, pr.z));
  }
  const meridian = (col) => {
    const out = [0];
    for (let j = 1; j <= V; j++) out.push(out[j - 1] + rows[j][col].distanceTo(rows[j - 1][col]));
    return out;
  };
  const geo = finishTube(rowsToGeometry(rows, false), (j) => centres[j]);
  const sample = (u, v) => {
    const fi = clamp(u, 0, 1) * U;
    const fj = clamp(v, 0, 1) * V;
    const i0 = Math.min(Math.floor(fi), U - 1);
    const j0 = Math.min(Math.floor(fj), V - 1);
    const ti = fi - i0;
    const tj = fj - j0;
    const a = rows[j0][i0].clone().lerp(rows[j0][i0 + 1], ti);
    const b = rows[j0 + 1][i0].clone().lerp(rows[j0 + 1][i0 + 1], ti);
    return a.lerp(b, tj);
  };
  return { geo, rows, U, V, perims, merFront: meridian(U / 4), merBack: meridian((3 * U) / 4), sample };
}

function buildSleeve(side, long, fit) {
  const F = FITS[fit];
  const U = 56;
  const V = long ? 44 : 22;
  const a = ((long ? 66 : 52) * Math.PI) / 180;
  const S = new THREE.Vector3(side * 0.252 * F.chest, 0.476 * F.length, 0);
  const d = new THREE.Vector3(side * Math.cos(a), -Math.sin(a), 0);
  const n1 = new THREE.Vector3(0, 0, -1);
  const n2 = new THREE.Vector3().crossVectors(d, n1);
  const inside = 0.08;
  const L = long ? 0.58 * F.length : 0.25;
  const rows = [];
  const perims = [];
  const centres = [];
  for (let j = 0; j <= V; j++) {
    const t = j / V;
    const s = -inside + t * (inside + L);
    const r = long ? lerp(0.106, 0.047, ease(clamp(s / L, 0, 1))) : lerp(0.106, 0.084, clamp(s / L, 0, 1));
    const c = S.clone().addScaledVector(d, s);
    centres.push(c);
    perims.push(TAU * r * 0.96);
    const row = [];
    for (let i = 0; i <= U; i++) {
      const f = (i / U) * TAU;
      row.push(c.clone().addScaledVector(n1, r * 0.92 * Math.cos(f)).addScaledVector(n2, r * Math.sin(f)));
    }
    rows.push(row);
  }
  const geo = finishTube(rowsToGeometry(rows, true), (j) => centres[j]);
  return { geo, rows, perims, inside, total: inside + L, outerU: side > 0 ? 0.25 : 0.75, side };
}

function buildShorts(fit) {
  const F = FITS[fit];
  const U = 96;
  const V = 14;
  const rows = [];
  const centres = [];
  for (let j = 0; j <= V; j++) {
    const v = j / V;
    const y = lerp(0.02, -0.2, v);
    const { pts } = ringArc(lerp(0.244, 0.272, v) * F.hip, lerp(0.138, 0.168, v), 2.4, U);
    rows.push(pts.map(([x, z]) => new THREE.Vector3(x, y, z)));
    centres.push(new THREE.Vector3(0, y, 0));
  }
  const top = finishTube(rowsToGeometry(rows, true), (j) => centres[j]);
  const legs = {};
  for (const side of [1, -1]) {
    const LU = 64;
    const LV = 18;
    const ct = new THREE.Vector3(side * 0.128 * F.hip, -0.1, 0);
    const cb = new THREE.Vector3(side * 0.162 * F.hip, -0.43 * F.length, 0.012);
    const lrows = [];
    const lc = [];
    const perims = [];
    for (let j = 0; j <= LV; j++) {
      const t = j / LV;
      const c = ct.clone().lerp(cb, t);
      const rx = lerp(0.128, 0.134, t) * F.hip;
      const rz = lerp(0.156, 0.148, t);
      lc.push(c);
      perims.push(Math.PI * (3 * (rx + rz) - Math.sqrt((3 * rx + rz) * (rx + 3 * rz))));
      const row = [];
      for (let i = 0; i <= LU; i++) {
        const f = (i / LU) * TAU;
        row.push(new THREE.Vector3(c.x + side * rx * Math.cos(f), c.y, c.z - side * rz * Math.sin(f)));
      }
      lrows.push(row);
    }
    const geo = finishTube(rowsToGeometry(lrows, true), (j) => lc[j]);
    legs[side] = { geo, rows: lrows, perims, total: ct.distanceTo(cb), frontU: side > 0 ? 0.75 : 0.25 };
  }
  return { top, legs };
}

function tubeAlong(points, radius, closed) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  return new THREE.TubeGeometry(curve, Math.max(64, points.length * 2), radius, 10, closed);
}

function necklinePath(torso, neck) {
  const top = torso.rows[torso.V];
  if (neck !== 'vneck') return top.slice(0, -1).map((p) => p.clone());
  const vw = 0.12;
  const vBottom = vOfDown(torso, 'front', 0.13);
  const pts = [];
  const steps = 18;
  // around the back from the right edge of the V to the left edge
  for (let i = 0; i <= 120; i++) {
    let u = 0.25 + vw + (i / 120) * (1 - 2 * vw);
    if (u > 1) u -= 1;
    pts.push(torso.sample(u, 1));
  }
  for (let k = 1; k < steps; k++) {
    const t = k / steps;
    pts.push(torso.sample(lerp(0.25 - vw, 0.25, t), lerp(1, vBottom, t)));
  }
  pts.push(torso.sample(0.25, vBottom));
  for (let k = 1; k < steps; k++) {
    const t = k / steps;
    pts.push(torso.sample(lerp(0.25, 0.25 + vw, t), lerp(vBottom, 1, t)));
  }
  return pts;
}

function buildPoloCollar(torso) {
  const top = torso.rows[torso.V];
  const U = torso.U;
  const gap = 0.022;
  const rows = [[], [], []];
  const N = 120;
  for (let k = 0; k <= N; k++) {
    let u = 0.25 + gap + (k / N) * (1 - 2 * gap);
    if (u > 1) u -= 1;
    const p = torso.sample(u, 1);
    const o = new THREE.Vector3(p.x, 0, p.z - 0.014).normalize();
    rows[0].push(p.clone().addScaledVector(o, -0.004));
    rows[1].push(p.clone().add(new THREE.Vector3(0, 0.03, 0)).addScaledVector(o, 0.008));
    rows[2].push(p.clone().add(new THREE.Vector3(0, -0.012, 0)).addScaledVector(o, 0.058));
  }
  void top;
  void U;
  const { g } = rowsToGeometry(rows, false);
  g.computeVertexNormals();
  return g;
}

function vOfDown(torso, side, metres) {
  const mer = side === 'back' ? torso.merBack : torso.merFront;
  const tot = mer[torso.V];
  const target = clamp(tot - metres, 0, tot);
  let j = 0;
  while (j < torso.V - 1 && mer[j + 1] < target) j++;
  const f = (target - mer[j]) / (mer[j + 1] - mer[j] || 1);
  return clamp((j + f) / torso.V, 0, 1);
}

function vOfUp(torso, metres) {
  const mer = torso.merFront;
  const target = clamp(metres, 0, mer[torso.V]);
  let j = 0;
  while (j < torso.V - 1 && mer[j + 1] < target) j++;
  const f = (target - mer[j]) / (mer[j + 1] - mer[j] || 1);
  return clamp((j + f) / torso.V, 0, 1);
}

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

class Painter {
  constructor(hiRes) {
    const tw = hiRes ? 3072 : 2048;
    this.c = {
      torso: makeCanvas(tw, tw / 2),
      sleeve1: makeCanvas(1024, 512),
      sleeve_1: makeCanvas(1024, 512),
      shortsTop: makeCanvas(1024, 256),
      leg1: makeCanvas(1024, 512),
      leg_1: makeCanvas(1024, 512),
    };
  }

  paint(st, model, images) {
    this.st = st;
    this.model = model;
    this.images = images;
    this.paintTorso();
    for (const side of [1, -1]) this.paintSleeve(side);
    if (st.shorts) {
      this.paintShortsTop();
      for (const side of [1, -1]) this.paintLeg(side);
    }
  }

  /* --- torso helpers --- */
  tVals() {
    const T = this.model.torso;
    const cv = this.c.torso;
    return { T, W: cv.width, H: cv.height, ctx: cv.getContext('2d') };
  }

  perimAt(v) {
    const T = this.model.torso;
    const j = clamp(v * T.V, 0, T.V);
    const j0 = Math.min(Math.floor(j), T.V - 1);
    return lerp(T.perims[j0], T.perims[j0 + 1], j - j0);
  }

  dsdv(side, v) {
    const T = this.model.torso;
    const mer = side === 'back' ? T.merBack : T.merFront;
    const j = clamp(Math.floor(v * T.V), 0, T.V - 1);
    return Math.max((mer[j + 1] - mer[j]) * T.V, 1e-4);
  }

  // Physical (across, down) on the front or back -> canvas pixels.
  toTorsoPx(side, across, down) {
    const { T, W, H } = this.tVals();
    const v = vOfDown(T, side, down);
    const P = this.perimAt(v);
    const u = side === 'back' ? 0.75 - across / P : 0.25 + across / P;
    return [u * W, (1 - v) * H];
  }

  placeTorso(src, side, across, down, wM, hM, rot = 0) {
    const { T, W, H, ctx } = this.tVals();
    const v = vOfDown(T, side, down);
    const P = this.perimAt(v);
    const u = side === 'back' ? 0.75 - across / P : 0.25 + across / P;
    const pw = (wM / P) * W;
    const ph = (hM / this.dsdv(side, v)) * H;
    ctx.save();
    ctx.translate(u * W, (1 - v) * H);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(src, -pw / 2, -ph / 2, pw, ph);
    ctx.restore();
  }

  polyTorso(side, pts, fill) {
    const { ctx } = this.tVals();
    ctx.beginPath();
    pts.forEach(([a, d], i) => {
      const [x, y] = this.toTorsoPx(side, a, d);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  bandTorso(side, a0, d0, a1, d1, thick, fill) {
    const dx = a1 - a0;
    const dy = d1 - d0;
    const l = Math.hypot(dx, dy);
    const nx = (-dy / l) * (thick / 2);
    const ny = (dx / l) * (thick / 2);
    const pts = [];
    const N = 24;
    for (let i = 0; i <= N; i++) pts.push([lerp(a0, a1, i / N) + nx, lerp(d0, d1, i / N) + ny]);
    for (let i = N; i >= 0; i--) pts.push([lerp(a0, a1, i / N) - nx, lerp(d0, d1, i / N) - ny]);
    this.polyTorso(side, pts, fill);
  }

  paintTorso() {
    const st = this.st;
    const col = st.colors;
    const { T, W, H, ctx } = this.tVals();
    ctx.save();
    ctx.fillStyle = col.primary;
    ctx.fillRect(0, 0, W, H);
    const chestV = vOfDown(T, 'front', 0.25);
    const Pc = this.perimAt(chestV);
    const pxPerM = W / Pc;
    ctx.fillStyle = col.secondary;

    switch (st.pattern) {
      case 'stripes': {
        const sw = 0.07 * pxPerM;
        const c0 = 0.25 * W;
        for (let x = c0 - sw / 2 - Math.ceil(c0 / (2 * sw)) * 2 * sw; x < W; x += 2 * sw) ctx.fillRect(x, 0, sw, H);
        break;
      }
      case 'pinstripe': {
        const gap = 0.032 * pxPerM;
        const lw = Math.max(2, 0.004 * pxPerM);
        for (let x = (0.25 * W) % gap; x < W; x += gap) ctx.fillRect(x - lw / 2, 0, lw, H);
        break;
      }
      case 'hoops': {
        const hh = 0.075;
        const tot = T.merFront[T.V];
        for (let m = 0.035; m < tot; m += 2 * hh) {
          const y1 = (1 - vOfUp(T, m)) * H;
          const y2 = (1 - vOfUp(T, m + hh)) * H;
          ctx.fillRect(0, y2, W, y1 - y2);
        }
        break;
      }
      case 'halves':
        ctx.fillRect(0, 0, W * 0.25, H);
        ctx.fillRect(W * 0.75, 0, W * 0.25, H);
        break;
      case 'sash':
        this.bandTorso('front', -0.2, 0.0, 0.26, 0.72, 0.13, col.secondary);
        this.bandTorso('back', 0.2, 0.0, -0.26, 0.72, 0.13, col.secondary);
        break;
      case 'chevron':
        this.polyTorso('front', [[-0.32, 0.1], [0, 0.3], [0.32, 0.1], [0.32, 0.18], [0, 0.38], [-0.32, 0.18]], col.secondary);
        break;
      case 'sides': {
        const hw = 0.06 * pxPerM;
        ctx.fillRect(0, 0, hw, H);
        ctx.fillRect(W - hw, 0, hw, H);
        ctx.fillRect(W / 2 - hw, 0, hw * 2, H);
        ctx.fillStyle = col.accent;
        const lw = Math.max(2, 0.006 * pxPerM);
        for (const x of [hw, W - hw, W / 2 - hw, W / 2 + hw]) ctx.fillRect(x - lw / 2, 0, lw, H);
        break;
      }
      case 'shoulders': {
        const yF = this.toTorsoPx('front', 0, 0.15)[1];
        ctx.fillRect(0, 0, W, yF);
        ctx.fillStyle = col.accent;
        ctx.fillRect(0, yF - Math.max(3, 0.006 * pxPerM), W, Math.max(3, 0.006 * pxPerM));
        break;
      }
      case 'fade': {
        const g = ctx.createLinearGradient(0, H, 0, H * 0.3);
        g.addColorStop(0, col.secondary);
        g.addColorStop(1, col.secondary + '00');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        break;
      }
      default:
        break;
    }

    this.paintTonal(ctx, W, H, pxPerM, col.primary);

    if (st.neck === 'vneck') {
      const vw = 0.12;
      const vB = vOfDown(T, 'front', 0.13);
      ctx.beginPath();
      ctx.moveTo((0.25 - vw) * W, 0);
      ctx.lineTo(0.25 * W, (1 - vB) * H);
      ctx.lineTo((0.25 + vw) * W, 0);
      ctx.closePath();
      ctx.fillStyle = shade(col.accent, -0.12);
      ctx.fill();
    }
    if (st.neck === 'polo') {
      const pw = 0.034;
      this.polyTorso('front', [[-pw / 2, 0], [pw / 2, 0], [pw / 2, 0.13], [-pw / 2, 0.13]], shade(col.primary, luminance(col.primary) > 0.5 ? -0.08 : 0.1));
      ctx.strokeStyle = col.accent;
      ctx.lineWidth = Math.max(2, 0.003 * pxPerM);
      const [x0, y0] = this.toTorsoPx('front', -pw / 2, 0);
      const [x1, y1] = this.toTorsoPx('front', pw / 2, 0.13);
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      ctx.fillStyle = col.accent;
      for (const d of [0.045, 0.095]) {
        const [bx, by] = this.toTorsoPx('front', 0, d);
        ctx.beginPath();
        ctx.ellipse(bx, by, 0.006 * pxPerM, 0.006 * pxPerM * 0.8, 0, 0, TAU);
        ctx.fill();
      }
    }

    // Graphics
    for (const layer of st.layers) {
      const z = ZONES[layer.zone];
      const img = this.images.get(layer.id);
      if (!z || z.piece !== 'torso' || !img) continue;
      const [wM, hM] = layerSize(layer, img);
      this.placeTorso(img, z.side, z.across + layer.dx / 100, z.down + layer.dy / 100, wM, hM);
    }

    // Names and numbers
    const tx = st.text;
    const player = st.preview;
    if (tx.backName && player.name) {
      const c = textCanvas(player.name.toUpperCase(), tx.font, col.text, tx.outline ? col.textOutline : null);
      const hM = 0.058;
      const wM = Math.min((hM * c.width) / c.height, 0.3);
      this.placeTorso(c, 'back', 0, 0.12, wM, hM);
    }
    if (tx.backNumber && player.number !== '') {
      const c = textCanvas(String(player.number), tx.font, col.text, tx.outline ? col.textOutline : null);
      const hM = 0.22;
      const wM = Math.min((hM * c.width) / c.height, 0.34);
      this.placeTorso(c, 'back', 0, 0.31, wM, hM);
    }
    if (tx.frontNumber !== 'none' && player.number !== '') {
      const c = textCanvas(String(player.number), tx.font, col.text, tx.outline ? col.textOutline : null);
      const hM = 0.085;
      const wM = (hM * c.width) / c.height;
      const across = tx.frontNumber === 'centre' ? 0 : -0.095;
      this.placeTorso(c, 'front', across, 0.16, wM, hM);
    }
    ctx.restore();
  }

  paintTonal(ctx, W, H, pxPerM, base) {
    const kind = this.st.tonal;
    if (kind === 'none') return;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = luminance(base) > 0.55 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.07)';
    ctx.fillStyle = ctx.strokeStyle;
    if (kind === 'hex') {
      const r = 0.03 * pxPerM;
      ctx.lineWidth = Math.max(2, 0.004 * pxPerM);
      const h = Math.sqrt(3) * r;
      for (let y = 0, row = 0; y < H + h; y += h / 2, row++) {
        for (let x = row % 2 ? 1.5 * r : 0; x < W + 3 * r; x += 3 * r) {
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * TAU;
            ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
    } else if (kind === 'speed') {
      const gap = 0.02 * pxPerM;
      ctx.lineWidth = Math.max(2, 0.006 * pxPerM);
      for (let x = -H; x < W; x += gap) {
        ctx.beginPath();
        ctx.moveTo(x, H);
        ctx.lineTo(x + H * 0.6, 0);
        ctx.stroke();
      }
    } else if (kind === 'dots') {
      const gap = 0.018 * pxPerM;
      for (let y = 0; y < H; y += gap) {
        const r = gap * 0.42 * (y / H);
        if (r < 0.6) continue;
        for (let x = 0; x < W; x += gap) {
          ctx.beginPath();
          ctx.arc(x + ((y / gap) % 2) * gap * 0.5, y, r, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  paintSleeve(side) {
    const st = this.st;
    const col = st.colors;
    const S = this.model.sleeves[side];
    const cv = this.c['sleeve' + (side > 0 ? '1' : '_1')];
    const ctx = cv.getContext('2d');
    const W = cv.width;
    const H = cv.height;
    ctx.fillStyle = col.sleeve;
    ctx.fillRect(0, 0, W, H);
    const tOf = (m) => (S.inside + m) / S.total;
    const pAt = (t) => {
      const j = clamp(t * (S.perims.length - 1), 0, S.perims.length - 1);
      return S.perims[Math.round(j)];
    };
    if (st.pattern === 'hoops' || st.pattern === 'shoulders') {
      // carry the secondary colour onto the sleeves for these patterns
      ctx.fillStyle = col.secondary;
      if (st.pattern === 'shoulders') ctx.fillRect(0, 0, W, tOf(0.06) * H);
    }
    // cuff band
    ctx.fillStyle = col.accent;
    const cuff = 0.016 / S.total;
    ctx.fillRect(0, (1 - cuff * 2.6) * H, W, cuff * H);
    for (const layer of st.layers) {
      const z = ZONES[layer.zone];
      const img = this.images.get(layer.id);
      if (!z || z.piece !== 'sleeve' || z.side !== side || !img) continue;
      const [wM, hM] = layerSize(layer, img);
      const t = tOf(z.along + layer.dy / 100);
      const P = pAt(t);
      // u runs against the viewer's left-right on the sleeve, so mirror the artwork
      const u = S.outerU - layer.dx / 100 / P;
      const pw = (wM / P) * W;
      const ph = (hM / S.total) * H;
      ctx.save();
      ctx.translate(u * W, t * H);
      ctx.scale(-1, 1);
      ctx.drawImage(img, -pw / 2, -ph / 2, pw, ph);
      ctx.restore();
    }
  }

  paintShortsTop() {
    const col = this.st.colors;
    const cv = this.c.shortsTop;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = col.shorts;
    ctx.fillRect(0, 0, cv.width, cv.height);
    // waistband
    ctx.fillStyle = shade(col.shorts, luminance(col.shorts) > 0.5 ? -0.12 : 0.12);
    ctx.fillRect(0, 0, cv.width, cv.height * 0.12);
    // side stripes at u = 0 and 0.5
    ctx.fillStyle = col.accent;
    const sw = cv.width * 0.012;
    ctx.fillRect(0, 0, sw, cv.height);
    ctx.fillRect(cv.width - sw, 0, sw, cv.height);
    ctx.fillRect(cv.width / 2 - sw, 0, sw * 2, cv.height);
  }

  paintLeg(side) {
    const st = this.st;
    const col = st.colors;
    const Lg = this.model.shorts.legs[side];
    const cv = this.c['leg' + (side > 0 ? '1' : '_1')];
    const ctx = cv.getContext('2d');
    const W = cv.width;
    const H = cv.height;
    ctx.fillStyle = col.shorts;
    ctx.fillRect(0, 0, W, H);
    const P = Lg.perims[Math.floor(Lg.perims.length / 2)];
    const sw = (0.024 / P) * W;
    ctx.fillStyle = col.accent;
    ctx.fillRect(0, 0, sw / 2, H);
    ctx.fillRect(W - sw / 2, 0, sw / 2, H);
    ctx.fillRect(0, H * 0.94, W, H * 0.025);
    const place = (img, along, across, wM, hM) => {
      const t = clamp(along / Lg.total, 0, 1);
      const u = Lg.frontU + across / P;
      const pw = (wM / P) * W;
      const ph = (hM / Lg.total) * H;
      ctx.drawImage(img, u * W - pw / 2, t * H - ph / 2, pw, ph);
    };
    for (const layer of st.layers) {
      const z = ZONES[layer.zone];
      const img = this.images.get(layer.id);
      if (!z || z.piece !== 'leg' || z.side !== side || !img) continue;
      const [wM, hM] = layerSize(layer, img);
      place(img, z.along + layer.dy / 100, layer.dx / 100, wM, hM);
    }
    const tx = st.text;
    if (tx.shortsNumber && side === 1 && st.preview.number !== '') {
      const c = textCanvas(String(st.preview.number), tx.font, col.text, tx.outline ? col.textOutline : null);
      const hM = 0.075;
      place(c, 0.21, 0.02, (hM * c.width) / c.height, hM);
    }
  }
}

function layerSize(layer, img) {
  const s = layer.size / 100;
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
  const hgt = (x, y) => {
    const cell = 8;
    const fx = ((x % cell) + cell) % cell - cell / 2;
    const fy = ((y % cell) + cell) % cell - cell / 2;
    const r = Math.hypot(fx, fy);
    return r < 2.6 ? -Math.cos((r / 2.6) * (Math.PI / 2)) : 0;
  };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = hgt(x + 1, y) - hgt(x - 1, y);
      const dy = hgt(x, y + 1) - hgt(x, y - 1);
      const nx = -dx * 0.9;
      const ny = -dy * 0.9;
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
  g.addColorStop(0, 'rgba(0,0,0,0.42)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.12)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return c;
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
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.05, 20);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x5a5f6a, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(1.4, 2.2, 2.6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.7);
    fill.position.set(-2.2, 0.6, 1.4);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 1.3);
    rim.position.set(-0.6, 1.6, -2.6);
    scene.add(rim);
    const back = new THREE.DirectionalLight(0xffffff, 0.8);
    back.position.set(1.2, 0.8, -2.2);
    scene.add(back);

    this.pivot = new THREE.Group();
    scene.add(this.pivot);
    this.rotY = 0;
    this.rotX = 0.05;
    this.targetY = null;
    this.velY = 0;
    this.zoom = 1;
    this.center = new THREE.Vector3(0, 0.2, 0);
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
    if (this.model) this.pivot.remove(this.model);
    this.model = group;
    this.pivot.add(group);
    const box = new THREE.Box3().setFromObject(group);
    box.getCenter(this.center);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    this.size = Math.max(sz.y, sz.x * 0.8);
    this.shadow.position.set(0, box.min.y - 0.02, 0);
    this.shadow.scale.set(sz.x * 1.5, sz.z * 3.2, 1);
    this.frame();
    this.request();
  }

  frame() {
    const cam = this.camera;
    const dist = ((this.size / 2) / Math.tan((cam.fov * Math.PI) / 360)) * 1.28 / this.zoom;
    const portrait = cam.aspect < 0.85 ? 1 / Math.max(cam.aspect / 0.85, 0.55) : 1;
    cam.position.set(0, this.center.y + 0.08, Math.min(dist * portrait, 9));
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
      this.velY = (dx * 0.009) / Math.max(now - drag.t, 8) * 16;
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
        if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 40 && !this.host.matches(':hover')) return;
        e.preventDefault();
        this.setZoom(this.zoom * (e.deltaY > 0 ? 0.92 : 1.08));
      },
      { passive: false }
    );
  }

  setZoom(z) {
    this.zoom = clamp(z, 0.8, 2.6);
    this.frame();
    this.request();
  }

  view(angle) {
    // shortest path to the requested angle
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
      this.rotX += (0.05 - this.rotX) * 0.16;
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

  // Render the model from a given angle into a new 2D canvas.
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
    this.pivot.rotation.set(0.03, angle, 0);
    this.shadow.visible = true;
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
  constructor(viewer, painter) {
    this.viewer = viewer;
    this.painter = painter;
    const aniso = viewer.renderer.capabilities.getMaxAnisotropy();
    const normal = new THREE.CanvasTexture(fabricNormalMap());
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    this.normalBase = normal;
    this.tex = {};
    this.mats = {};
    for (const [k, c] of Object.entries(painter.c)) {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = aniso;
      this.tex[k] = t;
      const n = normal.clone();
      n.needsUpdate = true;
      const rep = k === 'torso' ? [26, 11] : k === 'shortsTop' ? [14, 3] : [9, 6];
      n.repeat.set(rep[0], rep[1]);
      this.mats[k] = new THREE.MeshStandardMaterial({
        map: t,
        normalMap: n,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.78,
        metalness: 0,
        side: THREE.DoubleSide,
      });
    }
    this.trimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide });
    this.shortsTrimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    this.key = '';
  }

  build(st) {
    const key = [st.sleeve, st.neck, st.fit, st.shorts].join('|');
    if (key === this.key) return false;
    this.key = key;
    if (this.group) {
      this.group.traverse((o) => o.geometry && o.geometry.dispose());
    }
    const group = new THREE.Group();
    const torso = buildTorso(st.fit);
    this.torso = torso;
    group.add(new THREE.Mesh(torso.geo, this.mats.torso));
    this.sleeves = {};
    for (const side of [1, -1]) {
      const s = buildSleeve(side, st.sleeve === 'long', st.fit);
      this.sleeves[side] = s;
      group.add(new THREE.Mesh(s.geo, this.mats['sleeve' + (side > 0 ? '1' : '_1')]));
      const end = s.rows[s.rows.length - 1].slice(0, -1);
      group.add(new THREE.Mesh(tubeAlong(end, 0.007, true), this.trimMat));
    }
    const neckPts = necklinePath(torso, st.neck);
    group.add(new THREE.Mesh(tubeAlong(neckPts, st.neck === 'polo' ? 0.01 : 0.014, true), this.trimMat));
    if (st.neck === 'polo') group.add(new THREE.Mesh(buildPoloCollar(torso), this.trimMat));
    this.shorts = null;
    if (st.shorts) {
      const sh = buildShorts(st.fit);
      this.shorts = sh;
      group.add(new THREE.Mesh(sh.top, this.mats.shortsTop));
      for (const side of [1, -1]) {
        const L = sh.legs[side];
        group.add(new THREE.Mesh(L.geo, this.mats['leg' + (side > 0 ? '1' : '_1')]));
        const end = L.rows[L.rows.length - 1].slice(0, -1);
        group.add(new THREE.Mesh(tubeAlong(end, 0.006, true), this.shortsTrimMat));
      }
    }
    this.group = group;
    this.viewer.setModel(group);
    return true;
  }

  paint(st, images) {
    this.painter.paint(st, this, images);
    for (const t of Object.values(this.tex)) t.needsUpdate = true;
    this.trimMat.color.set(st.colors.accent);
    this.shortsTrimMat.color.set(st.colors.accent);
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
function prepareImage(img, knockout) {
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

function patternPreview(id, a, b, c) {
  switch (id) {
    case 'stripes':
      return `repeating-linear-gradient(90deg, ${a} 0 8px, ${b} 8px 16px)`;
    case 'pinstripe':
      return `repeating-linear-gradient(90deg, ${a} 0 6px, ${b} 6px 7px)`;
    case 'hoops':
      return `repeating-linear-gradient(0deg, ${a} 0 8px, ${b} 8px 16px)`;
    case 'halves':
      return `linear-gradient(90deg, ${b} 50%, ${a} 50%)`;
    case 'sash':
      return `linear-gradient(55deg, ${a} 38%, ${b} 38% 62%, ${a} 62%)`;
    case 'chevron':
      return `linear-gradient(${a},${a}) 0 0/100% 100%, conic-gradient(from 135deg at 50% 58%, ${b} 0 90deg, ${a} 90deg)`;
    case 'sides':
      return `linear-gradient(90deg, ${b} 0 18%, ${c} 18% 21%, ${a} 21% 79%, ${c} 79% 82%, ${b} 82%)`;
    case 'shoulders':
      return `linear-gradient(180deg, ${b} 0 30%, ${c} 30% 34%, ${a} 34%)`;
    case 'fade':
      return `linear-gradient(0deg, ${b}, ${a} 80%)`;
    default:
      return a;
  }
}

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
      sleeve: 'short',
      neck: 'crew',
      fit: 'men',
      shorts: !!this.cfg.shortsDefault,
      pattern: 'stripes',
      tonal: 'none',
      colors: {
        primary: d.primary || '#0E1B4D',
        secondary: d.secondary || '#FFD100',
        accent: d.accent || '#FFFFFF',
        sleeve: d.primary || '#0E1B4D',
        shorts: d.primary || '#0E1B4D',
        text: d.accent || '#FFFFFF',
        textOutline: d.primary || '#0E1B4D',
      },
      layers: [
        { id: uid(), label: 'Team logo', zone: 'chest-left', size: 8.5, dx: 0, dy: 0, knockout: false },
        { id: uid(), label: 'Main sponsor', zone: 'front-main', size: 24, dx: 0, dy: 0, knockout: false },
      ],
      text: { font: 'oswald', backName: true, backNumber: true, frontNumber: 'chest-right', shortsNumber: true, outline: true },
      preview: { name: 'Player', number: '10' },
      roster: [{ id: uid(), name: '', number: '', size: 'M' }],
      notes: '',
    };
  }

  async init() {
    const url = this.root.dataset.threeUrl;
    THREE = await import(new URL(url, document.baseURI).href);
    this.renderShell();
    const hiRes = (window.devicePixelRatio || 1) > 1 && !/Mobi|Android/i.test(navigator.userAgent);
    this.painter = new Painter(hiRes);
    this.viewer = new Viewer(this.stage);
    this.model = new KitModel(this.viewer, this.painter);
    await this.restore();
    this.renderPanel();
    this.update(true);
    this.root.classList.add('is-ready');
    const fonts = FONTS.map((f) => `${f.weight} 64px ${f.family}`);
    if (document.fonts) {
      Promise.all(fonts.map((f) => document.fonts.load(f).catch(() => null))).then(() => this.update());
    }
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

  update() {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => {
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
      this.state = Object.assign(this.defaultState(), state);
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
    this.images.set(layer.id, prepareImage(img, layer.knockout));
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
    const kitVal = this.state.shorts ? 'Jersey + Shorts' : 'Jersey';
    return (
      vs.find((v) => want(v, fitI, FIT_LABEL[this.state.fit]) && want(v, sizeI, size) && want(v, kitI, kitVal)) ||
      vs.find((v) => want(v, fitI, FIT_LABEL[this.state.fit]) && want(v, kitI, kitVal)) ||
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
      h('span', { class: 'fkd-summary__line', text: `${SLEEVE_LABEL[this.state.sleeve]} · ${NECK_LABEL[this.state.neck]} · ${FIT_LABEL[this.state.fit]}${this.state.shorts ? ' · with shorts' : ''}` }),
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
            class: 'fkd-tile' + (o.id === current ? ' is-active' : ''),
            onclick: () => onPick(o.id),
          },
          o.icon ? h('span', { class: 'fkd-tile__icon', html: o.icon }) : null,
          o.swatch ? h('span', { class: 'fkd-tile__swatch', style: { background: o.swatch } }) : null,
          o.sample ? h('span', { class: 'fkd-tile__sample', style: o.sampleStyle, text: o.sample }) : null,
          h('span', { class: 'fkd-tile__label', text: o.label })
        )
      )
    );
  }

  panel_style() {
    const st = this.state;
    const sleeves = [
      { id: 'short', label: 'Short sleeve', icon: ICONS.short },
      { id: 'long', label: 'Long sleeve', icon: ICONS.long },
    ].filter((o) => o.id === 'short' || this.cfg.allowLong !== false);
    return h(
      'div',
      { class: 'fkd-pane' },
      this.field('1. Pick your silhouette', this.tiles('Sleeves', sleeves, st.sleeve, (v) => this.set('sleeve', v, { rerender: true }), 'fkd-tiles--icons')),
      this.field(
        '2. Pick a neck shape',
        this.tiles(
          'Neck',
          [
            { id: 'crew', label: 'Crew neck', icon: ICONS.crew },
            { id: 'vneck', label: 'V-neck', icon: ICONS.vneck },
            { id: 'polo', label: 'Polo collar', icon: ICONS.polo },
          ],
          st.neck,
          (v) => this.set('neck', v, { rerender: true }),
          'fkd-tiles--icons'
        )
      ),
      this.field(
        '3. Choose the fit',
        this.tiles(
          'Fit',
          Object.entries(FIT_LABEL).map(([id, label]) => ({ id, label })),
          st.fit,
          (v) => this.set('fit', v, { rerender: true }),
          'fkd-tiles--compact'
        )
      ),
      this.cfg.allowShorts !== false
        ? this.field(
            '4. Kit',
            this.tiles(
              'Kit',
              [
                { id: 'no', label: 'Jersey only' },
                { id: 'yes', label: 'Jersey + shorts' },
              ],
              st.shorts ? 'yes' : 'no',
              (v) => this.set('shorts', v === 'yes', { rerender: true }),
              'fkd-tiles--compact'
            )
          )
        : null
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

  panel_colours() {
    const st = this.state;
    const c = st.colors;
    return h(
      'div',
      { class: 'fkd-pane' },
      this.field(
        'Pattern',
        this.tiles(
          'Pattern',
          PATTERNS.map((p) => ({ ...p, swatch: patternPreview(p.id, c.primary, c.secondary, c.accent) })),
          st.pattern,
          (v) => this.set('pattern', v, { rerender: true }),
          'fkd-tiles--patterns'
        )
      ),
      this.colourRow('Main colour', 'primary'),
      this.colourRow('Pattern colour', 'secondary'),
      this.colourRow('Trim (collar, cuffs, piping)', 'accent'),
      this.colourRow('Sleeves', 'sleeve'),
      st.shorts ? this.colourRow('Shorts', 'shorts') : null,
      this.field(
        'Tonal print',
        this.tiles('Tonal print', TONALS, st.tonal, (v) => this.set('tonal', v, { rerender: true }), 'fkd-tiles--compact')
      )
    );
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
      list,
      st.layers.length < 10
        ? h(
            'button',
            {
              type: 'button',
              class: 'fkd-btn fkd-btn--outline fkd-btn--block',
              onclick: () => {
                const used = new Set(st.layers.map((l) => l.zone));
                const zone = Object.keys(ZONES).find((z) => !used.has(z) && (st.shorts || ZONES[z].piece !== 'leg')) || 'back-lower';
                st.layers.push({ id: uid(), label: 'Graphic ' + (st.layers.length + 1), zone, size: ZONES[zone].size * 100, dx: 0, dy: 0, knockout: false });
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
          this.viewer.view(z && (z.side === 'back' || (z.piece === 'sleeve' && false)) ? Math.PI : z && z.piece === 'sleeve' ? (z.side > 0 ? -Math.PI / 2 : Math.PI / 2) : 0);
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
      .filter(([, zz]) => st.shorts || zz.piece !== 'leg')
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
    const maxSize = Math.round((z ? z.max : 0.3) * 100);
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
                layer.size = Math.round(nz.size * 1000) / 10;
                layer.dx = 0;
                layer.dy = 0;
                this.renderPanel();
                this.update();
                this.viewer.view(nz.side === 'back' ? Math.PI : nz.piece === 'sleeve' ? (nz.side > 0 ? -Math.PI / 2 : Math.PI / 2) : 0);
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
            if (src) this.images.set(layer.id, prepareImage(src, layer.knockout));
            this.update();
          },
        }),
        h('span', { text: 'Remove white background' })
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
          (v) => this.set('text.font', v, { rerender: true }),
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
        st.shorts ? check('Number on shorts', 'shortsNumber') : null,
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
    const c = st.colors;
    const pat = PATTERNS.find((p) => p.id === st.pattern);
    return {
      Style: `${SLEEVE_LABEL[st.sleeve]}, ${NECK_LABEL[st.neck]}, ${FIT_LABEL[st.fit]}${st.shorts ? ', with shorts' : ''}`,
      Colours: `${pat ? pat.label : st.pattern} · main ${c.primary} · pattern ${c.secondary} · trim ${c.accent} · sleeves ${c.sleeve}${st.shorts ? ` · shorts ${c.shorts}` : ''}${st.tonal !== 'none' ? ` · tonal ${st.tonal}` : ''}`,
      Lettering: `${fontById(st.text.font).label} font · ${c.text}${st.text.outline ? ` outline ${c.textOutline}` : ''} · ${[
        st.text.backName && 'name on back',
        st.text.backNumber && 'number on back',
        st.text.frontNumber !== 'none' && `front number (${st.text.frontNumber === 'centre' ? 'centre' : 'right chest'})`,
        st.shorts && st.text.shortsNumber && 'number on shorts',
      ]
        .filter(Boolean)
        .join(', ')}`,
      Graphics: st.layers
        .filter((l) => this.images.has(l.id))
        .map((l) => `${l.label}: ${ZONES[l.zone].label}, ${l.size} cm${l.dx || l.dy ? ` (offset ${l.dx}/${l.dy} cm)` : ''}`)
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
        sleeve: st.sleeve,
        neck: st.neck,
        fit: st.fit,
        shorts: st.shorts,
        pattern: st.pattern,
        tonal: st.tonal,
        colors: st.colors,
        text: st.text,
        layers: st.layers.map(({ label, zone, size, dx, dy, knockout }) => ({ label, zone, size, dx, dy, knockout })),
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

export { KitDesigner, ZONES, PATTERNS };
