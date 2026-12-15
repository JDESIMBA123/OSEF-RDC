export type FrameAspect = '16:9' | '4:3' | '16:10' | '1:1';
export type PrepMode = 'full' | 'contain_frame' | 'crop';
export type FrameBackdrop = 'blur' | 'navy' | 'white';

export interface ImagePrepOptions {
  mode: PrepMode;
  aspect: FrameAspect;
  zoom: number;
  offsetX: number; // -100 to 100
  offsetY: number; // -100 to 100
  bgStyle: FrameBackdrop;
}

const ASPECT_DIMENSIONS: Record<FrameAspect, { width: number; height: number }> = {
  '16:9': { width: 1280, height: 720 },
  '4:3': { width: 1200, height: 900 },
  '16:10': { width: 1280, height: 800 },
  '1:1': { width: 900, height: 900 },
};

export function getTargetDimensions(
  naturalWidth: number,
  naturalHeight: number,
  options: ImagePrepOptions,
): { width: number; height: number } {
  if (options.mode === 'full') {
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(naturalWidth, naturalHeight, 1));
    return {
      width: Math.max(1, Math.round(naturalWidth * scale)),
      height: Math.max(1, Math.round(naturalHeight * scale)),
    };
  }
  return ASPECT_DIMENSIONS[options.aspect];
}

export function drawPreparedImage(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  options: ImagePrepOptions,
): void {
  const { width, height } = getTargetDimensions(img.naturalWidth, img.naturalHeight, options);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);

  if (options.mode === 'full') {
    ctx.drawImage(img, 0, 0, width, height);
    return;
  }

  if (options.mode === 'contain_frame') {
    if (options.bgStyle === 'white') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    } else if (options.bgStyle === 'navy') {
      ctx.fillStyle = '#0A192F';
      ctx.fillRect(0, 0, width, height);
    } else {
      // Blurred atmospheric cover backdrop
      const bgScale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
      const bgW = img.naturalWidth * bgScale * 1.08;
      const bgH = img.naturalHeight * bgScale * 1.08;
      ctx.save();
      ctx.filter = 'blur(24px) brightness(0.62)';
      ctx.drawImage(img, (width - bgW) / 2, (height - bgH) / 2, bgW, bgH);
      ctx.restore();
    }

    const fitScale = Math.min(width / img.naturalWidth, height / img.naturalHeight);
    const drawW = img.naturalWidth * fitScale;
    const drawH = img.naturalHeight * fitScale;
    const drawX = (width - drawW) / 2;
    const drawY = (height - drawH) / 2;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    return;
  }

  // Crop mode with zoom + pan offsets
  const coverScale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
  const effectiveScale = coverScale * Math.max(1, options.zoom);
  const drawW = img.naturalWidth * effectiveScale;
  const drawH = img.naturalHeight * effectiveScale;

  const maxShiftX = Math.max(0, (drawW - width) / 2);
  const maxShiftY = Math.max(0, (drawH - height) / 2);

  const centerX = (width - drawW) / 2;
  const centerY = (height - drawH) / 2;

  const drawX = centerX - (options.offsetX / 100) * maxShiftX;
  const drawY = centerY - (options.offsetY / 100) * maxShiftY;

  ctx.fillStyle = '#0A192F';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
}

export async function renderCanvasToFile(
  img: HTMLImageElement,
  originalFile: File,
  options: ImagePrepOptions,
): Promise<File> {
  const canvas = document.createElement('canvas');
  drawPreparedImage(canvas, img, options);

  const isPng =
    originalFile.type === 'image/png' || originalFile.name.toLowerCase().endsWith('.png');
  const preserveTransparency =
    isPng && (options.mode === 'full' || (options.mode === 'contain_frame' && options.bgStyle === 'white'));
  const outputMime = preserveTransparency ? 'image/png' : 'image/jpeg';
  const ext = preserveTransparency ? '.png' : '.jpg';
  const baseName = originalFile.name.replace(/\.[^/.]+$/, '');

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, outputMime, preserveTransparency ? undefined : 0.88),
  );
  if (!blob) return originalFile;

  return new File([blob], `${baseName}${ext}`, { type: outputMime });
}

export async function loadImageElement(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Impossible de lire l'image."));
      img.src = objectUrl;
    });
    return img;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function autoOptimizeImageFile(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const img = await loadImageElement(file);
    return await renderCanvasToFile(img, file, {
      mode: 'full',
      aspect: '16:10',
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      bgStyle: 'blur',
    });
  } catch {
    return file;
  }
}
