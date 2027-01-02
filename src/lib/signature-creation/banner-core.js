// Picture -> TextMeshPro rich text. No DOM and no dependencies.
// `image` is anything shaped like ImageData: { data: RGBA bytes, width, height }.

export const DEFAULTS = {
  width: 192, height: 35,
  fit: 'auto',
  parts: null,
  maxStretch: 1.35,
  position: 0.5,
  mode: 'sharp',
  colors: 8,
  keepThinLines: true,
  background: null,
  crop: null,
  edits: null,
  limit: 0,
  tags: { size: '2.6', mspace: '3.26', lineHeight: '10.9', fill: 'A' },
};

const hex = (r, g, b) =>
  '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = p => p[0] * 0.3 + p[1] * 0.6 + p[2] * 0.1;

function pixel(img, x, y, bg) {
  const i = (y * img.width + x) * 4, d = img.data, a = d[i + 3] / 255;
  return a === 1 ? [d[i], d[i + 1], d[i + 2]] : [0, 1, 2].map(k => d[i + k] * a + bg[k] * (1 - a));
}

export function detectBackground(img) {
  const { data, width: w, height: h } = img;
  const found = [0, w - 1, (h - 1) * w, w * h - 1].map(n => n * 4)
    .filter(i => data[i + 3] > 200).map(i => hex(data[i], data[i + 1], data[i + 2]));
  if (!found.length) return '#000000';
  const count = c => found.filter(v => v === c).length;
  return found.sort((p, q) => count(q) - count(p))[0];
}

function nearest(p, palette) {
  let best = 0, dist = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const q = palette[i];
    const v = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    if (v < dist) { dist = v; best = i; }
  }
  return best;
}

function buildPalette(img, crop, k, bg) {
  const step = Math.max(1, Math.floor(Math.sqrt(crop.w * crop.h / 20000))), px = [];
  for (let y = crop.y; y < crop.y + crop.h; y += step)
    for (let x = crop.x; x < crop.x + crop.w; x += step) px.push(pixel(img, x, y, bg));

  const spread = box => {
    let best = [0, 0];
    for (let c = 0; c < 3; c++) {
      let lo = 255, hi = 0;
      for (const p of box) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
      if (hi - lo > best[0]) best = [hi - lo, c];
    }
    return best;
  };
  const boxes = [px];
  while (boxes.length < k) {
    let index = -1, score = 0, channel = 0;
    boxes.forEach((box, i) => {
      const [range, c] = spread(box), s = range * Math.sqrt(box.length);
      if (s > score) { score = s; index = i; channel = c; }
    });
    if (index < 0) break;
    const box = boxes[index].sort((p, q) => p[channel] - q[channel]);
    let m = box.length >> 1;
    while (m < box.length - 1 && box[m][channel] === box[0][channel]) m++;
    boxes.splice(index, 1, box.slice(0, m), box.slice(m));
  }

  const mean = box => [0, 1, 2].map(c => box.reduce((s, p) => s + p[c], 0) / box.length);
  let palette = boxes.map(mean);
  for (let pass = 0; pass < 6; pass++) {
    const groups = palette.map(() => []);
    for (const p of px) groups[nearest(p, palette)].push(p);
    palette = palette.map((c, i) => (groups[i].length ? mean(groups[i]) : c));
  }
  return palette;
}

