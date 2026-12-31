"use client";

export interface CompressOptions {
  /** Output width/height for square avatars, or max dimension for photos. */
  maxSize: number;
  /** Center-crop to 1:1 square (ideal for profile avatars). */
  squareCrop?: boolean;
  /** Compression quality between 0 and 1. */
  quality?: number;
  /** Maximum raw input file size in bytes (default: 15 MB). */
  maxInputBytes?: number;
}

export interface CompressedImageResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

const DEFAULT_MAX_INPUT = 15 * 1024 * 1024; // 15 MB raw photo accepted from modern phones

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function loadImageSource(
  file: File
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback below for browsers without imageOrientation support
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("INVALID_IMAGE"));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Compresses & resizes images client-side (WebP with JPEG fallback).
 * Shrinks a typical 3-8 MB phone avatar down to ~25-50 KB so Supabase Storage
 * can hold 20,000+ profile photos and pages render dramatically faster.
 */
export async function compressImageForUpload(
  file: File,
  options: CompressOptions
): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("INVALID_IMAGE_TYPE");
  }
  const maxInput = options.maxInputBytes ?? DEFAULT_MAX_INPUT;
  if (file.size > maxInput) {
    throw new Error("FILE_TOO_LARGE");
  }

  // SVGs & animated GIFs pass through untouched
  if (file.type === "image/svg+xml" || file.type === "image/gif") {
    return {
      file,
      originalBytes: file.size,
      compressedBytes: file.size,
      width: options.maxSize,
      height: options.maxSize,
    };
  }

  const loaded = await loadImageSource(file);
  try {
    const { source, width: srcW, height: srcH } = loaded;
    const maxSize = options.maxSize;
    const quality = options.quality ?? 0.82;

    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;
    let dw = srcW;
    let dh = srcH;

    if (options.squareCrop) {
      const side = Math.min(srcW, srcH);
      sx = Math.floor((srcW - side) / 2);
      sy = Math.floor((srcH - side) / 2);
      sw = side;
      sh = side;
      const target = Math.min(side, maxSize);
      dw = target;
      dh = target;
    } else if (Math.max(srcW, srcH) > maxSize) {
      const scale = maxSize / Math.max(srcW, srcH);
      dw = Math.max(1, Math.round(srcW * scale));
      dh = Math.max(1, Math.round(srcH * scale));
    }

    const canvas = document.createElement("canvas");
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return {
        file,
        originalBytes: file.size,
        compressedBytes: file.size,
        width: dw,
        height: dh,
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);

    // Prefer WebP for best quality-to-size ratio; fallback to JPEG
    let blob = await canvasToBlob(canvas, "image/webp", quality);
    let mime = "image/webp";
    let ext = "webp";

    if (!blob || blob.type !== "image/webp") {
      blob = await canvasToBlob(canvas, "image/jpeg", quality);
      mime = "image/jpeg";
      ext = "jpg";
    }

    if (!blob) {
      return {
        file,
        originalBytes: file.size,
        compressedBytes: file.size,
        width: dw,
        height: dh,
      };
    }

    // If original is already smaller and already compact, keep original
    if (blob.size >= file.size && !options.squareCrop) {
      return {
        file,
        originalBytes: file.size,
        compressedBytes: file.size,
        width: srcW,
        height: srcH,
      };
    }

    const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "_") || "photo";
    const compressedFile = new File([blob], `${baseName}.${ext}`, {
      type: mime,
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      originalBytes: file.size,
      compressedBytes: compressedFile.size,
      width: dw,
      height: dh,
    };
  } finally {
    loaded.cleanup();
  }
}

/**
 * Extracts the storage object path inside the `dorm-files` bucket from a
 * Supabase public URL so replaced avatars can be cleaned up automatically.
 */
export function extractDormFilePath(publicUrl: string | null | undefined): string | null {
  if (!publicUrl) return null;
  const marker = "/storage/v1/object/public/dorm-files/";
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  const pathPart = publicUrl.slice(idx + marker.length).split("?")[0];
  try {
    return decodeURIComponent(pathPart);
  } catch {
    return pathPart || null;
  }
}
