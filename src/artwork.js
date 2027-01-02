/*
 * Artwork tools for the T-shirt designer: background removal, recolouring
 * and colour detection. Pure pixel work on RGBA arrays, no DOM, so it can be
 * tested in Node.
 */

const dist = (r, g, b, c) => Math.hypot(r - c[0], g - c[1], b - c[2]);

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1).toUpperCase();
}

// Group visible pixels into coarse colour bins: [{ rgb, n }], biggest first.
function bins(data, indexes) {
  const map = new Map();
  for (const p of indexes) {
    const i = p * 4;
    if (data[i + 3] < 200) continue;
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    let b = map.get(key);
    if (!b) map.set(key, (b = [0, 0, 0, 0]));
    b[0] += data[i];
    b[1] += data[i + 1];
    b[2] += data[i + 2];
    b[3]++;
  }
  return [...map.values()].map((b) => ({ rgb: [b[0] / b[3], b[1] / b[3], b[2] / b[3]], n: b[3] })).sort((a, b) => b.n - a.n);
}

/*
 * Look at the outside edge of an image to find its background.
 * Returns { transparent, uniform, colour }: transparent when the edge is
 * already see-through, uniform when it is (nearly) all one colour.
 */
export function detectBackground(data, w, h) {
  const edge = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  const clear = edge.filter((p) => data[p * 4 + 3] < 40).length / edge.length;
  const top = bins(data, edge)[0];
  if (clear > 0.5 || !top) return { transparent: true, uniform: false, colour: null };
  const same = edge.filter((p) => data[p * 4 + 3] >= 40 && dist(data[p * 4], data[p * 4 + 1], data[p * 4 + 2], top.rgb) < 40).length;
  return { transparent: false, uniform: same / edge.length > 0.85, colour: top.rgb };
}

// Mark enclosed background areas that look like the holes in letters: small,
// and only a stroke's width away from the outside background.
function clearLetterGaps(gone, near, w, h) {
  const N = w * h;
  const side = Math.max(w, h);
  const reach = Math.round(side * 0.05);
  const close = gone.slice(); // pixels within reach of the outside
  let front = [];
  for (let p = 0; p < N; p++) if (gone[p]) front.push(p);
  const spread = (p, fn) => {
    const x = p % w;
    if (x > 0) fn(p - 1);
    if (x < w - 1) fn(p + 1);
    if (p >= w) fn(p - w);
    if (p < N - w) fn(p + w);
  };
  for (let i = 0; i < reach && front.length; i++) {
    const next = [];
    for (const p of front) {
      spread(p, (q) => {
        if (close[q]) return;
        close[q] = 1;
        next.push(q);
      });
    }
    front = next;
  }
  const seen = gone.slice();
  for (let p0 = 0; p0 < N; p0++) {
    if (seen[p0] || !near(p0)) continue;
    const area = [p0];
    seen[p0] = 1;
    let x0 = w, x1 = 0, y0 = h, y1 = 0, touches = false;
    for (let i = 0; i < area.length; i++) {
      const p = area[i];
      const x = p % w;
      const y = (p - x) / w;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      if (close[p]) touches = true;
      spread(p, (q) => {
        if (seen[q] || !near(q)) return;
        seen[q] = 1;
        area.push(q);
      });
    }
    if (touches && Math.max(x1 - x0, y1 - y0) < side * 0.25) for (const p of area) gone[p] = 1;
  }
}

/*
 * Make the background transparent, in place.
 * Clears everything close to the background colour that is connected to the
 * outside edge. Matching areas enclosed by the artwork follow `gaps`:
 * 'auto' clears small ones just inside the outline (the holes in letters) and
 * keeps the rest (white lettering in a badge), 'all' clears them, 'none'
 * keeps them. Edge pixels are un-mixed from the background so no halo is left
 * on a dark shirt. strength is 1 to 100.
 */
