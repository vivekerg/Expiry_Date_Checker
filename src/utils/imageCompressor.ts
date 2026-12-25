export interface CompressedImageResult {
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  mimeType: string;
  width: number;
  height: number;
}

/**
 * Compresses an uploaded image file on the client using HTMLCanvasElement so thumbnails
 * remain crisp while taking only a fraction of IndexedDB / storage bandwidth.
 */
export async function compressImageFile(
  file: File,
  options: { maxDimension?: number; quality?: number } = {},
): Promise<CompressedImageResult> {
  const maxDimension = options.maxDimension ?? 640;
  const quality = options.quality ?? 0.78;

  const originalDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(originalDataUrl);

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas context for image compression');
  }

  // Paint a soft neutral background for transparent PNGs converted to JPEG
  ctx.fillStyle = '#F5F4F0';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  // Prefer WebP when supported, fallback to JPEG
  let mimeType = 'image/jpeg';
  let dataUrl = canvas.toDataURL('image/webp', quality);
  if (dataUrl.startsWith('data:image/webp')) {
    mimeType = 'image/webp';
  } else {
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  const compressedBytes = estimateDataUrlBytes(dataUrl);
  return {
    dataUrl,
    originalBytes: file.size,
    compressedBytes,
    mimeType,
    width,
    height,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file'));
    img.src = src;
  });
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const base64Index = dataUrl.indexOf(',');
  if (base64Index === -1) return dataUrl.length;
  const base64 = dataUrl.slice(base64Index + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}
