/**
 * Image pipeline (design.md §8.1, R2). Decodes a user file with EXIF orientation,
 * downscales to at most 1024 px on the longer side and fills transparency with `--void`.
 * The image stays in memory only: it is never uploaded, stored or logged.
 */
import { fitWithin, validateFile, type ImageErrorKind } from '../core/image-math';

/** Refusal with a machine-readable reason. */
export class ImageError extends Error {
  readonly kind: ImageErrorKind;

  constructor(kind: ImageErrorKind) {
    super(kind);
    this.name = 'ImageError';
    this.kind = kind;
  }
}

/** A decoded, downscaled image drawn onto an opaque canvas. */
export interface DecodedImage {
  /** Opaque canvas (longer side ≤ 1024). */
  readonly canvas: HTMLCanvasElement;
  /** Canvas width in px. */
  readonly width: number;
  /** Canvas height in px. */
  readonly height: number;
}

/** Drawable source with its natural size. */
interface Decoded {
  readonly source: CanvasImageSource;
  readonly width: number;
  readonly height: number;
  release(): void;
}

function voidColor(): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--void').trim();
  return v === '' ? '#07070b' : v;
}

async function decodeWithBitmap(file: File): Promise<Decoded | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() };
  } catch {
    return null; // option unsupported or undecodable: try the <img> path
  }
}

async function decodeWithImg(file: File): Promise<Decoded> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => undefined };
  } catch {
    throw new ImageError('corrupt');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Decode `file` into an opaque canvas whose longer side is at most 1024 px.
 * Throws `ImageError` ('unsupported' | 'too-large' | 'corrupt') when the file is refused.
 */
export async function decodeImage(file: File): Promise<DecodedImage> {
  const check = validateFile(file.type, file.size, file.name);
  if (!check.ok) throw new ImageError(check.kind);

  const decoded = (await decodeWithBitmap(file)) ?? (await decodeWithImg(file));
  try {
    if (decoded.width < 1 || decoded.height < 1) throw new ImageError('corrupt');
    const { width, height } = fitWithin(decoded.width, decoded.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d');
    if (!g) throw new ImageError('corrupt');
    g.fillStyle = voidColor();
    g.fillRect(0, 0, width, height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(decoded.source, 0, 0, width, height);
    return { canvas, width, height };
  } finally {
    decoded.release();
  }
}

/** Free a canvas's memory (iOS canvas limit): set it to 0×0. */
export function disposeCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}
