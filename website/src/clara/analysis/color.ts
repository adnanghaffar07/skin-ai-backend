/** sRGB (0..255) to CIE Lab (D65), for every pixel of an RGBA image. L is 0..100; a* is green(-) to red(+); b* is blue(-) to yellow(+). */

const LINEAR = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

export type LabImage = { L: Float32Array; a: Float32Array; b: Float32Array };

/** `offsets` says where red, green and blue sit inside each pixel of `stride` bytes (RGBA = 0,1,2; BGRA = 2,1,0). */
export function toLab(data: Uint8Array, offsets: { r: number; g: number; b: number }, pixelCount: number, stride = 4): LabImage {
  const L = new Float32Array(pixelCount);
  const a = new Float32Array(pixelCount);
  const b = new Float32Array(pixelCount);
  for (let i = 0; i < pixelCount; i += 1) {
    const r = LINEAR[data[i * stride + offsets.r]];
    const g = LINEAR[data[i * stride + offsets.g]];
    const bl = LINEAR[data[i * stride + offsets.b]];
    const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * bl) / 0.95047;
    const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * bl;
    const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * bl) / 1.08883;
    const fy = f(y);
    L[i] = 116 * fy - 16;
    a[i] = 500 * (f(x) - fy);
    b[i] = 200 * (fy - f(z));
  }
  return { L, a, b };
}
