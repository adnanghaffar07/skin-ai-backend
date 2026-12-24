/**
 * Web version of the image API the app's modules use (react-native-nitro-image): load, resize, crop, rotate, read raw
 * pixels, save as JPEG. Built on canvas. A "file path" on the web is an object URL or a data URL.
 */
export type RawPixelData = { buffer: ArrayBuffer; width: number; height: number; pixelFormat: 'RGBA' | 'RGBX' | 'BGRA' | 'BGRX' | 'ARGB' | 'XRGB' | 'ABGR' | 'XBGR' | 'RGB' | 'BGR' };

function canvas(width: number, height: number) {
  const el = document.createElement('canvas');
  el.width = Math.max(1, Math.round(width));
  el.height = Math.max(1, Math.round(height));
  const ctx = el.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.imageSmoothingQuality = 'high';
  return { el, ctx };
}

export class Image {
  constructor(private readonly source: HTMLCanvasElement) {}

  get width() {
    return this.source.width;
  }
  get height() {
    return this.source.height;
  }

  /** The canvas behind the image (web only), for drawing it on screen. */
  get canvas() {
    return this.source;
  }

  async resizeAsync(width: number, height: number): Promise<Image> {
    const { el, ctx } = canvas(width, height);
    ctx.drawImage(this.source, 0, 0, el.width, el.height);
    return new Image(el);
  }

  /** Same arguments as nitro-image: the corners (startX, startY, endX, endY). */
  async cropAsync(startX: number, startY: number, endX: number, endY: number): Promise<Image> {
    const w = Math.round(endX - startX);
    const h = Math.round(endY - startY);
    const { el, ctx } = canvas(w, h);
    ctx.drawImage(this.source, Math.round(startX), Math.round(startY), w, h, 0, 0, w, h);
    return new Image(el);
  }

  /** Turns the image clockwise by 90, 180 or 270 degrees. */
  async rotateAsync(degrees: number, _allowFastFlagRotation = false): Promise<Image> {
    const turn = ((degrees % 360) + 360) % 360;
    const sideways = turn === 90 || turn === 270;
    const { el, ctx } = canvas(sideways ? this.height : this.width, sideways ? this.width : this.height);
    ctx.translate(el.width / 2, el.height / 2);
    ctx.rotate((turn * Math.PI) / 180);
    ctx.drawImage(this.source, -this.width / 2, -this.height / 2);
    return new Image(el);
  }

  async toRawPixelDataAsync(): Promise<RawPixelData> {
    const ctx = this.source.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas is not available in this browser.');
    const data = ctx.getImageData(0, 0, this.width, this.height);
    return { buffer: data.data.buffer.slice(0), width: this.width, height: this.height, pixelFormat: 'RGBA' };
  }

  /** Saves a JPEG and returns an object URL that stands in for the file path. */
  async saveToTemporaryFileAsync(_format: 'jpg' | 'png' = 'jpg', quality = 90): Promise<string> {
    const blob = await this.toBlob(quality);
    return URL.createObjectURL(blob);
  }

  toBlob(quality = 90): Promise<Blob> {
    return new Promise((resolve, reject) =>
      this.source.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Could not save the photo.'))), 'image/jpeg', quality / 100),
    );
  }

  dispose() {
    this.source.width = 0;
    this.source.height = 0;
  }
}

function loadElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The photo could not be opened.'));
    img.src = url;
  });
}

export const Images = {
  async loadFromFileAsync(path: string): Promise<Image> {
    const img = await loadElement(path);
    const { el, ctx } = canvas(img.naturalWidth, img.naturalHeight);
    ctx.drawImage(img, 0, 0);
    return new Image(el);
  },
  /** Web only: an image from a video frame or another canvas (the live camera). */
  fromDrawable(source: CanvasImageSource, width: number, height: number): Image {
    const { el, ctx } = canvas(width, height);
    ctx.drawImage(source, 0, 0, el.width, el.height);
    return new Image(el);
  },
};
