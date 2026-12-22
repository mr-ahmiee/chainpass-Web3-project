// Cuts a person out of a photo with a small AI model that runs in this browser (MediaPipe Selfie Segmentation, Apache-2.0).
// It is free, needs no account, and the photo is not sent anywhere for this step.

const FOLDER = "/segmentation/";
const TIMEOUT = 45000;
let loading = null;

function loadScript() {
  loading ||= new Promise((resolve, reject) => {
    if (window.SelfieSegmentation) return resolve();
    const script = document.createElement("script");
    script.src = `${FOLDER}selfie_segmentation.js`;
    script.onload = resolve;
    script.onerror = () => { loading = null; script.remove(); reject(new Error("not loaded")); };
    return document.head.append(script);
  });
  return loading;
}

const canvasOf = (width, height) => Object.assign(document.createElement("canvas"), { width, height });

/** How sure the model is that each point belongs to a person, on a small grid */
async function findPerson(image, width, height) {
  await loadScript();
  const model = new window.SelfieSegmentation({ locateFile: (file) => FOLDER + file });
  try {
    model.setOptions({ modelSelection: 0, selfieMode: false });
    const result = new Promise((resolve) => model.onResults(resolve));
    await model.send({ image });
    const { segmentationMask } = await result;
    const context = canvasOf(width, height).getContext("2d", { willReadFrequently: true });
    context.drawImage(segmentationMask, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);
    return Float32Array.from({ length: width * height }, (_, i) => data[i * 4 + 3] / 255);
  } finally {
    model.close();
  }
}

/** Keeps the largest shape and any other at least a quarter of its size, which drops stray specks */
function dropSpecks(mask, width) {
  const group = new Int32Array(mask.length), sizes = [0];
  for (let start = 0; start < mask.length; start++) {
    if (group[start] || mask[start] < 0.5) continue;
    const id = sizes.length, stack = [start];
    let size = 0;
    group[start] = id;
    while (stack.length) {
      const i = stack.pop(), x = i % width;
      size++;
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (j >= 0 && j < mask.length && !group[j] && mask[j] >= 0.5) { group[j] = id; stack.push(j); }
      }
    }
    sizes.push(size);
  }
  const largest = Math.max(...sizes);
  return { size: largest / mask.length, mask: mask.map((v, i) => (sizes[group[i]] >= largest / 4 && group[i] ? v : 0)) };
}

const NOT_FOUND = "No person was found in this image. Use a clear photo of the artist, or turn off the cut-out.";

/**
 * @param {ImageBitmap} image
 * @returns {Promise<string>} PNG with a transparent background, base64, cropped to the person
 */
export async function cutOutPerson(image) {
  const grid = 360 / Math.max(image.width, image.height);
  const gw = Math.max(1, Math.round(image.width * grid)), gh = Math.max(1, Math.round(image.height * grid));
  const found = await Promise.race([
    findPerson(image, gw, gh),
    new Promise((_, reject) => setTimeout(() => reject(new Error("too slow")), TIMEOUT)),
  ]).catch(() => { throw new Error("The cut-out did not work on this device. Try a computer, or turn off the cut-out."); });
  const { size, mask } = dropSpecks(found, gw);
  if (size < 0.03) throw new Error(NOT_FOUND);

  // A tighter edge than the model gives, so less of the old background shows
  const small = canvasOf(gw, gh), pixels = new ImageData(gw, gh);
  let left = gw, right = 0, top = gh, bottom = 0;
  mask.forEach((value, i) => {
    const alpha = Math.min(1, Math.max(0, (value - 0.55) / 0.3));
    pixels.data[i * 4 + 3] = Math.round(alpha * 255);
    if (alpha > 0.5) {
      const x = i % gw, y = Math.floor(i / gw);
      left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
    }
  });
  if (right <= left || bottom <= top) throw new Error(NOT_FOUND);
  small.getContext("2d").putImageData(pixels, 0, 0);

  // Sized for the ticket: about 900 pixels high
  const crop = { x: left / grid, y: top / grid, w: (right - left) / grid, h: (bottom - top) / grid };
  const scale = Math.min(1100 / crop.w, 900 / crop.h);
  const canvas = canvasOf(Math.round(crop.w * scale), Math.round(crop.h * scale));
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.filter = "blur(1.5px)";
  context.drawImage(small, left, top, right - left, bottom - top, 0, 0, canvas.width, canvas.height);
  context.filter = "none";
  context.globalCompositeOperation = "source-in";
  context.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png").split(",")[1];
}
