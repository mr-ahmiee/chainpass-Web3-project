import { cutOutPerson } from "./cutout";

const MAX_SIDE = 1600;

/** Opens a chosen or downloaded image. Works for anything this browser can show. */
export async function openImage(blob) {
  const bitmap = await createImageBitmap(blob).catch(() => null);
  if (!bitmap) throw new Error("This file is not an image your browser can open. Use a JPEG or PNG.");
  if (bitmap.width < 300 || bitmap.height < 300) throw new Error("This image is too small. Use one that is at least 300 pixels wide and high.");
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1) return bitmap;
  return createImageBitmap(bitmap, { resizeWidth: Math.round(bitmap.width * scale), resizeHeight: Math.round(bitmap.height * scale), resizeQuality: "high" });
}

/**
 * The image to upload, as base64: a JPEG of the whole picture, or a PNG of only the person.
 * Drawing it again also drops hidden data such as the place a photo was taken.
 */
export async function preparePoster(image, cutout) {
  if (cutout) return cutOutPerson(image);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff"; // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.88).split(",")[1];
}
