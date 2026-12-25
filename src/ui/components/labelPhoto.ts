import type { LabelPhoto } from "../../application/labelScan";

/**
 * GRAYSON-LABEL-SCAN-001 default 2: the photo is shrunk on the phone before it is sent. A label's small print still
 * reads at 1280 px on the long side (about 1,500 image tokens, a fraction of a cent on the everyday model); a phone
 * photo is 4,000 px or more. JPEG at 0.85. Nothing here is stored: the result is handed straight to the reader.
 */
export const LABEL_PHOTO_LONG_SIDE = 1280;

export async function shrinkLabelPhoto(file: Blob, longSide = LABEL_PHOTO_LONG_SIDE): Promise<LabelPhoto> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, longSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("PHOTO_UNREADABLE");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    return { base64: dataUrl.slice(dataUrl.indexOf(",") + 1), mediaType: "image/jpeg" };
  } finally {
    bitmap.close();
  }
}
