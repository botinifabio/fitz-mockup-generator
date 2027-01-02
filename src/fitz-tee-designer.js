/*
 * Fitz T-shirt Designer
 * A 3D printed T-shirt customiser for Shopify product pages.
 * Customers pick a shirt colour, upload artwork for the left chest, right
 * chest, across the chest and across the back, remove its background, change
 * its colours, add text, then order any mix of sizes.
 *
 * The 3D shirt and viewer come from the kit designer's source.
 */

import {
  THREE, loadThree, Kit, Viewer, loadKitData, drawDecal, layerSize, fabricNormalMap,
  FONTS as KIT_FONTS, ICONS, makeCanvas, luminance, loadImage, fileToDataURL, dataURLToFile, formatMoney, h, clamp, uid,
} from './fitz-kit-designer.js';
import { detectBackground, removeBackground, mainColours, swapColours, oneColour, hexToRgb } from './artwork.js';

const ATLAS = 2048; // matches the kit model's texture size
const STORAGE_KEY = 'fitz-tee-designer:v1';

// Print areas in centimetres on the adult shirt. across: + is towards the
// wearer's left. down: from the neckline to the middle of the print.
const AREAS = {
  'chest-left': { label: 'Left chest', face: 'front', across: 9.5, down: 14, size: 9, max: 12, box: [9, 9] },
  'chest-right': { label: 'Right chest', face: 'front', across: -9.5, down: 14, size: 9, max: 12, box: [9, 9] },
  front: { label: 'Across the chest', face: 'front', across: 0, down: 23, size: 28, max: 34, box: [28, 20] },
  back: { label: 'Across the back', face: 'back', across: 0, down: 22, size: 28, max: 34, box: [28, 24] },
};
const AREA_IDS = Object.keys(AREAS);

const SHIRT_COLOURS = [
  ['White', '#FFFFFF'], ['Black', '#16171A'], ['Navy', '#14204A'], ['Grey marle', '#B9BCC1'], ['Charcoal', '#3A3D43'],
  ['Red', '#C8172B'], ['Royal', '#1F49B6'], ['Bottle green', '#154A32'], ['Gold', '#F2B705'], ['Sand', '#D8CBB3'],
];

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
  { id: 'shirt', label: 'Shirt' },
  { id: 'images', label: 'Images' },
  { id: 'text', label: 'Text' },
  { id: 'order', label: 'Order' },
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

function drawScaled(img, max, svgMin = 0) {
  let w = img.naturalWidth || img.width || 800;
  let hh = img.naturalHeight || img.height || 800;
  const big = Math.max(w, hh);
  const s = big > max ? max / big : big < svgMin ? svgMin / big : 1;
  w = Math.max(1, Math.round(w * s));
  hh = Math.max(1, Math.round(hh * s));
  const c = makeCanvas(w, hh);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, hh);
  return c;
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