export function removeBackground(data, w, h, { strength = 30, gaps = 'auto' } = {}) {
  const bg = detectBackground(data, w, h);
  if (!bg.colour) return false;
  const c = bg.colour;
  const tol = 8 + strength * 1.6;
  const N = w * h;
  const gone = new Uint8Array(N);
  const near = (p) => data[p * 4 + 3] < 40 || dist(data[p * 4], data[p * 4 + 1], data[p * 4 + 2], c) < tol;
  if (gaps === 'all') {
    for (let p = 0; p < N; p++) if (near(p)) gone[p] = 1;
  } else {
    const stack = [];
    const push = (p) => {
      if (!gone[p] && near(p)) {
        gone[p] = 1;
        stack.push(p);
      }
    };
    for (let x = 0; x < w; x++) {
      push(x);
      push((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      push(y * w);
      push(y * w + w - 1);
    }
    while (stack.length) {
      const p = stack.pop();
      const x = p % w;
      if (x > 0) push(p - 1);
      if (x < w - 1) push(p + 1);
      if (p >= w) push(p - w);
      if (p < N - w) push(p + w);
    }
    if (gaps === 'auto') clearLetterGaps(gone, near, w, h);
  }
  const src = data.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      // find the strongest artwork colour close by, and whether this pixel
      // sits on the boundary between artwork and background
      let best = -1;
      let bestD = 0;
      let edge = false;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          const q = yy * w + xx;
          if (gone[q] !== gone[p]) edge = true;
          if (gone[q]) continue;
          const d = dist(src[q * 4], src[q * 4 + 1], src[q * 4 + 2], c);
          if (d > bestD) {
            bestD = d;
            best = q;
          }
        }
      }
      if (!edge || best < 0) {
        if (gone[p]) data[i + 3] = 0;
        continue;
      }
      const f = [src[best * 4] - c[0], src[best * 4 + 1] - c[1], src[best * 4 + 2] - c[2]];
      const a = ((src[i] - c[0]) * f[0] + (src[i + 1] - c[1]) * f[1] + (src[i + 2] - c[2]) * f[2]) / (bestD * bestD);
      if (a >= 0.97) continue;
      const alpha = Math.max(0, a);
      data[i] = src[best * 4];
      data[i + 1] = src[best * 4 + 1];
      data[i + 2] = src[best * 4 + 2];
      data[i + 3] = Math.round(alpha < 0.04 ? 0 : alpha * src[i + 3]);
    }
  }
  return true;
}

// The main colours of the visible artwork, as hex, biggest area first.
export function mainColours(data, max = 6) {
  const all = [];
  const step = Math.max(1, Math.floor(data.length / 4 / 250000));
  for (let p = 0; p < data.length / 4; p += step) all.push(p);
  const list = bins(data, all);
  const total = list.reduce((s, b) => s + b.n, 0);
  const out = [];
  for (const b of list) {
    const hit = out.find((o) => dist(...b.rgb, o.rgb) < 60);
    if (hit) hit.n += b.n;
    else out.push({ rgb: b.rgb, n: b.n });
  }
  return out
    .filter((o) => o.n / total > 0.015)
    .sort((a, b) => b.n - a.n)
    .slice(0, max)
    .map((o) => rgbToHex(o.rgb));
}

// Swap colours, in place. palette is the list of detected colours and map
// holds the replacements { fromHex: toHex }. Blended pixels follow both of
// the colours they sit between, which keeps edges smooth.
export function swapColours(data, palette, map) {
  const from = palette.map(hexToRgb);
  const shift = palette.map((hex, k) => {
    const to = map[hex] ? hexToRgb(map[hex]) : from[k];
    return [to[0] - from[k][0], to[1] - from[k][1], to[2] - from[k][2]];
  });
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    let sum = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let k = 0; k < from.length; k++) {
      const d = dist(data[i], data[i + 1], data[i + 2], from[k]);
      const wt = 1 / (d * d * d * d + 1);
      sum += wt;
      r += wt * shift[k][0];
      g += wt * shift[k][1];
      b += wt * shift[k][2];
    }
    data[i] += r / sum; // Uint8ClampedArray clamps and rounds
    data[i + 1] += g / sum;
    data[i + 2] += b / sum;
  }
}

// Fill the whole artwork with one colour, keeping its shape.
export function oneColour(data, hex) {
  const c = hexToRgb(hex);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
  }
}
