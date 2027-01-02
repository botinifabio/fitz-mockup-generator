/*
 * Fitz T-shirt Designer
 * A 3D printed T-shirt customiser for Shopify product pages.
 * Customers pick a shirt colour, upload artwork for the chest, back and
 * sleeves, remove its background, change its colours, add text, then order
 * any mix of sizes. The price follows where the design prints.
 *
 * The 3D shirt and viewer come from the kit designer's source.
 */

import {
  THREE, loadThree, Kit, Viewer, loadKitData, drawDecal, layerSize, fabricNormalMap,
  FONTS as KIT_FONTS, ICONS, makeCanvas, luminance, loadImage, fileToDataURL, dataURLToFile, formatMoney, h, clamp, uid,
} from './fitz-kit-designer.js';
import { detectBackground, removeBackground, mainColours, swapColours, oneColour, hexToRgb } from './artwork.js';

const VIEW_SIZE = 0.643; // height of the men's 3D shirt in metres, used to frame every style
const ATLAS = 2048; // matches the kit model's texture size
const STORAGE_KEY = 'fitz-tee-designer:v1';
const REQUEST_KEY = 'fitz-tee-designer:request'; // finished designs and contact details, until the request is sent

// Print areas in centimetres on the adult shirt. across: + is towards the
// wearer's left. down: from the neckline to the middle of the print.
const AREAS = {
  'chest-left': { label: 'Left chest', face: 'front', across: 9.5, down: 14, size: 9, max: 12 },
  'chest-right': { label: 'Right chest', face: 'front', across: -9.5, down: 14, size: 9, max: 12 },
  front: { label: 'Across the chest', face: 'front', across: 0, down: 23, size: 28, max: 34 },
  back: { label: 'Across the back', face: 'back', across: 0, down: 22, size: 28, max: 34 },
  'sleeve-left': { label: 'Left sleeve', face: 'sleeve-left', side: 1, size: 7, max: 10 },
  'sleeve-right': { label: 'Right sleeve', face: 'sleeve-right', side: -1, size: 7, max: 10 },
};
const AREA_IDS = Object.keys(AREAS);

const SHIRT_COLOURS = [['White', '#FFFFFF'], ['Black', '#16171A']]; // used if the section has no list

// Values of the product's Print option: sides printed, then sleeves printed.
const PRINT_OPTION = {
  '1/0': 'Front or back', '2/0': 'Front and back',
  '1/1': 'Front or back + 1 sleeve', '2/1': 'Front and back + 1 sleeve',
  '1/2': 'Front or back + 2 sleeves', '2/2': 'Front and back + 2 sleeves',
};

// Print resolution in dots per inch: below LOW looks blurry, below GOOD soft.
const DPI_LOW = 100;
const DPI_GOOD = 150;

const INKS = [
  ['Black', '#111214'], ['White', '#FFFFFF'], ['Fitz yellow', '#FFD100'], ['Gold', '#C9A227'], ['Orange', '#F26B1D'],
  ['Red', '#D7192D'], ['Maroon', '#6E1423'], ['Pink', '#E8559A'], ['Purple', '#5B2C8F'], ['Navy', '#0E1B4D'],
  ['Royal', '#1D4ED8'], ['Sky', '#5AB4E5'], ['Teal', '#0F8B8D'], ['Green', '#1E7B34'], ['Lime', '#9BD13B'],
  ['Silver', '#C8CCD2'], ['Grey', '#8C939D'],
];

// Everyday lettering first, then the kit designer's sports fonts.
const FONTS = [
  { id: 'montserrat', label: 'Montserrat', g: 'Montserrat:wght@800', family: '"Montserrat", Arial, sans-serif', weight: 800 },
  { id: 'poppins', label: 'Poppins', g: 'Poppins:wght@600', family: '"Poppins", Arial, sans-serif', weight: 600 },
  { id: 'pacifico', label: 'Pacifico', g: 'Pacifico', family: '"Pacifico", cursive', weight: 400 },
  { id: 'lobster', label: 'Lobster', g: 'Lobster', family: '"Lobster", cursive', weight: 400 },
  { id: 'marker', label: 'Marker', g: 'Permanent+Marker', family: '"Permanent Marker", cursive', weight: 400 },
  { id: 'playfair', label: 'Playfair', g: 'Playfair+Display:wght@800', family: '"Playfair Display", Georgia, serif', weight: 800 },
  ...KIT_FONTS,
];
const FONTS_CSS = 'https://fonts.googleapis.com/css2?' + FONTS.map((f) => 'family=' + f.g).join('&') + '&display=swap';
const fontById = (id) => FONTS.find((f) => f.id === id) || FONTS[0];

const STEPS = [
  { id: 'style', label: 'Style' },
  { id: 'images', label: 'Images' },
  { id: 'text', label: 'Text' },
  { id: 'order', label: 'Check order' },
];

const num = (n) => String(Math.round(n * 10) / 10);
const sameInk = (a, b) => {
  const p = hexToRgb(a);
  const q = hexToRgb(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 60;
};

/* ------------------------------------------------------------------ */
/* Canvases                                                            */
/* ------------------------------------------------------------------ */

// crop: { x, y, w, h } as fractions of the image, or null for all of it
function drawScaled(img, max, svgMin = 0, crop = null) {
  const k = crop || { x: 0, y: 0, w: 1, h: 1 };
  const fullW = img.naturalWidth || img.width || 800;
  const fullH = img.naturalHeight || img.height || 800;
  let w = fullW * k.w;
  let hh = fullH * k.h;
  const big = Math.max(w, hh);
  const s = big > max ? max / big : big < svgMin ? svgMin / big : 1;
  w = Math.max(1, Math.round(w * s));
  hh = Math.max(1, Math.round(hh * s));
  const c = makeCanvas(w, hh);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  // draw the whole image larger than the canvas; the canvas edge does the cropping
  ctx.drawImage(img, (-k.x * w) / k.w, (-k.y * hh) / k.h, w / k.w, hh / k.h);
  return c;
}

function backgroundOf(img, crop) {
  const look = (k) => {
    const small = drawScaled(img, 400, 0, k);
    return detectBackground(small.getContext('2d').getImageData(0, 0, small.width, small.height).data, small.width, small.height);
  };
  const bg = look(crop);
  if (crop && bg.colour && !bg.uniform) {
    // a crop that cuts through the artwork can still sit on the same plain background
    const whole = look(null);
    if (whole.uniform && Math.hypot(...bg.colour.map((v, i) => v - whole.colour[i])) < 40) bg.uniform = true;
  }
  return bg;
}

// Crop fully transparent margins so the size in centimetres is the artwork's.
function trim(c) {
  const { width: w, height: hh } = c;
  const d = c.getContext('2d').getImageData(0, 0, w, hh).data;
  let x0 = w, y0 = hh, x1 = -1, y1 = -1;
  for (let y = 0; y < hh; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] < 10) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0 || (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === hh - 1)) return c;
  const out = makeCanvas(x1 - x0 + 1, y1 - y0 + 1);
  out.getContext('2d').drawImage(c, -x0, -y0);
  return out;
}

// Text as artwork. Returns the canvas and how many pixels one capital is tall.
function textArt(t) {
  const f = fontById(t.font);
  const px = 200;
  const font = `${f.weight} ${px}px ${f.family}`;
  let ctx = makeCanvas(8, 8).getContext('2d');
  ctx.font = font;
  const cap = ctx.measureText('H').actualBoundingBoxAscent || px * 0.7;
  const lines = t.text.replace(/\s+$/, '').split('\n');
  const lead = cap * 1.45;
  const pad = px * 0.5;
  const widths = lines.map((l) => ctx.measureText(l).width);
  const c = makeCanvas(Math.ceil(Math.max(...widths, 1) + pad * 2), Math.ceil(cap + lead * (lines.length - 1) + pad * 2));
  ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  lines.forEach((l, i) => {
    const y = pad + cap + lead * i;
    if (t.outline) {
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = cap * 0.16;
      ctx.strokeText(l, c.width / 2, y);
    }
    ctx.fillStyle = t.colour;
    ctx.fillText(l, c.width / 2, y);
  });
  return { canvas: trim(c), cap };
}

/* ------------------------------------------------------------------ */
/* 3D shirt                                                            */
/* ------------------------------------------------------------------ */

const ease = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const bump = (v, mid, wide) => Math.exp(-(((v - mid) / wide) ** 2));

// Reshapes the men's shirt into a women's one (centimetres): narrower
// shoulders, a light waist, shorter body and sleeves, room at the bust and a
// slightly lower neckline. It depends on position only, so seams stay closed.
function womensShape([x, y, z]) {
  const side = Math.sign(x);
  const top = 151;
  // neckline, front only
  let ny = y - 1.8 * Math.exp(-(x * x) / 70) * ease(137, 149, y) * ease(-7, 0, z);
  const front = ease(-4, 5, z);
  // bust: two broad, merged curves; the fabric then hangs almost straight down
  const across = Math.max(bump(Math.abs(x), 7, 6.5), 0.86 * bump(x, 0, 7));
  const drop = y > 130 ? bump(y, 130, 7.5) : 0.35 + 0.65 * bump(y, 130, 11);
  let nz = -2 + (z + 2) * 0.93 + 2 * front * across * drop * ease(94, 112, y);
  let nx = x * (0.9 - 0.045 * bump(y, 115, 11) + 0.035 * ease(108, 94, y));
  ny = ny < top ? top - (top - ny) * 0.89 : ny;
  ny += 4.5 * ease(127, 95, ny); // take length out below the chest prints
  // sleeves: shorter and slimmer, pulled in towards the shoulder
  const w = ease(15.5, 24, Math.abs(x)) * 0.17;
  nx += (side * 14 - nx) * w;
  ny += (143 - ny) * w;
  nz += (-7 - nz) * w;
  return [nx, ny, nz];
}

// A copy of the mesh data with every point moved by the shape function.
function reshape(data, shape) {
  const meshes = data.meshes.map((m) => {
    const pos = new Float32Array(m.pos.length);
    const normal = new Float32Array(m.normal.length);
    const e = 0.05;
    for (let i = 0; i < pos.length; i += 3) {
      const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]];
      const q = shape(p);
      pos.set(q, i);
      // normals follow the cofactors of the shape's local derivative
      const [a, b, c] = [0, 1, 2].map((k) => shape(p.map((v, j) => (j === k ? v + e : v))).map((v, j) => v - q[j]));
      const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const [A, B, C] = [cross(b, c), cross(c, a), cross(a, b)];
      const n = [0, 1, 2].map((j) => A[j] * m.normal[i] + B[j] * m.normal[i + 1] + C[j] * m.normal[i + 2]);
      const len = Math.hypot(...n) || 1;
      normal.set(n.map((v) => v / len), i);
    }
    return { ...m, pos, normal };
  });
  return { meshes, islands: data.islands.map((d) => ({ ...d, centroid: shape(d.centroid) })) };
}

