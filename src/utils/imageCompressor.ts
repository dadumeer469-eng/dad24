/**
 * Utility to compress and convert images to low-resolution, lightweight data URLs
 * to ensure Firebase Firestore / database is never overloaded with heavy payloads.
 */
export async function compressImageToLowRes(
  imageSrc: string,
  maxWidth = 380,
  maxHeight = 380,
  quality = 0.72
): Promise<string> {
  if (!imageSrc) return imageSrc;
  
  // If it's already an external CDN url and not a heavy base64 string, we can return or compress on demand
  if (imageSrc.startsWith("http") && !imageSrc.includes("base64") && imageSrc.length < 300) {
    return imageSrc;
  }

  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      
      const timeout = setTimeout(() => {
        resolve(imageSrc);
      }, 5000);

      img.onload = () => {
        clearTimeout(timeout);
        try {
          const canvas = document.createElement("canvas");
          let width = img.naturalWidth || img.width || 400;
          let height = img.naturalHeight || img.height || 400;

          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          canvas.width = Math.max(100, width);
          canvas.height = Math.max(100, height);
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(imageSrc);
            return;
          }

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          // Output ultra-lightweight JPEG (~20KB-35KB max)
          const lowResDataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(lowResDataUrl);
        } catch {
          resolve(imageSrc);
        }
      };

      img.onerror = () => {
        clearTimeout(timeout);
        resolve(imageSrc);
      };

      img.src = imageSrc;
    } catch {
      resolve(imageSrc);
    }
  });
}

export async function compressImageFile(
  file: File,
  maxWidth = 1000,
  maxHeight = 600,
  quality = 0.75
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      const resultStr = e.target?.result as string;
      if (!resultStr) {
        reject(new Error("Empty file content"));
        return;
      }
      try {
        const compressed = await compressImageToLowRes(resultStr, maxWidth, maxHeight, quality);
        resolve(compressed);
      } catch (err) {
        resolve(resultStr);
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Restaurant panel ki pic auto-compress.
 *
 * Restaurant phone se jo bhi pic chune (chahe kai MB ki ho), wo browser
 * me hi chhoti ho kar save hoti hai taake site par load na ke barabar
 * pare aur Firestore doc bhi halka rahe:
 *  - lambi side zyada se zyada 640px (chhoti pic ko bara nahi karte),
 *  - WebP (na chale to JPEG), quality step-down 0.82 -> 0.42,
 *  - phir bhi 50KB se upar ho to size step-down 560 -> 480 -> 400 -> 320px,
 *  - target: 50KB se kam. Asal size aur naya size dono wapas milte
 *    hain taake panel preview ke saath KB likh kar dikha sake.
 *
 * Galti par Roman Urdu message wala Error throw hota hai — panel wahi
 * message restaurant ko dikha deta hai.
 */
export interface CompressedRestaurantImage {
  dataUrl: string;
  /** Compress ke baad ka asal size (bytes). */
  bytes: number;
  width: number;
  height: number;
  /** Restaurant ki chuni hui asal file ka size (bytes). */
  originalBytes: number;
}

export const RESTAURANT_IMAGE_MAX_PX = 640;
export const RESTAURANT_IMAGE_TARGET_BYTES = 50 * 1024;
export const RESTAURANT_IMAGE_MAX_FILE_BYTES = 20 * 1024 * 1024;

const RESTAURANT_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
];

function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.split(",")[1] || "";
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

async function decodeImageFile(
  file: File,
): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  // createImageBitmap EXIF orientation khud theek kar deta hai (phone ki
  // ulti pic seedhi ho jati hai). Na chale to <img> wala purana tareeka.
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      } as ImageBitmapOptions);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      /* neeche wala tareeka try karo */
    }
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("decode-failed"));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      close: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function compressRestaurantImage(
  file: File,
): Promise<CompressedRestaurantImage> {
  const type = (file.type || "").toLowerCase();
  const nameLooksImage = /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name || "");
  if ((type && !RESTAURANT_IMAGE_TYPES.includes(type)) || (!type && !nameLooksImage)) {
    throw new Error(
      "Ye tasveer wali file nahi hai. Phone ki gallery se JPG ya PNG wali pic chunein.",
    );
  }
  if (file.size > RESTAURANT_IMAGE_MAX_FILE_BYTES) {
    throw new Error(
      "Ye pic boht bari hai (20 MB se zyada). Koi chhoti pic chunein, ya pic ka screenshot le kar wo lagayein.",
    );
  }
  if (file.size === 0) {
    throw new Error("Ye file khali hai. Koi aur pic chunein.");
  }

  let decoded: Awaited<ReturnType<typeof decodeImageFile>>;
  try {
    decoded = await decodeImageFile(file);
  } catch {
    throw new Error(
      "Ye pic khul nahi rahi. JPG ya PNG wali pic chunein, ya pic ka screenshot le kar wo lagayein.",
    );
  }

  try {
    const { source, width: srcW, height: srcH } = decoded;
    if (!srcW || !srcH) {
      throw new Error("Ye pic khul nahi rahi. Koi aur pic chunein.");
    }

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Pic chhoti nahi ho saki. Dobara try karein.");
    }

    const dimensionSteps = [640, 560, 480, 400, 320];
    const qualitySteps = [0.82, 0.74, 0.66, 0.58, 0.5, 0.42];
    // WebP sab se halka hai; purane browser me toDataURL chup chaap PNG
    // de deta hai — pehli encode par prefix dekh kar JPEG par chale jate
    // hain.
    let mime = "image/webp";
    let best: CompressedRestaurantImage | null = null;

    for (const maxPx of dimensionSteps) {
      const scale = Math.min(1, maxPx / Math.max(srcW, srcH));
      const width = Math.max(1, Math.round(srcW * scale));
      const height = Math.max(1, Math.round(srcH * scale));
      canvas.width = width;
      canvas.height = height;
      // Safed background: transparent PNG JPEG me kaali na ho jaye.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, 0, 0, width, height);

      for (const quality of qualitySteps) {
        let dataUrl = canvas.toDataURL(mime, quality);
        if (mime === "image/webp" && !dataUrl.startsWith("data:image/webp")) {
          mime = "image/jpeg";
          dataUrl = canvas.toDataURL(mime, quality);
        }
        const bytes = dataUrlBytes(dataUrl);
        if (!best || bytes < best.bytes) {
          best = { dataUrl, bytes, width, height, originalBytes: file.size };
        }
        if (bytes <= RESTAURANT_IMAGE_TARGET_BYTES) {
          return { dataUrl, bytes, width, height, originalBytes: file.size };
        }
      }
      // Is size par target nahi mila — agla chhota size try karo.
    }

    if (!best) {
      throw new Error("Pic chhoti nahi ho saki. Dobara try karein.");
    }
    // 320px + sab se kam quality par bhi target se upar ho to bhi sab se
    // halki wali hi save hoti hai (aam tor par ye 50KB se neeche hoti
    // hai) — panel asal KB likh kar dikha deta hai.
    return best;
  } finally {
    decoded.close();
  }
}
