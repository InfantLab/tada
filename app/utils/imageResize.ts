/**
 * Client-side photo resizing & thumbnail generation using browser Canvas.
 *
 * Keeps uploads fast on mobile (~150-350 KB instead of 6 MB raw camera photos)
 * and generates crisp 400px thumbnails without needing native server binaries.
 */

export interface PreparedPhoto {
  fullBlob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  filename: string;
  mimeType: string;
}

const MAX_FULL_EDGE = 1600;
const MAX_THUMB_EDGE = 400;
const FULL_QUALITY = 0.84;
const THUMB_QUALITY = 0.78;

function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Canvas failed to encode image"));
      },
      mimeType,
      quality,
    );
  });
}

function drawResized(
  source: ImageBitmap | HTMLImageElement,
  srcW: number,
  srcH: number,
  maxEdge: number,
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const longest = Math.max(srcW, srcH);
  const scale = longest > maxEdge ? maxEdge / longest : 1;
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not get 2D canvas context");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  return { canvas, width, height };
}

/**
 * Resize an image File to a web-friendly full photo + 400px thumbnail.
 * GIFs preserve animation (uploaded as-is for full, first frame for thumb).
 */
export async function preparePhotoForUpload(file: File): Promise<PreparedPhoto> {
  const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
  const isGif = file.type === "image/gif";

  let bitmap: ImageBitmap | null = null;
  let imgEl: HTMLImageElement | null = null;
  let srcW = 0;
  let srcH = 0;

  try {
    if (typeof createImageBitmap === "function") {
      bitmap = await createImageBitmap(file);
      srcW = bitmap.width;
      srcH = bitmap.height;
    } else {
      imgEl = await loadImageElement(file);
      srcW = imgEl.naturalWidth;
      srcH = imgEl.naturalHeight;
    }

    const source = bitmap ?? imgEl;
    if (!source || srcW <= 0 || srcH <= 0) {
      throw new Error("Could not read image dimensions");
    }

    const thumbRes = drawResized(source, srcW, srcH, MAX_THUMB_EDGE);
    const thumbBlob = await canvasToBlob(thumbRes.canvas, "image/jpeg", THUMB_QUALITY);

    if (isGif) {
      return {
        fullBlob: file,
        thumbBlob,
        width: srcW,
        height: srcH,
        filename: `${baseName}.gif`,
        mimeType: "image/gif",
      };
    }

    const fullRes = drawResized(source, srcW, srcH, MAX_FULL_EDGE);
    const fullBlob = await canvasToBlob(fullRes.canvas, "image/jpeg", FULL_QUALITY);

    return {
      fullBlob,
      thumbBlob,
      width: fullRes.width,
      height: fullRes.height,
      filename: `${baseName}.jpg`,
      mimeType: "image/jpeg",
    };
  } finally {
    bitmap?.close();
  }
}