class TeeModel {
  constructor(viewer, data, women) {
    this.viewer = viewer;
    // the kit file also holds shorts and socks: keep the shirt mesh only
    this.across = women ? 0.8 : 1; // chest prints sit closer together on the narrower shirt
    const shirt = { meshes: data.meshes.slice(0, 1), islands: data.islands.filter((i) => i.mesh === 0) };
    this.kit = new Kit(women ? reshape(shirt, womensShape) : shirt);
    const m = this.kit.meshes[0];
    this.texture = new THREE.CanvasTexture(m.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = viewer.renderer.capabilities.getMaxAnisotropy();
    const knit = new THREE.CanvasTexture(fabricNormalMap());
    knit.wrapS = knit.wrapT = THREE.RepeatWrapping;
    knit.repeat.set(70, 70); // finer than the jersey mesh, to read as cotton
    const mat = new THREE.MeshPhysicalMaterial({
      map: this.texture,
      normalMap: knit,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.95,
      metalness: 0,
      sheen: 0.35,
      sheenRoughness: 0.9,
      sheenColor: new THREE.Color(0.3, 0.3, 0.3),
      side: THREE.DoubleSide,
    });
    const group = new THREE.Group();
    group.scale.setScalar(0.01);
    group.add(new THREE.Mesh(m.geo, mat));
    this.group = group;
  }

  frameAt(area, dx, dy) {
    const k = this.kit;
    const r = (v) => Math.round(v * 10) / 10;
    if (area.side) {
      const c = k.sleeve[area.side];
      return k.frame([area.side * 90, r(c[1] + 3.5 + dy), r(c[2] - area.side * dx)], [-area.side, 0, 0], new Set([area.side > 0 ? 'sleeveL' : 'sleeveR']));
    }
    if (area.face === 'back') return k.frame([r(area.across - dx), r(k.neckBack - area.down + dy), -90], [0, 0, 1], new Set(['back']));
    return k.frame([r(area.across * this.across + dx), r(k.neckFront - area.down + dy), 90], [0, 0, -1], new Set(['front']));
  }

  // A ray through a point on the stage, in the shirt's own centimetres.
  rayAt(x, y) {
    const v = this.viewer;
    const box = v.renderer.domElement.getBoundingClientRect();
    const rc = this.kit.raycaster;
    v.pivot.updateMatrixWorld(true);
    v.camera.updateMatrixWorld();
    rc.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), v.camera);
    return rc.ray.applyMatrix4(this.group.matrixWorld.clone().invert());
  }

  // The print under a point on the stage, topmost first, and where it was hit.
  pick(x, y, prints) {
    this.rayAt(x, y);
    const k = this.kit;
    const hit = k.raycaster.intersectObject(k.rayMeshes[0], false)[0];
    if (!hit) return null;
    const px = hit.uv.x * ATLAS;
    const py = (1 - hit.uv.y) * ATLAS;
    for (const p of [...prints].reverse()) {
      const f = this.frameAt(p.area, p.dx, p.dy);
      if (!f || f.island.id !== k.meshes[0].island[hit.face.a]) continue;
      // undo drawDecal's transform: how far from the print's middle, in cm
      const det = f.R.x * f.U.y - f.R.y * f.U.x;
      const qx = px - f.O.x;
      const qy = py - f.O.y;
      const a = (qx * f.U.y - qy * f.U.x) / det;
      const b = (qy * f.R.x - qx * f.R.y) / det;
      // small prints get some slack for fingers
      if (Math.abs(a) <= Math.max(p.w / 2, 2) + 0.5 && Math.abs(b) <= Math.max(p.h / 2, 2) + 0.5) return { print: p, point: hit.point.clone() };
    }
    return null;
  }

  // Where a point on the stage falls on the flat sheet through `point` that
  // faces a print area: [right, up] in cm as seen from in front of that area.
  slide(x, y, area, point) {
    const ray = this.rayAt(x, y);
    const axis = area.side ? 'x' : 'z';
    if (Math.abs(ray.direction[axis]) < 0.2) return null; // seen edge-on
    const t = (point[axis] - ray.origin[axis]) / ray.direction[axis];
    const q = ray.origin.clone().addScaledVector(ray.direction, t);
    return [area.side ? -area.side * q.z : area.face === 'back' ? -q.x : q.x, q.y];
  }

  // Keep a print of this size on its panel. Returns [dx, dy], or null if there is no fabric there.
  keepOn(area, dx, dy, w, hh) {
    const k = this.kit;
    const fit = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi));
    if (area.side) {
      dx = clamp(dx, -6, 6);
      dy = clamp(dy, -8, 5);
    } else {
      const back = area.face === 'back';
      const across = back ? -area.across : area.across * this.across;
      const top = (back ? k.neckBack : k.neckFront) - area.down; // height of the print's middle at dy 0
      const half = 23 * this.across;
      const floor = k.meshes[0].geo.boundingBox.min.y + 3;
      const neck = back ? k.neckBack : k.neckFront;
      dx = fit(across + dx, w / 2 - half, half - w / 2) - across;
      dy = fit(top + dy, floor + hh / 2, neck - 1.5 - hh / 2) - top;
    }
    dx = Math.round(dx * 10) / 10;
    dy = Math.round(dy * 10) / 10;
    // off the edge of the fabric (the waist is narrower): slide in towards the middle
    const mid = area.side ? 0 : area.face === 'back' ? area.across : -area.across * this.across;
    for (let i = 0; i < 40; i++) {
      if (this.frameAt(area, dx, dy)) return [dx, dy];
      if (Math.abs(dx - mid) < 0.5) break;
      dx = Math.round((dx + Math.sign(mid - dx) * 0.5) * 10) / 10;
    }
    return null;
  }

  // prints: [{ area, dx, dy, canvas, w, h }] in centimetres, bottom first.
  // held: id of the print being dragged, outlined until it is let go.
  paint(colour, prints, held) {
    const k = this.kit;
    const m = k.meshes[0];
    const ctx = m.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, ATLAS, ATLAS);
    ctx.imageSmoothingQuality = 'high';
    for (const p of prints) {
      const f = this.frameAt(p.area, p.dx, p.dy);
      if (!f) continue;
      ctx.save();
      ctx.clip(f.island.path);
      drawDecal(ctx, f, p.canvas, p.w, p.h);
      if (p.id === held) {
        ctx.lineWidth = 0.25;
        ctx.setLineDash([0.9, 0.6]);
        ctx.strokeStyle = luminance(colour) > 0.5 ? '#111214' : '#FFFFFF';
        ctx.strokeRect(-p.w / 2 - 0.4, -p.h / 2 - 0.4, p.w + 0.8, p.h + 0.8);
      }
      ctx.restore();
    }
    this.texture.needsUpdate = true;
    this.viewer.request();
  }
}

/* ------------------------------------------------------------------ */
/* Designer                                                            */
/* ------------------------------------------------------------------ */

class TeeDesigner {
  constructor(root, config) {
    this.root = root;
    this.cfg = config;
    this.copy = config.copy || {};
    this.art = new Map(); // area -> { file, img, bg, canvas, key, palette }
    this.textCache = new Map();
    this.step = 0;
    this.request = { designs: [], customer: { name: '', email: '', phone: '' } };
    // On a product without a Print option (a stand-in for previews) show the
    // sizes and prices from the section settings, and don't sell it.
    const pv = config.preview || {};
    this.demo = this.optionIndex('print') < 0 && config.styles.some((s) => s.sizes.length);
    if (this.demo) {
      config.product = {
        title: config.product.title,
        options: ['Fit', 'Size', 'Print'],
        variants: config.styles.flatMap((st) => st.sizes.flatMap((size) =>
          Object.entries(PRINT_OPTION).map(([k, name]) => {
            const [sides, sleeves] = k.split('/').map(Number);
            return { id: 0, available: true, options: [st.id, size, name], price: ((sides > 1 ? pv.both : pv.one) + sleeves * pv.sleeve) * 100 };
          }))),
      };
    }
    this.groups = this.sizeGroups();
    // the styles on sale; a product without a Fit option has just the first
    this.styles = config.styles.filter((s) => this.groups.some((g) => g.label === s.id));
    if (!this.styles.length) this.styles = [config.styles[0]];
    this.models = {};
    this.state = this.defaultState();
  }

  get style() {
    return this.styles.find((s) => s.id === this.state.style) || this.styles[0];
  }

  get shirtColours() {
    return this.style.colours;
  }

  // The style a size group belongs to.
  styleOf(g) {
    return this.styles.find((s) => s.id === g.label) || this.styles[0];
  }

  // Whether the chosen shirt colour is made in a style.
  inColour(style) {
    const name = this.shirtName();
    return style.colours.some(([n]) => n === name);
  }

  // Put a style's 3D shirt on the stage.
  showModel(style) {
    this.model = this.models[style.id] || (this.models[style.id] = new TeeModel(this.viewer, this.kitData, style.women));
    this.viewer.setModel(this.model.group);
    // same scale and shoulder height for every style, so a shorter shirt looks shorter
    const box = this.model.kit.meshes[0].geo.boundingBox; // centimetres
    this.viewer.size = VIEW_SIZE;
    box.getCenter(this.viewer.center).multiplyScalar(0.01);
    this.viewer.center.y = box.max.y * 0.01 - VIEW_SIZE / 2;
    this.viewer.frame();
  }

  setStyle(id) {
    if (id === this.style.id) return;
    const was = this.shirtName();
    const rgb = hexToRgb(this.state.shirt);
    this.state.style = id;
    const same = this.shirtColours.find(([n]) => n === was);
    const far = ([, c]) => Math.hypot(...hexToRgb(c).map((v, i) => v - rgb[i]));
    const pick = same || [...this.shirtColours].sort((a, b) => far(a) - far(b))[0];
    this.state.shirt = pick[1];
    this.swapNote = same ? '' : `${was} doesn't come in this style, so we picked ${pick[0]}.`;
    this.showModel(this.style);
    this.change();
  }

  defaultState() {
    return {
      style: this.styles[0].id,
      shirt: this.styles[0].colours[0][1],
      images: Object.fromEntries(AREA_IDS.map((id) => [id, this.defaultImage(id)])),
      texts: [],
      qty: {},
      notes: '',
    };
  }

  defaultImage(id) {
    return { size: AREAS[id].size, dx: 0, dy: 0, crop: null, cut: false, strength: 30, gaps: 'auto', mode: 'original', ink: '#111214', map: {} };
  }

  async init() {
    if (!document.querySelector('link[data-ftd-fonts]')) {
      document.head.appendChild(h('link', { rel: 'stylesheet', href: FONTS_CSS, 'data-ftd-fonts': '' }));
    }
    await loadThree(this.root.dataset.threeUrl);
    this.renderShell();
    this.viewer = new Viewer(this.stage);
    this.bindDrag();
    // light the back like the front, so print colours read true on both sides
    this.viewer.scene.environmentIntensity = 1.05;
    const backLight = new THREE.DirectionalLight(0xffffff, 1.1);
    backLight.position.set(1, 1.2, -3);
    this.viewer.scene.add(backLight);
    this.kitData = await loadKitData(new URL(this.root.dataset.modelUrl, document.baseURI).href);
    await this.restore();
    this.restoreRequest();
    this.showModel(this.style);
    this.renderPanel();
    this.update();
    this.root.classList.add('is-ready');
    this.afterSending();
    this.state.texts.forEach((t) => this.loadFont(t.font));
  }