function guideArt(label, [w, hh], light) {
  const s = 24;
  const c = makeCanvas(w * s, hh * s);
  const ctx = c.getContext('2d');
  const ink = light ? 'rgba(17,18,20,0.5)' : 'rgba(255,255,255,0.62)';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.setLineDash([20, 14]);
  ctx.strokeRect(6, 6, c.width - 12, c.height - 12);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${w < 12 ? 30 : 46}px system-ui, sans-serif`;
  ctx.fillText(label, c.width / 2, c.height / 2);
  return c;
}

/* ------------------------------------------------------------------ */
/* 3D shirt                                                            */
/* ------------------------------------------------------------------ */

class TeeModel {
  constructor(viewer, data) {
    this.viewer = viewer;
    // the kit file also holds shorts and socks: keep the shirt mesh only
    this.kit = new Kit({ meshes: data.meshes.slice(0, 1), islands: data.islands.filter((i) => i.mesh === 0) });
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
    viewer.setModel(group);
  }

  frameAt(area, dx, dy) {
    const k = this.kit;
    const r = (v) => Math.round(v * 10) / 10;
    if (area.face === 'back') return k.frame([r(area.across - dx), r(k.neckBack - area.down + dy), -90], [0, 0, 1], new Set(['back']));
    return k.frame([r(area.across + dx), r(k.neckFront - area.down + dy), 90], [0, 0, -1], new Set(['front']));
  }

  // prints: [{ area, dx, dy, canvas, w, h }] in centimetres, bottom first
  paint(colour, prints) {
    const k = this.kit;
    const m = k.meshes[0];
    const ctx = m.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, ATLAS, ATLAS);
    // ribbed collar: a soft edge so the neckline reads on a plain shirt
    const line = luminance(colour) > 0.4 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.1)';
    for (const isl of k.islands.filter((i) => i.part === 'collar')) {
      ctx.save();
      ctx.clip(isl.path);
      ctx.fillStyle = line;
      const wide = isl.maxX - isl.minX > isl.maxY - isl.minY;
      for (let p = wide ? isl.minX : isl.minY; p < (wide ? isl.maxX : isl.maxY); p += 7) {
        if (wide) ctx.fillRect(p, isl.minY, 2.5, isl.maxY - isl.minY);
        else ctx.fillRect(isl.minX, p, isl.maxX - isl.minX, 2.5);
      }
      ctx.restore();
    }
    ctx.imageSmoothingQuality = 'high';
    for (const p of prints) {
      const f = this.frameAt(p.area, p.dx, p.dy);
      if (!f) continue;
      ctx.save();
      ctx.clip(f.island.path);
      drawDecal(ctx, f, p.canvas, p.w, p.h);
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
    this.shirtColours = (config.shirtColours && config.shirtColours.length ? config.shirtColours : SHIRT_COLOURS).map(([n, c]) => [n, c.toUpperCase()]);
    this.groups = this.sizeGroups();
    this.state = this.defaultState();
  }

  defaultState() {
    return {
      shirt: this.shirtColours[0][1],
      images: Object.fromEntries(AREA_IDS.map((id) => [id, this.defaultImage(id)])),
      texts: [],
      qty: {},
      notes: '',
    };
  }

  defaultImage(id) {
    return { size: AREAS[id].size, dx: 0, dy: 0, cut: false, strength: 30, gaps: 'auto', mode: 'original', ink: '#111214', map: {} };
  }

  async init() {
    if (!document.querySelector('link[data-ftd-fonts]')) {
      document.head.appendChild(h('link', { rel: 'stylesheet', href: FONTS_CSS, 'data-ftd-fonts': '' }));
    }
    await loadThree(this.root.dataset.threeUrl);
    this.renderShell();
    this.viewer = new Viewer(this.stage);
    // light the back like the front, so print colours read true on both sides
    this.viewer.scene.environmentIntensity = 1.05;
    const backLight = new THREE.DirectionalLight(0xffffff, 1.1);
    backLight.position.set(1, 1.2, -3);
    this.viewer.scene.add(backLight);
    const data = await loadKitData(new URL(this.root.dataset.modelUrl, document.baseURI).href);
    this.model = new TeeModel(this.viewer, data);
    await this.restore();
    this.renderPanel();
    this.update();
    this.root.classList.add('is-ready');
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
    const c = drawScaled(art.img, max, art.file.type === 'image/svg+xml' ? max : 0);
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
    return { canvas: trim(c), palette };
  }

  artFor(id) {
    const art = this.art.get(id);
    if (!art) return null;
    const im = this.state.images[id];
    const key = [im.cut, im.strength, im.gaps, im.mode, im.ink, JSON.stringify(im.map)].join('|');
    if (art.key !== key) {
      const out = this.process(art, im, 1200);
      art.canvas = out.canvas;
      art.palette = out.palette;
      art.key = key;
    }
    return art;
  }

  async setFile(id, file) {
    if (!/^image\/(png|jpe?g|webp|svg\+xml)$/.test(file.type)) throw new Error('Please upload a PNG, JPG, SVG or WEBP image.');
    if (file.size > 15 * 1024 * 1024) throw new Error('That file is over 15 MB. Please upload a smaller version.');
    const img = await loadImage(URL.createObjectURL(file));
    const small = drawScaled(img, 400);
    const bg = detectBackground(small.getContext('2d').getImageData(0, 0, small.width, small.height).data, small.width, small.height);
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
    for (const id of ['front', 'back', 'chest-left', 'chest-right']) {
      const art = this.artFor(id);
      if (!art) continue;
      const im = st.images[id];
      const [w, hh] = layerSize(im, art.canvas);
      out.push({ kind: 'image', id, area: AREAS[id], dx: im.dx, dy: im.dy, canvas: art.canvas, w, h: hh });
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

  paint(withGuides) {
    const prints = this.prints();
    const guides = [];
    if (withGuides) {
      const used = new Set(prints.map((p) => p.area));
      for (const id of AREA_IDS) {
        const a = AREAS[id];
        if (used.has(a)) continue;
        // the middle outline would run through the small chest prints
        const area = id === 'front' ? { ...a, down: a.down + 7 } : a;
        guides.push({ area, dx: 0, dy: 0, canvas: guideArt(a.label, a.box, luminance(this.state.shirt) > 0.5), w: a.box[0], h: a.box[1] });
      }
    }
    this.model.paint(this.state.shirt, [...guides, ...prints]);
    return prints;
  }

  update() {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => {
      const prints = this.paint(STEPS[this.step].id === 'images');
      if (this.warnEl) {
        const o = this.overlaps(prints)[0];
        this.warnEl.textContent = o ? `${o[0]} and ${o[1].toLowerCase()} overlap. Make one smaller or move it.` : '';
      }
      for (const [id, el] of this.dims || []) {
        const p = prints.find((x) => x.id === id);
        el.textContent = p ? `Prints at ${num(p.w)} × ${num(p.h)} cm` : '';
      }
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

  async restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!saved || !saved.state) return;
      const def = this.defaultState();
      const s = { ...def, ...saved.state };
      if (!this.shirtColours.some(([, c]) => c === s.shirt)) s.shirt = def.shirt;
      s.images = Object.fromEntries(AREA_IDS.map((id) => [id, { ...def.images[id], ...(saved.state.images || {})[id] }]));
      s.texts = (s.texts || []).filter((t) => AREAS[t.area]);
      const ids = new Set(this.groups.flatMap((g) => g.sizes.map((x) => x.key)));
      s.qty = Object.fromEntries(Object.entries(s.qty || {}).filter(([k]) => ids.has(k)));
      this.state = s;
      for (const [id, f] of Object.entries(saved.files || {})) {
        if (AREAS[id]) await this.setFile(id, await dataURLToFile(f.data, f.name));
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
    this.goto(0);
    this.update();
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
          view('Front', 0), view('Side', -Math.PI / 2), view('Back', Math.PI)),
        h('p', { class: 'fkd-stage__hint', html: ICONS.rotate + '<span>Drag to rotate · pinch or scroll to zoom</span>' })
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
    this.warnEl = null;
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
    if (window.matchMedia('(max-width: 989px)').matches) this.stepNav.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  viewArea(id) {
    this.viewer.view(AREAS[id].face === 'back' ? Math.PI : 0);
  }

  renderFooter() {
    const last = this.step === STEPS.length - 1;
    this.summaryEl = h('div', { class: 'fkd-summary' });
    const back = this.step > 0
      ? h('button', { type: 'button', class: 'fkd-btn fkd-btn--ghost', onclick: () => this.goto(this.step - 1) }, 'Back')
      : h('button', { type: 'button', class: 'fkd-btn fkd-btn--ghost', onclick: (e) => this.confirmReset(e.currentTarget) }, 'Start over');
    const next = h('button', {
      type: 'button',
      class: 'fkd-btn fkd-btn--primary',
      onclick: () => (last ? this.addToCart() : this.goto(this.step + 1)),
    }, last ? this.copy.cta || 'Add to cart' : 'Next: ' + STEPS[this.step + 1].label);
    this.cartBtn = last ? next : null;
    this.footer.replaceChildren(this.summaryEl, h('div', { class: 'fkd-panel__nav' }, back, next));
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

  // If the product has a colour option, its variant follows the shirt colour.
  variantOf(s) {
    const i = this.optionIndex('colour', 'color');
    if (i < 0) return s.variants[0];
    const name = this.shirtName().toLowerCase();
    return s.variants.find((v) => v.options[i].toLowerCase() === name) || null;
  }

  shirtName() {
    return (this.shirtColours.find(([, c]) => c === this.state.shirt) || ['Custom'])[0];
  }

  lines() {
    return this.groups.flatMap((g) => g.sizes.map((s) => ({ g, s, variant: this.variantOf(s), qty: this.state.qty[s.key] || 0 }))).filter((l) => l.qty > 0 && l.variant);
  }

  refreshSummary() {
    const money = (c) => formatMoney(c, this.cfg.moneyFormat);
    const lines = this.lines();
    const count = lines.reduce((n, l) => n + l.qty, 0);
    const total = lines.reduce((n, l) => n + l.qty * l.variant.price, 0);
    const prices = (this.cfg.product.variants || []).map((v) => v.price);
    const low = Math.min(...prices);
    this.summaryEl.replaceChildren(
      h('span', { class: 'fkd-summary__line', text: `${this.shirtName()} T-shirt` }),
      count
        ? h('span', { class: 'fkd-summary__price' }, h('strong', { text: money(total) }), ` for ${count} ${count === 1 ? 'shirt' : 'shirts'}`)
        : h('span', { class: 'fkd-summary__price' }, prices.length && low !== Math.max(...prices) ? 'From ' : '', h('strong', { text: prices.length ? money(low) : '' }), ' per shirt')
    );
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

  panel_shirt() {
    return h('div', { class: 'fkd-pane' },
      this.swatches('Shirt colour', this.shirtColours, this.state.shirt, (c) => { this.state.shirt = c; this.change(); }, false),
      this.copy.shirtNote ? h('p', { class: 'fkd-note', text: this.copy.shirtNote }) : null);
  }

  panel_images() {
    this.warnEl = h('p', { class: 'fkd-note ftd-warn', role: 'status' });
    return h('div', { class: 'fkd-pane' },
      h('p', { class: 'fkd-note', text: this.copy.uploadNote || 'Add an image to any of these areas. Left and right are as worn.' }),
      this.warnEl,
      h('div', { class: 'fkd-layers' }, AREA_IDS.map((id) => this.imageCard(id))));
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
      art ? h('img', { src: art.img.src, alt: '', class: 'fkd-drop__thumb' }) : h('span', { class: 'fkd-drop__icon', html: ICONS.upload }),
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
    return h('div', { class: 'fkd-layer' }, head, drop, err,
      h('div', { class: 'fkd-layer__grid' },
        this.slider('Size', im, 'size', 4, area.max, 0.5, ' cm'),
        this.slider('Move left / right', im, 'dx', -10, 10, 0.5, ' cm'),
        this.slider('Move up / down', im, 'dy', -18, 8, 0.5, ' cm')),
      dims,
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
      st.texts.length ? null : h('p', { class: 'fkd-note', text: 'Add a name, slogan or date anywhere you can print an image. Skip this step if you only need your artwork.' }),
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
        this.slider('Letter height', t, 'size', small ? 0.8 : 1, small ? 5 : 14, 0.1, ' cm'),
        this.slider('Move left / right', t, 'dx', -12, 12, 0.5, ' cm'),
        this.slider('Move up / down', t, 'dy', -25, 12, 0.5, ' cm')),
      dims,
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

  panel_order() {
    const st = this.state;
    const min = this.cfg.minQty || 1;
    this.cartError = h('p', { class: 'fkd-error', role: 'alert' });
    const row = (g, s) => {
      const v = this.variantOf(s);
      const off = !v || !v.available;
      if (off) delete st.qty[s.key];
      const name = `${g.label} ${s.size}`;
      const input = h('input', {
        type: 'text', inputmode: 'numeric', value: st.qty[s.key] || 0, 'aria-label': `${name} quantity`, disabled: off,
        onfocus: (e) => e.target.select(),
        oninput: (e) => set(parseInt(e.target.value.replace(/\D/g, ''), 10) || 0, true),
        onblur: (e) => (e.target.value = st.qty[s.key] || 0),
      });
      const set = (n, typing) => {
        st.qty[s.key] = clamp(n, 0, 500);
        if (!typing) input.value = st.qty[s.key];
        box.classList.toggle('is-on', st.qty[s.key] > 0);
        this.cartError.textContent = '';
        this.refreshSummary();
        this.save();
      };
      const bump = (d, sign, word) => h('button', { type: 'button', 'aria-label': `${word} ${name}`, disabled: off, onclick: () => set((st.qty[s.key] || 0) + d) }, sign);
      const box = h('div', { class: 'ftd-qty' + (st.qty[s.key] ? ' is-on' : '') + (off ? ' is-off' : '') },
        h('span', { class: 'ftd-qty__size', text: s.size }),
        off ? h('span', { class: 'fkd-note', text: 'Sold out' }) : h('span', { class: 'ftd-qty__ctl' }, bump(-1, '−', 'One fewer'), input, bump(1, '+', 'One more')));
      return box;
    };
    return h('div', { class: 'fkd-pane' },
      h('p', { class: 'fkd-note', text: 'Every shirt gets the same design. Mix as many sizes as you like.' + (min > 1 ? ` Minimum order is ${min} shirts.` : '') }),
      this.groups.map((g) =>
        this.field(g.label, h('div', { class: 'ftd-qtys' }, g.sizes.map((s) => row(g, s))))),
      this.field('Order notes',
        h('textarea', { rows: 3, class: 'fkd-textarea', 'aria-label': 'Order notes', placeholder: 'Deadlines, Pantone colours, anything we should know', text: st.notes, oninput: (e) => { st.notes = e.target.value; this.save(); } })),
      h('button', { type: 'button', class: 'fkd-btn fkd-btn--outline fkd-btn--block', onclick: () => this.downloadProof() }, 'Download design preview (PNG)'),
      this.copy.productionNote ? h('p', { class: 'fkd-note', text: this.copy.productionNote }) : null,
      this.cartError);
  }

  /* ---------- proof and cart ---------- */

  // One line per print area, in words, for the order.
  spec() {
    const out = { 'Shirt colour': `${this.shirtName()} ${this.state.shirt}` };
    const offset = (p) => (p.dx || p.dy ? `, moved ${[p.dx && `${num(Math.abs(p.dx))} cm ${(p.dx > 0) === (p.area.face === 'front') ? "to wearer's left" : "to wearer's right"}`, p.dy && `${num(Math.abs(p.dy))} cm ${p.dy > 0 ? 'up' : 'down'}`].filter(Boolean).join(' and ')}` : '');
    for (const p of this.prints()) {
      const size = `${num(p.w)} × ${num(p.h)} cm${offset(p)}`;
      let line;
      if (p.kind === 'image') {
        const im = this.state.images[p.id];
        line = [
          `Image "${this.art.get(p.id).file.name}", ${size}`,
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
    const H = 1230 + rows.reduce((n, [, l]) => n + l.length * 32 + 12, 0) + 30;
    const sheet = makeCanvas(W, H);
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#F4F4F2';
    ctx.fillRect(0, 0, W, H);
    // mid grey behind the shirts so white and black both show
    ctx.fillStyle = '#C9CCD1';
    ctx.fillRect(60, 110, 920, 1060);
    ctx.fillRect(1020, 110, 920, 1060);
    this.paint(false);
    ctx.drawImage(this.viewer.snapshot(0, 920, 1060), 60, 110);
    ctx.drawImage(this.viewer.snapshot(Math.PI, 920, 1060), 1020, 110);
    this.update();
    ctx.fillStyle = '#111214';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.fillText(this.copy.proofTitle || 'Custom T-shirt · design proof', 60, 74);
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText('FRONT', 84, 150);
    ctx.fillText('BACK', 1044, 150);
    ctx.textAlign = 'right';
    ctx.fillText(this.designId, W - 60, 74);
    ctx.textAlign = 'left';
    let y = 1230;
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
      if (im.cut || im.mode !== 'original') {
        const { canvas } = this.process(art, im, 2400);
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
        out.push([`${label} print file`, new File([blob], `${this.designId}-${id}.png`, { type: 'image/png' })]);
      }
    }
    return out;
  }

  async addToCart() {
    const lines = this.lines();
    const count = lines.reduce((n, l) => n + l.qty, 0);
    const min = this.cfg.minQty || 1;
    const err = this.cartError;
    err.textContent = '';
    if (!this.prints().length) return void (err.textContent = 'Your shirt is blank. Add an image or some text first.');
    if (!count) return void (err.textContent = 'Choose how many shirts you need in each size.');
    if (count < min) return void (err.textContent = `The minimum order is ${min} shirts. You have ${count}.`);
    const btn = this.cartBtn;
    const label = btn.textContent;
    const { cartAdd, cartChange, cart } = this.cfg.routes;
    const json = { 'Content-Type': 'application/json', Accept: 'application/json' };
    btn.disabled = true;
    btn.textContent = 'Preparing your design…';
    try {
      this.newId();
      const props = { 'Design ID': this.designId, ...this.spec() };
      if (this.state.notes.trim()) props.Notes = this.state.notes.trim();
      props._design = JSON.stringify({
        shirt: this.state.shirt,
        images: Object.fromEntries(AREA_IDS.filter((id) => this.art.has(id)).map((id) => [id, this.state.images[id]])),
        texts: this.state.texts,
      });
      const files = [['Design proof', new File([await this.proof()], `${this.designId}-proof.png`, { type: 'image/png' })], ...(await this.artworkFiles())];
      btn.textContent = 'Uploading artwork…';
      // the first size carries the files; the others reuse their links
      const fd = new FormData();
      fd.append('id', lines[0].variant.id);
      fd.append('quantity', lines[0].qty);
      for (const [k, v] of [...Object.entries(props), ...files]) fd.append(`properties[${k}]`, v);
      const res = await fetch(cartAdd + '.js', { method: 'POST', body: fd, headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } });
      const first = await res.json();
      if (!res.ok) throw new Error(first.description || first.message || 'Could not add to cart.');
      const item = first.items ? first.items[0] : first;
      if (lines.length > 1) {
        const shared = { ...props };
        for (const [k] of files) if (item.properties && item.properties[k]) shared[k] = item.properties[k];
        const res2 = await fetch(cartAdd + '.js', {
          method: 'POST',
          headers: json,
          body: JSON.stringify({ items: lines.slice(1).map((l) => ({ id: l.variant.id, quantity: l.qty, properties: shared })) }),
        });
        if (!res2.ok) {
          const j = await res2.json().catch(() => ({}));
          // take the first size back out so trying again doesn't double it
          if (item.key && cartChange) await fetch(cartChange + '.js', { method: 'POST', headers: json, body: JSON.stringify({ id: item.key, quantity: 0 }) }).catch(() => null);
          throw new Error(j.description || j.message || 'Could not add every size to the cart.');
        }
      }
      btn.textContent = 'Added. Opening cart…';
      window.location.href = cart;
    } catch (e) {
      err.textContent = e.message || 'Something went wrong. Please try again.';
      btn.disabled = false;
      btn.textContent = label;
    }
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
    .map((m) => [m[1], m[2]]);
}

function boot(root) {
  const cfgEl = root.querySelector('script[type="application/json"]');
  if (!cfgEl || root.dataset.booted) return;
  root.dataset.booted = '1';
  const cfg = JSON.parse(cfgEl.textContent);
  cfg.shirtColours = parseColours(cfg.shirtColours);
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