export function autoParts(img, o) {
  const area = o.crop || { x: 0, y: 0, w: img.width, h: img.height };
  const bg = rgb(o.background);
  const step = Math.max(1, Math.round(area.w / 480));
  const cols = Math.ceil(area.w / step), rows = Math.ceil(area.h / step);
  const ink = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
    const p = pixel(img, Math.min(img.width - 1, area.x + c * step), Math.min(img.height - 1, area.y + r * step), bg);
    return Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]) > 90 ? 1 : 0;
  }));
  const colSum = Array.from({ length: cols }, (_, c) => ink.reduce((s, row) => s + row[c], 0));

  const left = colSum.findIndex(v => v > rows * 0.01);
  if (left < 0) return [area];
  let right = cols - 1;
  while (colSum[right] <= rows * 0.01) right--;
  const span = right - left + 1, reach = Math.max(1, Math.round(span * 0.01));
  const smooth = c => {
    let s = 0;
    for (let i = c - reach; i <= c + reach; i++) s += colSum[Math.min(right, Math.max(left, i))];
    return s / (2 * reach + 1);
  };
  const average = colSum.slice(left, right + 1).reduce((a, b) => a + b, 0) / span;
  let cut = -1, lowest = average * 0.65;
  for (let c = left + Math.round(span * 0.25); c <= left + Math.round(span * 0.6); c++)
    if (smooth(c) < lowest) { lowest = smooth(c); cut = c; }

  const ranges = cut < 0 ? [[left, right + 1]] : [[left, cut], [cut, right + 1]];
  const blocks = ranges.map(([from, to]) => {
    const mass = ink.map(row => row.slice(from, to).reduce((a, b) => a + b, 0));
    const total = mass.reduce((a, b) => a + b, 0) || 1;
    let top = 0, bottom = rows - 1;
    while (top < bottom && !mass[top]) top++;
    while (bottom > top && !mass[bottom]) bottom--;
    return { from, to, mass, total, top, bottom, lost: 0 };
  });

  const natural = b => (b.to - b.from) * o.height / (b.bottom - b.top + 1);
  const target = o.width * 0.88 / o.maxStretch;
  while (blocks.reduce((s, b) => s + natural(b), 0) < target) {
    let best = null;
    for (const b of blocks) {
      if (b.bottom - b.top < 8) continue;
      for (const edge of ['top', 'bottom']) {
        const share = b.mass[b[edge]] / b.total;
        if (b.lost + share <= 0.08 && (!best || share < best.share)) best = { b, edge, share };
      }
    }
    if (!best) break;
    best.b.lost += best.share;
    best.b[best.edge] += best.edge === 'top' ? 1 : -1;
  }
  return blocks.map(b => {
    const x = area.x + b.from * step, y = area.y + b.top * step;
    return {
      x, y,
      w: Math.min(area.x + area.w - x, (b.to - b.from) * step),
      h: Math.min(area.y + area.h - y, (b.bottom - b.top + 1) * step),
    };
  });
}

function arrange(parts, o) {
  const natural = parts.map(p => p.w * o.height / p.h);
  const total = natural.reduce((a, b) => a + b, 0);
  const room = o.width - (parts.length + 1);
  const k = Math.min(o.maxStretch, room / total);
  const height = total > room ? Math.max(1, Math.round(o.height * k)) : o.height;
  const widths = natural.map(n => Math.max(1, Math.floor(n * k)));
  const gap = Math.max(0, o.width - widths.reduce((a, b) => a + b, 0)) / (parts.length + 1);
  let x = 0;
  return parts.map((s, i) => {
    x += gap;
    const d = { x: Math.round(x), y: Math.floor((o.height - height) / 2), w: widths[i], h: height };
    d.w = Math.max(1, Math.min(d.w, o.width - d.x));
    x += widths[i];
    return { s: { ...s }, d };
  });
}

export function layout(img, o) {
  if (o.fit === 'parts' && o.parts && o.parts.length) return arrange(o.parts, o);
  if (o.fit === 'auto' || o.fit === 'parts') return arrange(autoParts(img, o), o);
  const s = { ...(o.crop || { x: 0, y: 0, w: img.width, h: img.height }) };
  const d = { x: 0, y: 0, w: o.width, h: o.height };
  if (o.fit === 'fit') {
    const k = Math.min(o.width / s.w, o.height / s.h);
    d.w = Math.max(1, Math.min(o.width, Math.round(s.w * k)));
    d.h = Math.max(1, Math.min(o.height, Math.round(s.h * k)));
    d.x = Math.round((o.width - d.w) * o.position);
    d.y = Math.round((o.height - d.h) * o.position);
  } else if (o.fit === 'fill') {
    const ratio = o.width / o.height;
    if (s.w / s.h > ratio) {
      const w = Math.max(1, Math.round(s.h * ratio));
      s.x += Math.round((s.w - w) * o.position); s.w = w;
    } else {
      const h = Math.max(1, Math.round(s.w / ratio));
      s.y += Math.round((s.h - h) * o.position); s.h = h;
    }
  }
  return [{ s, d }];
}