  loadFont(id) {
    const f = fontById(id);
    if (!document.fonts) return;
    document.fonts.load(`${f.weight} 64px ${f.family}`).then(() => {
      this.textCache.clear();
      this.update();
    }, () => null);
  }

  /* ---------- artwork ---------- */

  // Apply an image's background and colour settings to a canvas.
  process(art, im, max) {
    const c = drawScaled(art.img, max, art.file.type === 'image/svg+xml' ? max : 0, im.crop);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const d = ctx.getImageData(0, 0, c.width, c.height);
    if (im.cut) removeBackground(d.data, c.width, c.height, im);
    const palette = mainColours(d.data);
    if (im.mode === 'one') oneColour(d.data, im.ink);
    else if (im.mode === 'swap' && Object.keys(im.map).length) {
      // at print size, use the colours the customer saw in the preview
      swapColours(d.data, max === 1200 ? palette : art.palette, im.map);
    }
    ctx.putImageData(d, 0, 0);
    return { canvas: trim(c), palette, scale: c.width / ((art.img.naturalWidth || c.width) * (im.crop ? im.crop.w : 1)) };
  }

  artFor(id) {
    const art = this.art.get(id);
    if (!art) return null;
    const im = this.state.images[id];
    const key = [im.cut, im.strength, im.gaps, im.mode, im.ink, JSON.stringify(im.map), JSON.stringify(im.crop)].join('|');
    if (art.key !== key) {
      const out = this.process(art, im, 1200);
      art.canvas = out.canvas;
      art.palette = out.palette;
      art.scale = out.scale;
      art.key = key;
    }
    return art;
  }

  async setFile(id, file, crop = null) {
    if (!/^image\/(png|jpe?g|webp|svg\+xml)$/.test(file.type)) throw new Error('Please upload a PNG, JPG, SVG or WEBP image.');
    if (file.size > 15 * 1024 * 1024) throw new Error('That file is over 15 MB. Please upload a smaller version.');
    const img = await loadImage(URL.createObjectURL(file));
    const bg = backgroundOf(img, crop);
    const old = this.art.get(id);
    if (old) URL.revokeObjectURL(old.img.src);
    this.art.set(id, { file, img, bg });
  }

  // A new upload: keep the chosen size and place, start its look afresh.
  async upload(id, file) {
    await this.setFile(id, file);
    const { size, dx, dy } = this.state.images[id];
    const bg = this.art.get(id).bg;
    this.state.images[id] = { ...this.defaultImage(id), size, dx, dy, cut: bg.uniform };
  }

  // Dots per inch of the uploaded image at its printed width. SVGs are sharp at any size.
  dpi(art, w) {
    return art.file.type === 'image/svg+xml' ? Infinity : Math.round(art.canvas.width / art.scale / (w / 2.54));
  }

  textArtFor(t) {
    const key = [t.text, t.font, t.colour, t.outline].join('|');
    const hit = this.textCache.get(t.id);
    if (hit && hit.key === key) return hit;
    const made = { key, ...textArt(t) };
    this.textCache.set(t.id, made);
    return made;
  }

  // Everything to print, with real sizes in centimetres.
  prints() {
    const st = this.state;
    const out = [];
    for (const id of ['front', 'back', 'chest-left', 'chest-right', 'sleeve-left', 'sleeve-right']) {
      const art = this.artFor(id);
      if (!art) continue;
      const im = st.images[id];
      const [w, hh] = layerSize(im, art.canvas);
      out.push({ kind: 'image', id, area: AREAS[id], dx: im.dx, dy: im.dy, canvas: art.canvas, w, h: hh, dpi: this.dpi(art, w) });
    }
    for (const t of st.texts) {
      if (!t.text.trim()) continue;
      const { canvas, cap } = this.textArtFor(t);
      const s = Math.min(t.size / cap, AREAS[t.area].max / canvas.width);
      // dy places the first line, so extra lines grow downwards
      const dy = Math.round((t.dy - (canvas.height - cap) * s * 0.5) * 10) / 10;
      out.push({ kind: 'text', id: t.id, text: t, area: AREAS[t.area], dx: t.dx, dy: t.text.includes('\n') ? dy : t.dy, canvas, w: canvas.width * s, h: canvas.height * s });
    }
    return out;
  }

  qualityText(p) {
    const fits = Math.floor((Math.max(p.w, p.h) * p.dpi) / DPI_GOOD);
    const fix = fits >= 4 ? `upload a larger version, or make it ${fits} cm or smaller` : 'upload a larger version';
    return `${p.dpi < DPI_LOW ? 'This image is too low resolution and will print blurry' : 'This image may print a little soft'}: ${fix}.`;
  }

  // Names of print areas whose prints sit on top of each other.
  overlaps(prints) {
    const pairs = [];
    const box = (p) => [p.area.across + p.dx, -p.area.down + p.dy, p.w / 2, p.h / 2];
    for (let i = 0; i < prints.length; i++) {
      for (let j = i + 1; j < prints.length; j++) {
        const a = prints[i];
        const b = prints[j];
        if (a.kind !== 'image' || b.kind !== 'image' || a.area.face !== b.area.face) continue;
        const [ax, ay, aw, ah] = box(a);
        const [bx, by, bw, bh] = box(b);
        if (Math.abs(ax - bx) < aw + bw && Math.abs(ay - by) < ah + bh) pairs.push([a.area.label, b.area.label]);
      }
    }
    return pairs;
  }

  paint() {
    const prints = this.prints();
    this.model.paint(this.state.shirt, prints, this.held && this.held.id);
    return prints;
  }

