/* eslint-disable no-bitwise */
export type Pt = { x: number; y: number };

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** The polygon grown (or shrunk) around its own centre. */
export function scalePolygon(points: Pt[], factor: number): Pt[] {
  const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  return points.map(p => ({ x: cx + (p.x - cx) * factor, y: cy + (p.y - cy) * factor }));
}

/** A 1 for every pixel inside the polygon (even-odd rule), 0 elsewhere. */
export function polygonMask(points: Pt[], width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height);
  const minY = Math.max(0, Math.floor(Math.min(...points.map(p => p.y))));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(...points.map(p => p.y))));
  for (let y = minY; y <= maxY; y += 1) {
    const crossings: number[] = [];
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
      const a = points[i];
      const b = points[j];
      if ((a.y > y) !== (b.y > y)) {
        crossings.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
    }
    crossings.sort((m, n) => m - n);
    for (let k = 0; k + 1 < crossings.length; k += 2) {
      const from = Math.max(0, Math.ceil(crossings[k]));
      const to = Math.min(width - 1, Math.floor(crossings[k + 1]));
      for (let x = from; x <= to; x += 1) {
        mask[y * width + x] = 1;
      }
    }
  }
  return mask;
}

/** A 1 for every pixel inside the ellipse. */
export function ellipseMask(center: Pt, rx: number, ry: number, width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height);
  const minY = Math.max(0, Math.floor(center.y - ry));
  const maxY = Math.min(height - 1, Math.ceil(center.y + ry));
  const minX = Math.max(0, Math.floor(center.x - rx));
  const maxX = Math.min(width - 1, Math.ceil(center.x + rx));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = (x - center.x) / rx;
      const dy = (y - center.y) / ry;
      if (dx * dx + dy * dy <= 1) {
        mask[y * width + x] = 1;
      }
    }
  }
  return mask;
}

export const andMask = (a: Uint8Array, b: Uint8Array) => {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i += 1) {
    out[i] = a[i] & b[i];
  }
  return out;
};

/** `a` with everything in `b` removed. */
export const minusMask = (a: Uint8Array, b: Uint8Array) => {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i += 1) {
    out[i] = a[i] & (b[i] ^ 1);
  }
  return out;
};

export const countMask = (mask: Uint8Array) => {
  let n = 0;
  for (let i = 0; i < mask.length; i += 1) {
    n += mask[i];
  }
  return n;
};

export const orMask = (a: Uint8Array, b: Uint8Array) => {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i += 1) {
    out[i] = a[i] | b[i];
  }
  return out;
};