function toGrid(img, o, k) {
  const bg = rgb(o.background);
  const crop = o.crop || { x: 0, y: 0, w: img.width, h: img.height };
  const palette = k ? buildPalette(img, crop, k, bg) : null;
  const bgIndex = palette ? nearest(bg, palette) : 0;
  const blank = palette ? hex(...palette[bgIndex]) : o.background.toUpperCase();
  const grid = Array.from({ length: o.height }, () => Array(o.width).fill(blank));

  for (const { s, d } of layout(img, o)) {
    for (let r = 0; r < d.h; r++) for (let c = 0; c < d.w; c++) {
      const x0 = s.x + Math.floor(c * s.w / d.w), x1 = Math.max(x0 + 1, s.x + Math.floor((c + 1) * s.w / d.w));
      const y0 = s.y + Math.floor(r * s.h / d.h), y1 = Math.max(y0 + 1, s.y + Math.floor((r + 1) * s.h / d.h));
      const sx = Math.max(1, Math.floor((x1 - x0) / 8)), sy = Math.max(1, Math.floor((y1 - y0) / 8));
      const each = fn => {
        for (let y = y0; y < y1; y += sy) for (let x = x0; x < x1; x += sx) fn(pixel(img, x, y, bg));
      };
      let color;
      if (!palette && o.mode === 'sharp') {
        color = pixel(img, (x0 + x1 - 1) >> 1, (y0 + y1 - 1) >> 1, bg);
      } else if (o.mode === 'smooth') {
        const sum = [0, 0, 0]; let n = 0;
        each(p => { sum[0] += p[0]; sum[1] += p[1]; sum[2] += p[2]; n++; });
        color = sum.map(v => v / n);
        if (palette) color = palette[nearest(color, palette)];
      } else {
        const votes = palette.map(() => 0);
        each(p => votes[nearest(p, palette)]++);
        if (o.keepThinLines)
          palette.forEach((p, i) => { if (lum(p) > lum(palette[bgIndex]) + 30) votes[i] *= 1.25; });
        color = palette[votes.indexOf(Math.max(...votes))];
      }
      grid[d.y + r][d.x + c] = hex(...color);
    }
  }

  for (const [key, value] of o.edits || []) {
    const [r, c] = key.split(',').map(Number);
    if (r < o.height && c < o.width) grid[r][c] = value.toUpperCase();
  }
  return grid;
}

export function encode(grid, tags = DEFAULTS.tags) {
  const fill = String(tags.fill).replace(/[<>\s]/g, '')[0] || 'A';
  const num = v => String(v).replace(/[^0-9.]/g, '');
  const rows = grid.map(row => {
    let out = '', c = 0;
    while (c < row.length) {
      let e = c;
      while (e < row.length && row[e] === row[c]) e++;
      out += `<mark=${row[c]}>` + fill.repeat(e - c);
      c = e;
    }
    return out;
  });
  return `<size=${num(tags.size)}><mspace=${num(tags.mspace)}px><line-height=${num(tags.lineHeight)}px>` +
    rows.join('\n') + '</mark></line-height></mspace></size>\n';
}

export function decode(code) {
  let current = '#000000';
  return code.trimEnd().split('\n').map(line => {
    const row = [];
    for (const m of line.matchAll(/<mark=(#[0-9A-F]{6})>|<[^>]*>|./g)) {
      if (m[1]) current = m[1];
      else if (m[0][0] !== '<') row.push(current);
    }
    return row;
  });
}

function isExact(img, o, grid) {
  if (o.edits && o.edits.size) return false;
  const bg = rgb(o.background), placed = layout(img, o);
  if (placed.length !== 1) return false;
  const [{ s, d }] = placed;
  if (s.w % d.w || s.h % d.h) return false;
  const fx = s.w / d.w, fy = s.h / d.h;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++)
    if (hex(...pixel(img, s.x + x, s.y + y, bg)) !== grid[d.y + Math.floor(y / fy)][d.x + Math.floor(x / fx)])
      return false;
  return true;
}

export function convert(img, options = {}) {
  const o = { ...DEFAULTS, ...options, tags: { ...DEFAULTS.tags, ...options.tags } };
  o.background = (o.background || detectBackground(img)).toUpperCase();
  const area = o.crop || { x: 0, y: 0, w: img.width, h: img.height };
  const k = area.w / o.width;
  if (o.fit === 'auto' && Number.isInteger(k) && area.h === o.height * k) o.fit = 'stretch';
  let colorsUsed = o.colors, grid = toGrid(img, o, o.colors), code = encode(grid, o.tags);
  if (o.limit && code.length > o.limit) {
    for (const k of [48, 32, 24, 16, 12, 8, 6, 4, 3, 2]) {
      if (o.colors && k >= o.colors) continue;
      colorsUsed = k; grid = toGrid(img, o, k); code = encode(grid, o.tags);
      if (code.length <= o.limit) break;
    }
  }
  return {
    code, grid, colorsUsed,
    exact: isExact(img, o, grid),
    overLimit: Boolean(o.limit && code.length > o.limit),
  };
}