  update() {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => {
      const prints = this.paint();
      if (this.warnEl) {
        const o = this.overlaps(prints)[0];
        this.warnEl.textContent = o ? `${o[0]} and ${o[1].toLowerCase()} overlap. Make one smaller or move it.` : '';
      }
      for (const [id, el] of this.dims || []) {
        const p = prints.find((x) => x.id === id);
        const soft = p && p.kind === 'image' && p.dpi < DPI_GOOD;
        el.classList.toggle('ftd-warn', !!soft);
        el.textContent = p ? `Prints at ${num(p.w)} × ${num(p.h)} cm.` + (soft ? ' ' + this.qualityText(p) : '') : '';
      }
      this.refreshSummary();
      this.save();
    });
  }

  /* ---------- saving ---------- */

  save() {
    clearTimeout(this.saveT);
    this.saveT = setTimeout(async () => {
      try {
        const files = {};
        let total = 0;
        for (const [id, { file }] of this.art) {
          if (total + file.size > 3e6) continue;
          total += file.size;
          files[id] = { name: file.name, data: await fileToDataURL(file) };
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: this.state, files }));
      } catch (e) {
        /* storage full or unavailable: the design just isn't remembered */
      }
    }, 600);
  }

  saveRequest() {
    try {
      localStorage.setItem(REQUEST_KEY, JSON.stringify(this.request));
    } catch (e) {
      /* storage unavailable: the request lives as long as the page */
    }
  }

  restoreRequest() {
    try {
      const saved = JSON.parse(localStorage.getItem(REQUEST_KEY) || 'null');
      if (saved && Array.isArray(saved.designs)) this.request = { ...this.request, ...saved };
    } catch (e) {
      /* ignore a broken saved request */
    }
  }

  forgetQty() {
    clearTimeout(this.saveT);
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      saved.state.qty = {};
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch (e) {
      /* nothing was saved */
    }
  }

  async restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!saved || !saved.state) return;
      const def = this.defaultState();
      const s = { ...def, ...saved.state };
      const style = this.styles.find((x) => x.id === s.style) || this.styles[0];
      s.style = style.id;
      if (!style.colours.some(([, c]) => c === s.shirt)) s.shirt = style.colours[0][1];
      s.images = Object.fromEntries(AREA_IDS.map((id) => [id, { ...def.images[id], ...(saved.state.images || {})[id] }]));
      s.texts = (s.texts || []).filter((t) => AREAS[t.area]);
      const ids = new Set(this.groups.flatMap((g) => g.sizes.map((x) => x.key)));
      s.qty = Object.fromEntries(Object.entries(s.qty || {}).filter(([k]) => ids.has(k)));
      this.state = s;
      for (const [id, f] of Object.entries(saved.files || {})) {
        if (AREAS[id]) await this.setFile(id, await dataURLToFile(f.data, f.name), s.images[id].crop);
      }
    } catch (e) {
      /* ignore broken saved designs */
    }
  }

  reset() {
    localStorage.removeItem(STORAGE_KEY);
    this.art.clear();
    this.textCache.clear();
    this.state = this.defaultState();
    this.swapNote = '';
    this.request.designs = [];
    this.saveRequest();
    this.showModel(this.style);
    this.goto(0);
  }

  /* ---------- shell ---------- */

  renderShell() {
    const c = this.copy;
    this.stage = h('div', { class: 'fkd-stage__canvas' });
    const view = (label, angle) => h('button', { type: 'button', class: 'fkd-chip', onclick: () => this.viewer.view(angle) }, label);
    this.panelBody = h('div', { class: 'fkd-panel__body' });
    this.stepNav = h('nav', { class: 'fkd-steps', 'aria-label': 'Design steps' });
    this.footer = h('div', { class: 'fkd-panel__footer' });
    this.root.innerHTML = '';
    this.root.append(
      h('div', { class: 'fkd-stage' },
        this.stage,
        h('div', { class: 'fkd-stage__loading', text: 'Loading 3D preview…' }),
        h('div', { class: 'fkd-stage__views', role: 'group', 'aria-label': 'Camera view' },
          view('Front', 0), view('Back', Math.PI), view('Left sleeve', -Math.PI / 2), view('Right sleeve', Math.PI / 2)),
        h('p', { class: 'fkd-stage__hint', html: ICONS.rotate + '<span>Drag the shirt to turn it · drag an image or text to move it · scroll to zoom</span>' })
      ),
      h('div', { class: 'fkd-panel' },
        h('header', { class: 'fkd-panel__head' },
          c.eyebrow ? h('p', { class: 'fkd-panel__eyebrow', text: c.eyebrow }) : null,
          h('h1', { class: 'fkd-panel__title', text: c.heading || this.cfg.product.title }),
          c.intro ? h('div', { class: 'fkd-panel__intro', html: c.intro }) : null),
        this.stepNav, this.panelBody, this.footer)
    );
  }

  renderPanel() {
    this.stepNav.replaceChildren(
      ...STEPS.map((s, i) =>
        h('button', {
          type: 'button',
          class: 'fkd-steps__btn' + (i === this.step ? ' is-active' : '') + (i < this.step ? ' is-done' : ''),
          'aria-current': i === this.step ? 'step' : false,
          onclick: () => this.goto(i),
        },
        h('span', { class: 'fkd-steps__num', text: String(i + 1) }),
        h('span', { class: 'fkd-steps__label', text: s.label })))
    );
    this.warnEl = this.otherEl = null;
    this.dims = new Map();
    // keep keyboard focus where it was when a control redraws the panel
    const active = document.activeElement;
    const key = active && this.panelBody.contains(active) ? active.getAttribute('data-k') : null;
    this.panelBody.replaceChildren(this['panel_' + STEPS[this.step].id]());
    if (key) {
      const el = this.panelBody.querySelector(`[data-k="${CSS.escape(key)}"]`);
      if (el) el.focus({ preventScroll: true });
    }
    this.renderFooter();
  }

  change() {
    this.renderPanel();
    this.update();
  }

  goto(i) {
    this.step = clamp(i, 0, STEPS.length - 1);
    this.change();
    if (this.step < 2) this.viewer.view(0);
    // start each step at its top when the step buttons have scrolled away
    if (this.stepNav.getBoundingClientRect().top < 0 || window.matchMedia('(max-width: 989px)').matches) {
      this.stepNav.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // Drag a print on the shirt to move it, pinch it to resize it. Anywhere else
  // the gesture carries on to the viewer, which turns the shirt.
  bindDrag() {
    const el = this.stage;
    const fingers = new Map();
    const settings = (p) => (p.kind === 'image' ? this.state.images[p.id] : p.text);
    const range = (p) => {
      const { max } = p.area;
      return p.kind === 'image' ? [4, max] : max < 20 ? [0.8, 5] : [1, 14];
    };
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a[0] - b[0], a[1] - b[1]);
    };
    // (re)start from where the print and the first finger are now
    const anchor = (x, y) => {
      const m = this.held;
      const o = settings(m.print);
      Object.assign(m, { from: this.model.slide(x, y, m.print.area, m.point), dx: o.dx, dy: o.dy, pinch: 0 });
    };
    el.addEventListener('pointerdown', (e) => {
      if (this.held) {
        e.stopPropagation();
        if (fingers.size > 1) return;
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        e.target.setPointerCapture(e.pointerId);
        this.held.pinch = spread();
        this.held.size = settings(this.held.print).size;
        return;
      }
      if (e.button || !e.isPrimary || !this.model) return;
      const hit = this.model.pick(e.clientX, e.clientY, this.prints());
      if (!hit) return;
      e.stopPropagation();
      e.target.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      this.viewer.targetY = null;
      this.viewer.velY = 0;
      this.held = { ...hit, id: hit.print.id };
      anchor(e.clientX, e.clientY);
      el.classList.add('is-moving');
      this.update();
    }, true);
    // the page must not scroll while a finger moves a print
    el.addEventListener('touchstart', (e) => this.held && e.cancelable && e.preventDefault(), { passive: false });
    el.addEventListener('pointermove', (e) => {
      const m = this.held;
      if (!m) {
        // show that a print can be picked up
        if (e.pointerType !== 'mouse' || e.buttons || !this.model) return;
        cancelAnimationFrame(this.hoverRaf);
        this.hoverRaf = requestAnimationFrame(() => el.classList.toggle('is-movable', !!this.model.pick(e.clientX, e.clientY, this.prints())));
        return;
      }
      e.stopPropagation();
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      const o = settings(m.print);
      if (m.pinch) {
        if (fingers.size === 2) o.size = Math.round(clamp((m.size * spread()) / m.pinch, ...range(m.print)) * 10) / 10;
      } else {
        const at = this.model.slide(e.clientX, e.clientY, m.print.area, m.point);
        if (!at || !m.from) return;
        // text keeps its own offset for extra lines, so check the limits at the print's real place
        const extra = m.print.dy - (m.extraFrom ?? (m.extraFrom = m.dy));
        const to = this.model.keepOn(m.print.area, m.dx + at[0] - m.from[0], m.dy + extra + at[1] - m.from[1], m.print.w, m.print.h);
        if (!to) return;
        o.dx = to[0];
        o.dy = Math.round((to[1] - extra) * 10) / 10;
      }
      this.update();
    }, true);
    const end = (e) => {
      const m = this.held;
      if (!m) return;
      e.stopPropagation();
      fingers.delete(e.pointerId);
      if (fingers.size) {
        if (m.pinch) {
          m.print = this.prints().find((p) => p.id === m.id) || m.print;
          m.extraFrom = undefined;
          anchor(...[...fingers.values()][0]);
        }
        return;
      }
      this.held = null;
      el.classList.remove('is-moving');
      this.change();
    };
    el.addEventListener('pointerup', end, true);
    el.addEventListener('pointercancel', end, true);
  }

  // Put a print back in the middle of its area. The arrow keys nudge it, for
  // customers who can't drag.
  placeButton(o, areaId, name) {
    return h('button', {
      type: 'button', class: 'ftd-link', 'data-k': 'place' + name, 'aria-label': `Reset position of ${name}. Arrow keys move it.`,
      onclick: () => { o.dx = o.dy = 0; this.change(); this.viewArea(areaId); },
      onkeydown: (e) => {
        const by = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, 0.5], ArrowDown: [0, -0.5] }[e.key];
        if (!by) return;
        e.preventDefault();
        const p = this.prints().find((x) => (x.kind === 'image' ? this.state.images[x.id] : x.text) === o);
        const to = p && this.model.keepOn(p.area, p.dx + by[0], p.dy + by[1], p.w, p.h);
        if (!to) return;
        o.dx = Math.round((o.dx + to[0] - p.dx) * 10) / 10;
        o.dy = Math.round((o.dy + to[1] - p.dy) * 10) / 10;
        this.update();
      },
    }, 'Reset position');
  }

  /* ---------- cropping ---------- */

  setCrop(id, crop) {
    const art = this.art.get(id);
    const im = this.state.images[id];
    im.crop = crop;
    art.bg = backgroundOf(art.img, crop);
    // cropped into the picture itself: there is no plain background left to remove
    if (im.cut && !art.bg.uniform) im.cut = false;
    this.change();
    this.viewArea(id);
  }

  openCrop(id) {
    const art = this.art.get(id);
    const MIN = 0.05;
    let c = { ...(this.state.images[id].crop || { x: 0, y: 0, w: 1, h: 1 }) };
    const frame = h('div', { class: 'ftd-crop__frame', tabindex: 0, role: 'group', 'aria-label': 'Crop area. Arrow keys move it, Shift and arrow keys resize it.' },
      ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((d) => h('span', { class: 'ftd-crop__handle is-' + d, 'data-d': d })));
    const photo = h('img', { src: art.img.src, alt: '', draggable: 'false' });
    const area = h('div', { class: 'ftd-crop__area' }, photo, frame);
    const show = () => Object.assign(frame.style, { left: c.x * 100 + '%', top: c.y * 100 + '%', width: c.w * 100 + '%', height: c.h * 100 + '%' });
    // move the edges named in d ('' moves the whole frame)
    const shift = (s, d, dx, dy) => {
      let [x0, y0, x1, y1] = [s.x, s.y, s.x + s.w, s.y + s.h];
      if (!d) {
        x0 = clamp(x0 + dx, 0, 1 - s.w);
        y0 = clamp(y0 + dy, 0, 1 - s.h);
        c = { ...s, x: x0, y: y0 };
      } else {
        if (d.includes('w')) x0 = clamp(x0 + dx, 0, x1 - MIN);
        if (d.includes('e')) x1 = clamp(x1 + dx, x0 + MIN, 1);
        if (d.includes('n')) y0 = clamp(y0 + dy, 0, y1 - MIN);
        if (d.includes('s')) y1 = clamp(y1 + dy, y0 + MIN, 1);
        c = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
      show();
    };
    let grab = null;
    frame.addEventListener('pointerdown', (e) => {
      if (e.button || grab) return;
      e.preventDefault();
      frame.focus({ preventScroll: true });
      frame.setPointerCapture(e.pointerId);
      const box = area.getBoundingClientRect();
      grab = { id: e.pointerId, x: e.clientX, y: e.clientY, w: box.width, h: box.height, d: e.target.dataset.d || '', s: { ...c } };
    });
    frame.addEventListener('pointermove', (e) => {
      if (grab && e.pointerId === grab.id) shift(grab.s, grab.d, (e.clientX - grab.x) / grab.w, (e.clientY - grab.y) / grab.h);
    });
    for (const ev of ['pointerup', 'pointercancel']) frame.addEventListener(ev, (e) => { if (grab && e.pointerId === grab.id) grab = null; });
    frame.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
      if (!by) return;
      e.preventDefault();
      shift(c, e.shiftKey ? 'se' : '', ...by);
    });
    show();
    const close = () => dialog.close();
    const dialog = h('dialog', { class: 'ftd-crop', 'aria-label': `Crop image: ${AREAS[id].label}` },
      h('h2', { text: 'Crop image' }),
      h('p', { text: 'Drag the corners or edges. Drag the middle to move the frame.' }),
      h('div', { class: 'ftd-crop__stage' }, area),
      h('div', { class: 'ftd-crop__nav' },
        h('button', { type: 'button', class: 'ftd-link', onclick: () => { c = { x: 0, y: 0, w: 1, h: 1 }; show(); } }, 'Reset'),
        h('button', { type: 'button', class: 'fkd-btn fkd-btn--ghost', onclick: close }, 'Cancel'),
        h('button', { type: 'button', class: 'fkd-btn fkd-btn--primary', onclick: () => { close(); this.setCrop(id, c.w > 0.995 && c.h > 0.995 ? null : c); } }, 'Crop')));
    dialog.addEventListener('close', () => dialog.remove());
    this.root.appendChild(dialog);
    dialog.showModal();
  }

  viewArea(id) {
    const a = AREAS[id];
    this.viewer.view(a.side ? (-a.side * Math.PI) / 2 : a.face === 'back' ? Math.PI : 0);
  }

  renderFooter() {
    this.summaryEl = h('div', { class: 'fkd-summary' });
    this.cartError = h('p', { class: 'fkd-error', role: 'alert' });
    const last = this.step === STEPS.length - 1;
    const back = this.step > 0
      ? h('button', { type: 'button', class: 'fkd-btn fkd-btn--ghost', onclick: () => this.goto(this.step - 1) }, 'Back')
      : h('button', { type: 'button', class: 'fkd-btn fkd-btn--ghost', onclick: (e) => this.confirmReset(e.currentTarget) }, 'Start over');
    const next = h('button', { type: 'button', class: 'fkd-btn fkd-btn--primary', onclick: () => (last ? this.sendRequest() : this.goto(this.step + 1)) },
      last ? this.copy.send || 'Send order request' : 'Next: ' + STEPS[this.step + 1].label);
    this.cartBtn = last ? next : null;
    this.footer.replaceChildren(this.cartError, this.summaryEl, h('div', { class: 'fkd-panel__nav' }, back, next));
    this.refreshSummary();
  }

  confirmReset(btn) {
    if (btn.dataset.armed) return this.reset();
    btn.dataset.armed = '1';
    btn.textContent = 'Tap again to clear design';
    setTimeout(() => {
      delete btn.dataset.armed;
      btn.textContent = 'Start over';
    }, 3000);
  }

  /* ---------- sizes and prices ---------- */

  optionIndex(...names) {
    return (this.cfg.product.options || []).findIndex((o) => names.includes(o.toLowerCase()));
  }

  // Sizes come from the product's variants, grouped by the Fit option.
  sizeGroups() {
    const fitI = this.optionIndex('fit', 'style');
    const sizeI = this.optionIndex('size');
    const groups = [];
    for (const v of this.cfg.product.variants || []) {
      const fit = fitI < 0 ? 'Sizes' : v.options[fitI];
      const size = sizeI < 0 ? 'One size' : v.options[sizeI];
      let g = groups.find((x) => x.label === fit);
      if (!g) groups.push((g = { label: fit, sizes: [] }));
      const key = fit + '/' + size;
      let s = g.sizes.find((x) => x.key === key);
      if (!s) g.sizes.push((s = { key, size, variants: [] }));
      s.variants.push(v);
    }
    return groups;
  }

  // How many sides (front, back) and sleeves the design prints on. A design
  // on the sleeves only still pays for one side.
  printOption() {
    const faces = new Set(this.prints().map((p) => p.area.face));
    const sides = (faces.has('front') ? 1 : 0) + (faces.has('back') ? 1 : 0);
    const sleeves = (faces.has('sleeve-left') ? 1 : 0) + (faces.has('sleeve-right') ? 1 : 0);
    return PRINT_OPTION[`${Math.max(1, sides)}/${sleeves}`];
  }

  // The variant to sell for a size: it follows where the design prints and,
  // if the product has a colour option, the shirt colour.
  variantOf(s, print = this.printOption()) {
    const colourI = this.optionIndex('colour', 'color');
    const printI = this.optionIndex('print');
    const is = (v, i, want) => i < 0 || v.options[i].toLowerCase() === want.toLowerCase();
    return s.variants.find((v) => is(v, colourI, this.shirtName()) && is(v, printI, print)) || null;
  }

  // Money off for larger orders, counted over every design in the request.
  bulk(count) {
    const b = this.cfg.bulk || {};
    return b.percent && count > b.over ? b.percent : 0;
  }

  // Price of several designs together, before the store confirms it.
  estimate(designs) {
    const shirts = designs.flatMap((d) => d.shirts);
    const count = shirts.reduce((n, x) => n + x.qty, 0);
    const full = shirts.reduce((n, x) => n + x.qty * x.price, 0);
    const off = this.bulk(count);
    return { count, full, off, total: Math.round(full * (1 - off / 100)) };
  }

  shirtName() {
    return (this.shirtColours.find(([, c]) => c === this.state.shirt) || ['Custom'])[0];
  }

  lines() {
    const print = this.printOption();
    return this.groups.filter((g) => this.inColour(this.styleOf(g))).flatMap((g) => g.sizes.map((s) => ({ g, s, variant: this.variantOf(s, print), qty: this.state.qty[s.key] || 0 }))).filter((l) => l.qty > 0 && l.variant);
  }

  // Styles being ordered, or the one on screen while no size is chosen.
  usedStyles(lines = this.lines()) {
    const used = this.styles.filter((s) => lines.some((l) => this.styleOf(l.g) === s));
    return used.length ? used : [this.style];
  }

  refreshSummary() {
    const money = (c) => formatMoney(c, this.cfg.moneyFormat);
    const print = this.printOption();
    const lines = this.lines();
    const count = lines.reduce((n, l) => n + l.qty, 0);
    const est = this.estimate([...this.request.designs, { shirts: lines.map((l) => ({ qty: l.qty, price: l.variant.price })) }]);
    const each = this.groups.flatMap((g) => g.sizes.map((x) => this.variantOf(x, print))).filter(Boolean).map((v) => v.price);
    const low = each.length ? Math.min(...each) : 0;
    const printed = this.prints().length > 0;
    this.summaryEl.replaceChildren(
      h('span', { class: 'fkd-summary__line', text: [this.shirtName(), printed && print.toLowerCase(), count && low === Math.max(...each) && `${money(low)} each`].filter(Boolean).join(' · ') }),
      est.count
        ? h('span', { class: 'fkd-summary__price' }, 'Estimate ',
            est.off ? h('s', { text: money(est.full) }) : null, est.off ? ' ' : null,
            h('strong', { text: money(est.total) }), ` for ${est.count} ${est.count === 1 ? 'shirt' : 'shirts'}`, est.off ? ` (${est.off}% off)` : null)
        : h('span', { class: 'fkd-summary__price' }, printed && low === Math.max(...each) ? '' : 'From ', h('strong', { text: money(low) }), ' per shirt')
    );
    if (this.otherEl) this.refreshOther(lines);
  }

  /* ---------- controls ---------- */

  field(label, ...children) {
    return h('div', { class: 'fkd-field' }, h('p', { class: 'fkd-field__label', text: label }), ...children);
  }

  tiles(name, options, current, onPick, extra = '') {
    return h('div', { class: 'fkd-tiles ' + extra, role: 'radiogroup', 'aria-label': name },
      options.map((o) =>
        h('button', {
          type: 'button', role: 'radio', 'aria-checked': String(o.id === current), 'data-k': name + o.id,
          class: 'fkd-tile' + (o.id === current ? ' is-active' : ''), onclick: () => onPick(o.id),
        },
        o.sample ? h('span', { class: 'fkd-tile__sample', style: o.sampleStyle, text: o.sample }) : null,
        h('span', { class: 'fkd-tile__label', text: o.label }))));
  }

  // onPick(hex, live): live is true while the custom picker is being dragged
  swatches(label, list, current, onPick, custom = true) {
    const cur = (current || '').toUpperCase();
    const known = list.find(([, c]) => c.toUpperCase() === cur);
    const name = h('span', { class: 'fkd-colour__hex', text: known ? known[0] : cur });
    return h('div', { class: 'fkd-colour' },
      h('div', { class: 'fkd-colour__head' }, h('span', { class: 'fkd-field__label', text: label }), name),
      h('div', { class: 'fkd-swatches', role: 'radiogroup', 'aria-label': label },
        list.map(([n, c]) =>
          h('button', {
            type: 'button', role: 'radio', 'aria-checked': String(c.toUpperCase() === cur), 'aria-label': n, title: n, 'data-k': label + c,
            class: 'fkd-swatch' + (c.toUpperCase() === cur ? ' is-active' : ''), style: { background: c }, onclick: () => onPick(c.toUpperCase(), false),
          })),
        custom
          ? h('label', { class: 'fkd-swatch fkd-swatch--custom' + (cur && !known ? ' is-active' : ''), title: 'Custom colour' },
              h('input', {
                type: 'color', value: /^#[0-9A-F]{6}$/.test(cur) ? cur : '#000000', 'aria-label': label + ', custom colour',
                oninput: (e) => {
                  name.textContent = e.target.value.toUpperCase();
                  onPick(e.target.value.toUpperCase(), true);
                },
                onchange: () => this.renderPanel(),
              }),
              h('span', { 'aria-hidden': 'true', text: '+' }))
          : null));
  }

  slider(label, obj, key, min, max, step, unit) {
    const out = h('output', { text: num(obj[key]) + unit });
    return h('label', { class: 'fkd-range' },
      h('span', { class: 'fkd-range__label' }, label, out),
      h('input', {
        type: 'range', min, max, step, value: obj[key],
        oninput: (e) => {
          obj[key] = Number(e.target.value);
          out.textContent = num(obj[key]) + unit;
          this.update();
        },
      }));
  }

  check(label, obj, key) {
    return h('label', { class: 'fkd-check' },
      h('input', { type: 'checkbox', checked: obj[key], 'data-k': label, onchange: (e) => { obj[key] = e.target.checked; this.change(); } }),
      h('span', { text: label }));
  }

  /* ---------- panels ---------- */

  panel_style() {
    const st = this.style;
    return h('div', { class: 'fkd-pane' },
      this.request.designs.length
        ? h('p', { class: 'ftd-notice', role: 'status' },
            h('strong', { text: `Your request has ${this.request.designs.length === 1 ? '1 design' : this.request.designs.length + ' designs'} saved. ` }),
            'Enter the sizes for your next design, then change its images or text. ',
            h('button', { type: 'button', class: 'fkd-link', onclick: () => this.goto(3) }, 'Review request'))
        : null,
      this.styles.length > 1
        ? this.field('Style', this.tiles('Style', this.styles.map((s) => ({ id: s.id, label: s.id })), st.id, (id) => this.setStyle(id), 'ftd-styles'))
        : null,
      this.swatches('Shirt colour', this.shirtColours, this.state.shirt, (c) => { this.state.shirt = c; this.swapNote = ''; this.change(); }, false),
      this.swapNote ? h('p', { class: 'fkd-note ftd-warn', role: 'status', text: this.swapNote }) : null,
      this.sizeGrid(),
      st.note ? h('p', { class: 'fkd-note', text: st.note }) : null);
  }

  panel_images() {
    this.warnEl = h('p', { class: 'fkd-note ftd-warn', role: 'status' });
    return h('div', { class: 'fkd-pane' },
      h('p', { class: 'fkd-note', text: this.copy.uploadNote || 'Add an image to any of these areas. Left and right are as worn.' }),
      this.copy.qualityNote ? h('p', { class: 'ftd-notice' }, h('strong', { text: 'Use high-resolution images. ' }), this.copy.qualityNote) : null,
      this.warnEl,
      h('div', { class: 'ftd-areas' }, AREA_IDS.map((id) => this.imageCard(id))));
  }

  // The order in plain words, each part with a way back to change it.
  panel_order() {
    const lines = this.lines();
    const prints = this.prints();
    const money = (c) => formatMoney(c, this.cfg.moneyFormat);
    const edit = (step, what) => h('button', { type: 'button', class: 'fkd-link', 'aria-label': 'Change ' + what, onclick: () => this.goto(step) }, 'Change');
    const part = (label, step, ...rows) => h('div', { class: 'ftd-check' },
      h('div', { class: 'ftd-check__head' }, h('strong', { text: label }), edit(step, label.toLowerCase())), ...rows);
    const text = (t) => h('p', { text: t });
    const blurry = prints.filter((p) => p.kind === 'image' && p.dpi < DPI_LOW);
    const images = prints.filter((p) => p.kind === 'image');
    const texts = prints.filter((p) => p.kind !== 'image');
    const left = this.groups.filter((g) => !this.inColour(this.styleOf(g)) && g.sizes.some((s) => this.state.qty[s.key]));
    const { designs, customer } = this.request;
    const count = (d) => d.shirts.reduce((n, x) => n + x.qty, 0);
    const detail = (key, label, attrs) => h('label', { class: 'ftd-input' }, h('span', { class: 'fkd-field__label', text: label }),
      h('input', { ...attrs, name: key, value: customer[key], maxlength: 120, oninput: (e) => { customer[key] = e.target.value; this.cartError.textContent = ''; this.saveRequest(); } }));
    return h('div', { class: 'fkd-pane' },
      designs.length
        ? this.field('Designs in your request', h('div', { class: 'ftd-checks' }, designs.map((d, i) => h('div', { class: 'ftd-check' },
            h('div', { class: 'ftd-check__head' }, h('strong', { text: `Design ${i + 1}` }),
              h('button', { type: 'button', class: 'fkd-link', 'aria-label': `Remove design ${i + 1}`, onclick: () => { designs.splice(i, 1); this.saveRequest(); this.change(); } }, 'Remove')),
            text(`${d.colour}, ${d.print.toLowerCase()}`),
            text(this.shirtList(d)),
            text(`${count(d)} × ${money(d.shirts[0].price)}`)))))
        : null,
      h('div', { class: 'fkd-field' },
        designs.length ? h('p', { class: 'fkd-field__label', text: `Design ${designs.length + 1}` }) : null,
        h('div', { class: 'ftd-checks' },
          part('T-shirts', 0,
            text(`Colour: ${this.shirtName()}`),
            ...this.groups.map((g) => [g, lines.filter((l) => l.g === g)]).filter(([, l]) => l.length).map(([g, l]) =>
              text(`${g.label}: ${l.map((x) => `${x.qty} × ${x.s.size}`).join(', ')}`)),
            lines.length
              ? text(`${money(lines[0].variant.price)} per shirt, ${this.printOption().toLowerCase()}`)
              : h('p', { class: 'ftd-warn', text: designs.length ? "No quantities yet, so this design isn't in your request." : 'No quantities yet.' }),
            ...left.map((g) => h('p', { class: 'ftd-warn', text: `${this.shirtName()} isn't available in ${this.styleOf(g).word} shirts, so those won't be added.` }))),
          part('Images', 1, text(images.length ? images.map((p) => p.area.label).join(', ') : 'None'),
            blurry.length ? h('p', { class: 'ftd-warn', text: `Low resolution: ${blurry.map((p) => p.area.label.toLowerCase()).join(', ')}. The print will look blurry unless you upload a larger image.` }) : null),
          part('Text', 2, ...(texts.length ? texts.map((p) => text(`${p.area.label}: ${p.text.text.trim().replace(/\n/g, ' / ')}`)) : [text('None')])))),
      lines.length ? h('button', { type: 'button', class: 'fkd-btn fkd-btn--outline fkd-btn--block', onclick: (e) => this.another(e.currentTarget) }, 'Save and make another design') : null,
      this.field('Your details',
        detail('name', 'Name', { type: 'text', autocomplete: 'name' }),
        detail('email', 'Email', { type: 'email', autocomplete: 'email', inputmode: 'email' }),
        detail('phone', 'Phone (optional)', { type: 'tel', autocomplete: 'tel' })),
      this.field('Order notes',
        h('textarea', { rows: 3, class: 'fkd-textarea', 'aria-label': 'Order notes', placeholder: 'Deadlines, Pantone colours, anything we should know', text: this.state.notes, oninput: (e) => { this.state.notes = e.target.value; this.save(); } })),
      h('p', { class: 'ftd-notice' }, h('strong', { text: 'No payment now. ' }), this.copy.requestNote || "This is an estimate. We'll check your request and contact you to confirm the price and delivery before you pay."),
      h('button', { type: 'button', class: 'ftd-link', onclick: () => this.downloadProof() }, 'Download design preview'));
  }

  // "Men 6 × MED, 2 × LRG; Women 1 × SML"
  shirtList(d) {
    return [...new Set(d.shirts.map((x) => x.style))]
      .map((st) => `${st} ${d.shirts.filter((x) => x.style === st).map((x) => `${x.qty} × ${x.size}`).join(', ')}`).join('; ');
  }

  // A row of sizes with a quantity box under each, for the style on screen.
  sizeGrid() {
    const { style } = this;
    const { qty } = this.state;
    const g = this.groups.find((x) => this.styleOf(x) === style);
    const b = this.cfg.bulk || {};
    const min = this.cfg.minQty || 1;
    this.otherEl = h('div', { class: 'ftd-other' });
    const cell = (s) => {
      const v = this.variantOf(s);
      const off = !v || !v.available;
      if (off) delete qty[s.key];
      return h('label', { class: 'ftd-size' + (off ? ' is-off' : '') },
        h('span', { class: 'ftd-size__name', text: s.size }),
        h('input', {
          type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 3, disabled: off, value: qty[s.key] || '',
          'data-k': 'qty' + s.key, 'aria-label': `${g.label} ${s.size} quantity`, placeholder: off ? '–' : '0',
          onfocus: (e) => e.target.select(),
          oninput: (e) => {
            const n = clamp(parseInt(e.target.value.replace(/\D/g, ''), 10) || 0, 0, 500);
            if (n) qty[s.key] = n;
            else delete qty[s.key];
            this.cartError.textContent = '';
            this.refreshSummary();
            this.save();
          },
          onblur: (e) => (e.target.value = qty[s.key] || ''),
        }));
    };
    return h('div', { class: 'fkd-field' },
      h('div', { class: 'ftd-qtyhead' }, h('span', { class: 'fkd-field__label', text: 'Quantity per size' }), this.sizeChartLink(style)),
      h('div', { class: 'ftd-sizes', role: 'group', 'aria-label': 'Quantity per size', style: { gridTemplateColumns: `repeat(${g.sizes.length}, minmax(0, 1fr))` } }, g.sizes.map(cell)),
      this.otherEl,
      b.percent ? h('p', { class: 'fkd-note' }, h('strong', { text: `${b.percent}% off ` }), `when you order more than ${b.over} shirts.`) : null,
      min > 1 ? h('p', { class: 'fkd-note', text: `Minimum order is ${min} shirts.` }) : null);
  }

  // Quantities entered for the style that isn't on screen.
  refreshOther(lines) {
    this.otherEl.replaceChildren(...this.groups.filter((g) => this.styleOf(g) !== this.style).flatMap((g) => {
      const style = this.styleOf(g);
      const list = g.sizes.filter((s) => this.state.qty[s.key]);
      if (!list.length) return [];
      const sold = lines.some((l) => l.g === g);
      const what = list.map((s) => `${this.state.qty[s.key]} × ${s.size}`).join(', ');
      return [h('p', { class: 'fkd-note' + (sold ? '' : ' ftd-warn') },
        sold ? `Also in this order: ${style.word} ${what}. ` : `${this.shirtName()} isn't available in ${style.word} shirts, so ${what} won't be added. `,
        h('button', { type: 'button', class: 'fkd-link', text: 'Remove', onclick: () => { for (const s of list) delete this.state.qty[s.key]; this.refreshSummary(); this.save(); } }))];
    }));
  }

  imageCard(id) {
    const area = AREAS[id];
    const art = this.artFor(id);
    const im = this.state.images[id];
    const err = h('p', { class: 'fkd-error', role: 'alert' });
    const take = async (f) => {
      if (!f) return;
      err.textContent = '';
      try {
        await this.upload(id, f);
        this.change();
        this.viewArea(id);
      } catch (e) {
        err.textContent = e.message;
      }
    };
    const input = h('input', {
      type: 'file', accept: 'image/png,image/jpeg,image/svg+xml,image/webp', class: 'fkd-visually-hidden',
      'aria-label': `${area.label}: upload image`, onchange: (e) => take(e.target.files[0]),
    });
    const drop = h('label', { class: 'fkd-drop' },
      input,
      art ? h('img', { src: im.crop ? drawScaled(art.img, 144, 0, im.crop).toDataURL() : art.img.src, alt: '', class: 'fkd-drop__thumb' }) : h('span', { class: 'fkd-drop__icon', html: ICONS.upload }),
      h('span', { class: 'fkd-drop__text', text: art ? art.file.name : 'Upload image' }),
      art ? h('span', { class: 'fkd-drop__replace', text: 'Replace' }) : null);
    for (const ev of ['dragover', 'dragenter']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('is-over'); take(e.dataTransfer.files[0]); });

    const head = h('div', { class: 'fkd-layer__head' },
      h('strong', { class: 'ftd-area', text: area.label }),
      art
        ? h('button', {
            type: 'button', class: 'fkd-icon-btn', 'aria-label': 'Remove image from ' + area.label.toLowerCase(), html: ICONS.trash,
            onclick: () => { this.art.delete(id); this.state.images[id] = this.defaultImage(id); this.change(); },
          })
        : null);
    if (!art) return h('div', { class: 'fkd-layer' }, head, drop, err);

    const dims = h('p', { class: 'fkd-note' });
    this.dims.set(id, dims);
    return h('div', { class: 'fkd-layer is-filled' }, head, drop, err,
      h('div', { class: 'fkd-layer__grid' },
        this.slider('Size', im, 'size', 4, area.max, 0.5, ' cm')),
      h('p', { class: 'fkd-note', text: 'Drag the image on the shirt to move it.' }),
      dims,
      h('div', { class: 'ftd-tools' },
        h('button', { type: 'button', class: 'fkd-btn fkd-btn--outline', 'data-k': 'crop' + id, onclick: () => this.openCrop(id) }, im.crop ? 'Change crop' : 'Crop image'),
        this.placeButton(im, id, area.label.toLowerCase() + ' image')),
      art.bg.transparent
        ? h('p', { class: 'fkd-note', text: 'This image already has a transparent background.' })
        : this.check('Remove background', im, 'cut'),
      im.cut && !art.bg.transparent
        ? h('div', { class: 'ftd-sub' },
            this.slider('How much to remove', im, 'strength', 1, 100, 1, ''),
            this.field('Gaps inside the design',
              this.tiles('Gaps in ' + area.label, [{ id: 'auto', label: 'Auto' }, { id: 'all', label: 'Clear all' }, { id: 'none', label: 'Keep all' }], im.gaps, (v) => { im.gaps = v; this.change(); }, 'ftd-modes')),
            !art.bg.uniform ? h('p', { class: 'fkd-note', text: 'This works best on a plain background. For a busy photo, upload a version that is already cut out, or ask us in the order notes.' }) : null)
        : null,
      this.colourControls(art, im));
  }

  colourControls(art, im) {
    const shirt = this.state.shirt;
    const modes = [{ id: 'original', label: 'Original' }, { id: 'one', label: 'One colour' }, { id: 'swap', label: 'Swap colours' }];
    const pick = (mode) => {
      im.mode = mode;
      if (mode === 'one') {
        // one colour on a solid rectangle would just be a block of ink
        // and white lettering inside a badge has to show the shirt instead
        if (!art.bg.transparent) Object.assign(im, { cut: true, gaps: 'all' });
        if (sameInk(im.ink, shirt)) im.ink = luminance(shirt) > 0.5 ? '#111214' : '#FFFFFF';
      }
      this.change();
    };
    const box = h('div', { class: 'ftd-sub' });
    if (im.mode === 'one') {
      box.append(this.swatches('Print colour', INKS, im.ink, (c, live) => { im.ink = c; live ? this.update() : this.change(); }));
      if (sameInk(im.ink, shirt)) box.append(h('p', { class: 'fkd-note ftd-warn', text: 'This is close to the shirt colour, so it will be hard to see.' }));
    } else if (im.mode === 'swap') {
      if (!art.palette.includes(art.picked)) art.picked = art.palette[0];
      const from = art.picked;
      box.append(
        h('p', { class: 'fkd-note', text: 'Tap a colour from your image, then pick what it changes to.' }),
        h('div', { class: 'ftd-palette', role: 'radiogroup', 'aria-label': 'Colours in your image' },
          art.palette.map((c) =>
            h('button', {
              type: 'button', role: 'radio', 'aria-checked': String(c === from), class: 'ftd-pair' + (c === from ? ' is-active' : ''), 'data-k': 'pal' + c,
              'aria-label': im.map[c] ? `${c}, changed to ${im.map[c]}` : c, onclick: () => { art.picked = c; this.renderPanel(); this.update(); },
            }, h('span', { style: { background: c } }), im.map[c] ? h('span', { style: { background: im.map[c] } }) : null))),
        this.swatches('Change to', INKS, im.map[from] || from, (c, live) => { im.map = { ...im.map, [from]: c }; live ? this.update() : this.change(); }));
      if (Object.keys(im.map).length) {
        box.append(h('button', { type: 'button', class: 'fkd-link', text: 'Undo colour changes', onclick: () => { im.map = {}; this.change(); } }));
      }
    }
    return h('div', { class: 'fkd-field' },
      h('p', { class: 'fkd-field__label', text: 'Image colour' }),
      this.tiles('Image colour ' + AREA_IDS.find((a) => this.state.images[a] === im), modes, im.mode, pick, 'ftd-modes'),
      box.childNodes.length ? box : null);
  }

  addText() {
    const st = this.state;
    const area = 'front';
    const prints = this.prints().filter((p) => p.area === AREAS[area]);
    // start below whatever is already printed there
    const low = Math.min(...prints.map((p) => p.dy - p.h / 2));
    const size = 4;
    st.texts.push({
      id: uid(), text: 'Your text', area, font: 'montserrat', size, dx: 0, outline: null,
      colour: luminance(st.shirt) > 0.5 ? '#111214' : '#FFFFFF',
      dy: prints.length ? Math.max(-18, Math.round((low - 1.5 - size / 2) * 2) / 2) : 0,
    });
    this.loadFont('montserrat');
    this.change();
    this.viewArea(area);
  }

  panel_text() {
    const st = this.state;
    return h('div', { class: 'fkd-pane' },
      st.texts.length ? null : h('p', { class: 'fkd-note', text: 'Optional. Add a name, slogan or date anywhere you can print an image.' }),
      st.texts.length ? h('div', { class: 'fkd-layers' }, st.texts.map((t, i) => this.textCard(t, i))) : null,
      st.texts.length < 8 ? h('button', { type: 'button', class: 'fkd-btn fkd-btn--outline fkd-btn--block', onclick: () => this.addText() }, st.texts.length ? '+ Add more text' : '+ Add text') : null);
  }

  textCard(t, i) {
    const shirt = this.state.shirt;
    const dims = h('p', { class: 'fkd-note' });
    this.dims.set(t.id, dims);
    const small = AREAS[t.area].max < 20;
    return h('div', { class: 'fkd-layer' },
      h('div', { class: 'fkd-layer__head' },
        h('strong', { class: 'ftd-area', text: 'Text ' + (i + 1) }),
        h('button', {
          type: 'button', class: 'fkd-icon-btn', 'aria-label': 'Remove text ' + (i + 1), html: ICONS.trash,
          onclick: () => { this.state.texts.splice(i, 1); this.textCache.delete(t.id); this.change(); },
        })),
      h('textarea', {
        class: 'fkd-textarea ftd-text', rows: 2, maxlength: 120, 'aria-label': `Text ${i + 1}`, text: t.text,
        onfocus: () => this.viewArea(t.area),
        oninput: (e) => { t.text = e.target.value; this.update(); },
      }),
      h('div', { class: 'fkd-layer__grid' },
        h('label', { class: 'fkd-select' }, h('span', { class: 'fkd-range__label', text: 'Position' }),
          h('select', {
            'data-k': 'area' + t.id,
            onchange: (e) => {
              t.area = e.target.value;
              t.dx = t.dy = 0;
              t.size = AREAS[t.area].max < 20 ? 1.5 : 4;
              this.change();
              this.viewArea(t.area);
            },
          }, AREA_IDS.map((id) => h('option', { value: id, selected: id === t.area }, AREAS[id].label)))),
        this.slider('Letter height', t, 'size', small ? 0.8 : 1, small ? 5 : 14, 0.1, ' cm')),
      h('p', { class: 'fkd-note', text: 'Drag the text on the shirt to move it.' }),
      dims,
      this.placeButton(t, t.area, 'text ' + (i + 1)),
      this.field('Font', this.tiles('Font ' + (i + 1), FONTS.map((f) => ({ id: f.id, label: f.label, sample: 'Abc', sampleStyle: { fontFamily: f.family, fontWeight: f.weight } })), t.font,
        (v) => { t.font = v; this.loadFont(v); this.keepScroll('.ftd-fonts', i, () => this.change()); }, 'fkd-tiles--fonts ftd-fonts')),
      this.swatches('Text colour', INKS, t.colour, (c, live) => { t.colour = c; live ? this.update() : this.change(); }),
      sameInk(t.colour, shirt) && !t.outline ? h('p', { class: 'fkd-note ftd-warn', text: 'This is close to the shirt colour, so it will be hard to see.' }) : null,
      h('label', { class: 'fkd-check' },
        h('input', { type: 'checkbox', checked: !!t.outline, 'data-k': 'outline' + t.id, onchange: (e) => { t.outline = e.target.checked ? (luminance(t.colour) > 0.5 ? '#111214' : '#FFFFFF') : null; this.change(); } }),
        h('span', { text: 'Add an outline' })),
      t.outline ? this.swatches('Outline colour', INKS, t.outline, (c, live) => { t.outline = c; live ? this.update() : this.change(); }) : null);
  }

  // Redraw without jumping a scrolled list back to its top.
  keepScroll(sel, i, fn) {
    const y = (this.panelBody.querySelectorAll(sel)[i] || {}).scrollTop || 0;
    fn();
    const el = this.panelBody.querySelectorAll(sel)[i];
    if (el) el.scrollTop = y;
  }

  // "men's ", when there is more than one style to tell apart
  styleWord(style) {
    return this.styles.length > 1 ? style.word + ' ' : '';
  }

  sizeChartLink(style) {
    if (!style.chart) return null;
    return h('button', { type: 'button', class: 'ftd-link', 'aria-haspopup': 'dialog', onclick: () => this.openSizeChart(style) }, `View ${this.styleWord(style)}size chart`);
  }

  openSizeChart(style) {
    if (!style.dialog) {
      const close = () => style.dialog.close();
      const guide = Object.entries(style.guide).map(([s, m]) => `${s} ${m}`).join(', ');
      const title = `${this.styleWord(style)}size chart`.replace(/^./, (c) => c.toUpperCase());
      style.dialog = h('dialog', { class: 'ftd-chart', 'aria-label': title, onclick: (e) => e.target === style.dialog && close() },
        h('div', { class: 'ftd-chart__head' },
          h('strong', { text: title }),
          h('button', { type: 'button', class: 'ftd-chart__close', 'aria-label': 'Close size chart', onclick: close }, '×')),
        h('div', { class: 'ftd-chart__scroll', tabindex: 0, role: 'group', 'aria-label': 'Size chart image' },
          h('img', { src: style.chart, alt: `Size chart, body width × length. ${guide}` })),
        h('p', { class: 'fkd-note ftd-chart__hint', text: 'Swipe sideways to see every size.' }));
      this.root.appendChild(style.dialog);
    }
    style.dialog.showModal();
  }

  /* ---------- proof and cart ---------- */

  // One line per print area, in words, for the order.
  spec() {
    const out = { 'Shirt colour': this.shirtName() };
    const offset = (p) => (p.dx || p.dy ? `, moved ${[p.dx && `${num(Math.abs(p.dx))} cm ${p.area.side ? (p.dx > 0 === p.area.side < 0 ? 'to the front' : 'to the back') : (p.dx > 0) === (p.area.face === 'front') ? "to wearer's left" : "to wearer's right"}`, p.dy && `${num(Math.abs(p.dy))} cm ${p.dy > 0 ? 'up' : 'down'}`].filter(Boolean).join(' and ')}` : '');
    for (const p of this.prints()) {
      const size = `${num(p.w)} × ${num(p.h)} cm${offset(p)}`;
      let line;
      if (p.kind === 'image') {
        const im = this.state.images[p.id];
        line = [
          `Image "${this.art.get(p.id).file.name}", ${size}`,
          p.dpi < DPI_GOOD && `LOW RESOLUTION ${p.dpi} dpi`,
          im.crop && 'cropped',
          im.cut && 'background removed',
          im.mode === 'one' && `one colour ${im.ink}`,
          im.mode === 'swap' && Object.keys(im.map).length && 'colours ' + Object.entries(im.map).map(([a, b]) => `${a} → ${b}`).join(', '),
        ].filter(Boolean).join(', ');
      } else {
        const t = p.text;
        line = `Text "${t.text.trim().replace(/\n/g, ' / ')}", ${fontById(t.font).label}, ${t.colour}${t.outline ? ` outline ${t.outline}` : ''}, ${size}`;
      }
      out[p.area.label] = out[p.area.label] ? out[p.area.label] + ' · ' + line : line;
    }
    return out;
  }

  async proof() {
    await document.fonts.ready;
    const W = 2000;
    const spec = Object.entries(this.spec());
    const wrap = (ctx, text, max) => {
      const lines = [''];
      for (const word of text.split(' ')) {
        const t = lines[lines.length - 1];
        if (t && ctx.measureText(t + ' ' + word).width > max) lines.push(word);
        else lines[lines.length - 1] = t ? t + ' ' + word : word;
      }
      return lines;
    };
    const font = '400 24px system-ui, sans-serif';
    const m = makeCanvas(8, 8).getContext('2d');
    m.font = font;
    const rows = spec.map(([k, v]) => [k, wrap(m, v, W - 400)]);
    const faces = new Set(this.prints().map((p) => p.area.face));
    const angles = [['FRONT', 0], ['BACK', Math.PI]];
    if (faces.has('sleeve-left')) angles.push(['LEFT SLEEVE', -Math.PI / 2]);
    if (faces.has('sleeve-right')) angles.push(['RIGHT SLEEVE', Math.PI / 2]);
    // every style in the order, each starting on its own row
    const views = this.usedStyles().flatMap((style) => {
      const list = angles.map(([name, angle]) => ({ style, angle, name: this.styles.length > 1 ? `${style.id.toUpperCase()} · ${name}` : name }));
      return list.length % 2 ? [...list, null] : list;
    });
    const top = 110 + Math.ceil(views.length / 2) * 1100 + 20;
    const H = top + rows.reduce((n, [, l]) => n + l.length * 32 + 12, 0) + 30;
    const sheet = makeCanvas(W, H);
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#F4F4F2';
    ctx.fillRect(0, 0, W, H);
    let shown = null;
    views.forEach((v, i) => {
      if (!v) return;
      const { style, angle, name } = v;
      if (style !== shown) {
        this.showModel(style);
        this.paint();
        shown = style;
      }
      const x = i % 2 ? 1020 : 60;
      const y = 110 + Math.floor(i / 2) * 1100;
      ctx.fillStyle = '#C9CCD1'; // mid grey, so white and black shirts both show
      ctx.fillRect(x, y, 920, 1060);
      ctx.drawImage(this.viewer.snapshot(angle, 920, 1060), x, y);
      ctx.fillStyle = '#111214';
      ctx.font = '600 24px system-ui, sans-serif';
      ctx.fillText(name, x + 24, y + 40);
    });
    if (shown !== this.style) {
      this.showModel(this.style);
      this.paint();
    }
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.fillText(this.copy.proofTitle || 'Custom T-shirt · design proof', 60, 74);
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(this.designId, W - 60, 74);
    ctx.textAlign = 'left';
    let y = top;
    for (const [k, lines] of rows) {
      ctx.font = '600 24px system-ui, sans-serif';
      ctx.fillText(k, 60, y);
      ctx.font = font;
      for (const l of lines) {
        ctx.fillText(l, 330, y);
        y += 32;
      }
      y += 12;
    }
    return new Promise((r) => sheet.toBlob(r, 'image/png'));
  }

  newId() {
    this.designId = 'TEE-' + Date.now().toString(36).toUpperCase();
  }

  async downloadProof() {
    this.newId();
    const url = URL.createObjectURL(await this.proof());
    h('a', { download: `${this.designId}-preview.png`, href: url }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  // Files for production: each original upload, plus a print-ready PNG when
  // the customer removed the background or changed the colours.
  async artworkFiles() {
    const out = [];
    for (const id of AREA_IDS) {
      const art = this.artFor(id);
      if (!art) continue;
      const im = this.state.images[id];
      const label = AREAS[id].label;
      out.push([`${label} artwork`, art.file]);
      if (im.cut || im.crop || im.mode !== 'original') {
        const { canvas } = this.process(art, im, 2400);
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
        out.push([`${label} print file`, new File([blob], `${this.designId}-${id}.png`, { type: 'image/png' })]);
      }
    }
    return out;
  }

  // Go to the step that needs something and say what.
  fix(step, sel, message) {
    if (this.step !== step) this.goto(step);
    this.cartError.textContent = message;
    const el = this.panelBody.querySelector(sel);
    if (el) el.focus({ preventScroll: step !== 3 });
    return false;
  }

  // Whether the design on screen can go in the request.
  designReady() {
    if (!this.lines().length) return this.fix(0, '.ftd-sizes input:not(:disabled)', 'Enter how many shirts you need under each size.');
    if (!this.prints().length) return this.fix(1, '.ftd-areas input', 'Your shirt is blank. Add an image or some text first.');
    if (this.demo) return this.fix(this.step, '', 'This is a preview on a stand-in product. Requests work on the real T-shirt product.');
    return true;
  }

  // Shopify stores files that come with a cart line, and a theme has no other
  // way to upload. So add one line with the files, keep their links, and take
  // the line straight back out: nothing stays in the customer's cart.
  async uploadFiles(variantId, files) {
    const { cartAdd, cartChange } = this.cfg.routes;
    const fd = new FormData();
    fd.append('id', variantId);
    fd.append('quantity', 1);
    for (const [k, f] of files) fd.append(`properties[_${k}]`, f);
    const res = await fetch(cartAdd + '.js', { method: 'POST', body: fd, headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } });
    const added = await res.json();
    if (!res.ok) throw new Error(added.description || added.message || 'Could not upload your artwork.');
    const item = added.items ? added.items[0] : added;
    const clear = () => fetch(cartChange + '.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ id: item.key, quantity: 0 }),
    }).then((x) => x.ok, () => false);
    if (!(await clear())) await clear();
    const links = Object.fromEntries(files.map(([k]) => [k, (item.properties || {})['_' + k]]));
    if (Object.values(links).some((v) => !/^https?:/.test(v || ''))) throw new Error('Could not upload your artwork. Please try again.');
    return links;
  }

  // Upload the design on screen and add it to the request.
  async keepDesign() {
    const lines = this.lines();
    this.newId();
    const { 'Shirt colour': colour, ...spec } = this.spec();
    const files = [['Design proof', new File([await this.proof()], `${this.designId}-proof.png`, { type: 'image/png' })], ...(await this.artworkFiles())];
    const design = {
      id: this.designId,
      colour,
      print: this.printOption(),
      shirts: lines.map((l) => ({ style: l.g.label, garment: this.styleOf(l.g).garment || '', size: l.s.size, qty: l.qty, price: l.variant.price })),
      spec,
      files: await this.uploadFiles(lines[0].variant.id, files),
    };
    this.request.designs.push(design);
    this.saveRequest();
    // keep the artwork for the next design, but not the quantities
    this.state.qty = {};
    this.forgetQty();
  }

  // Run something slow behind a button, showing what goes wrong.
  async working(btn, label, job) {
    const was = btn.textContent;
    const all = [...this.root.querySelectorAll('.fkd-panel button')].filter((b) => !b.disabled);
    this.cartError.textContent = '';
    for (const b of all) b.disabled = true;
    btn.textContent = label;
    try {
      await job();
    } catch (e) {
      for (const b of all) b.disabled = false;
      btn.textContent = was;
      this.cartError.textContent = e.message || 'Something went wrong. Please try again.';
    }
  }

  another(btn) {
    if (!this.designReady()) return;
    this.working(btn, 'Saving your design…', async () => {
      await this.keepDesign();
      this.goto(0);
    });
  }

  sendRequest() {
    const { designs, customer } = this.request;
    const unsent = this.lines();
    if ((unsent.length || !designs.length) && !this.designReady()) return;
    const min = this.cfg.minQty || 1;
    const { count } = this.estimate([...designs, { shirts: unsent.map((l) => ({ qty: l.qty, price: 0 })) }]);
    if (count < min) return void this.fix(0, '.ftd-sizes input:not(:disabled)', `The minimum order is ${min} shirts. You have ${count}.`);
    if (!customer.name.trim()) return void this.fix(3, '[name="name"]', 'Enter your name.');
    if (!/^\S+@\S+\.\S+$/.test(customer.email.trim())) return void this.fix(3, '[name="email"]', 'Enter your email address, so we can reply.');
    const form = document.getElementById(this.root.id + '-request');
    if (!form) return void this.fix(3, '', "Requests can't be sent from this page.");
    this.working(this.cartBtn, 'Sending your request…', async () => {
      if (unsent.length) await this.keepDesign();
      const number = 'REQ-' + Date.now().toString(36).toUpperCase();
      const est = this.estimate(this.request.designs);
      this.request.pending = { number, count: est.count, total: est.total, email: customer.email.trim() };
      this.saveRequest();
      const set = (k, v) => { form.elements[`contact[${k}]`].value = v; };
      set('name', customer.name.trim());
      set('email', customer.email.trim());
      set('phone', customer.phone.trim());
      set('body', this.requestText(number));
      // Shopify emails the form to the store and brings the customer back here
      form.requestSubmit();
      // still here after a while (a closed spam check, say): let them try again
      setTimeout(() => this.change(), 15000);
    });
  }

  // The request as the store reads it in the email.
  requestText(number) {
    const money = (c) => formatMoney(c, this.cfg.moneyFormat);
    const { designs } = this.request;
    const est = this.estimate(designs);
    const out = [
      `T-SHIRT ORDER REQUEST ${number}`,
      `${est.count} ${est.count === 1 ? 'shirt' : 'shirts'}, ${designs.length} ${designs.length === 1 ? 'design' : 'designs'}`,
      `Estimated total: ${money(est.total)}${est.off ? ` (${money(est.full)} less ${est.off}%)` : ''}`,
      'Not paid. The customer is waiting for your confirmation.',
    ];
    designs.forEach((d, i) => {
      out.push('', `--- DESIGN ${i + 1} (${d.id}) ---`, `Shirt colour: ${d.colour}`, `Print: ${d.print}`);
      for (const style of new Set(d.shirts.map((x) => x.style))) {
        const list = d.shirts.filter((x) => x.style === style);
        out.push(`${style}${list[0].garment ? ` (${list[0].garment})` : ''}: ${list.map((x) => `${x.qty} × ${x.size}`).join(', ')}`);
      }
      out.push(`Price per shirt: ${money(d.shirts[0].price)}`);
      for (const [k, v] of Object.entries(d.spec)) out.push(`${k}: ${v}`);
      for (const [k, v] of Object.entries(d.files)) out.push(`${k}: ${v}`);
    });
    if (this.state.notes.trim()) out.push('', `Notes: ${this.state.notes.trim()}`);
    return out.join('\n');
  }

  // Back from sending: confirm it, or say that it didn't go.
  afterSending() {
    const form = document.getElementById(this.root.id + '-request');
    if (!form) return;
    const { pending } = this.request;
    if ('sent' in form.dataset) {
      // drop ?contact_posted, so a reload doesn't confirm twice
      const url = new URL(location.href);
      url.searchParams.delete('contact_posted');
      url.hash = '';
      history.replaceState(null, '', url);
      this.request.designs = [];
      delete this.request.pending;
      this.saveRequest();
      this.state.qty = {};
      this.state.notes = '';
      this.change();
      this.showSent(pending);
    } else if ('failed' in form.dataset && this.request.designs.length) {
      this.goto(3);
      this.cartError.textContent = "Your request wasn't sent. Check your email address and try again. Your designs are saved.";
    }
  }

  showSent(r) {
    const money = (c) => formatMoney(c, this.cfg.moneyFormat);
    const close = () => dialog.close();
    const dialog = h('dialog', { class: 'ftd-added', 'aria-labelledby': 'ftd-sent-title' },
      h('h2', { id: 'ftd-sent-title', text: 'Order request sent' }),
      r ? h('p', null, 'Request ', h('strong', { text: r.number }), h('br'), `${r.count} ${r.count === 1 ? 'shirt' : 'shirts'}, estimated ${money(r.total)}`) : null,
      h('p', { text: `We'll check your request and contact you${r ? ` at ${r.email}` : ''} to confirm the price and delivery. You haven't been charged.` }),
      h('button', { type: 'button', class: 'fkd-btn fkd-btn--primary fkd-btn--block', onclick: close }, 'Done'));
    dialog.addEventListener('close', () => dialog.remove());
    this.root.appendChild(dialog);
    dialog.showModal();
  }
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

// "Navy #14204A" per line, from the section settings
function parseColours(text) {
  return String(text || '')
    .split('\n')
    .map((l) => l.trim().match(/^(.+?)[\s,:]+(#[0-9a-f]{6})$/i))
    .filter(Boolean)
    .map((m) => [m[1], m[2].toUpperCase()]);
}

function boot(root) {
  const cfgEl = root.querySelector('script[type="application/json"]');
  if (!cfgEl || root.dataset.booted) return;
  root.dataset.booted = '1';
  const cfg = JSON.parse(cfgEl.textContent);
  cfg.styles = cfg.styles.map((s) => {
    const colours = parseColours(s.colours);
    const guide = Object.fromEntries(String(s.guide || '').split('\n').map((l) => l.split(':').map((x) => x.trim())).filter((x) => x[0] && x[1]));
    return { ...s, colours: colours.length ? colours : SHIRT_COLOURS, guide, sizes: Object.keys(guide), word: s.id.toLowerCase() + "'s" };
  });
  const app = new TeeDesigner(root, cfg);
  root.__ftd = app;
  app.init().catch((e) => {
    console.error('[Fitz T-shirt designer]', e);
    root.classList.add('is-error');
    root.appendChild(h('p', { class: 'fkd-fatal', text: 'The 3D designer could not start in this browser. Please try a recent version of Chrome, Safari, Edge or Firefox.' }));
  });
}

const bootAll = () => document.querySelectorAll('[data-fitz-tee-designer]').forEach(boot);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootAll);
else bootAll();
document.addEventListener('shopify:section:load', bootAll);
