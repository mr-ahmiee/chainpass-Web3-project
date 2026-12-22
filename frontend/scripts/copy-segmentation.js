// Copies the person cut-out model into public/, so it is served by ChainPass itself and no image leaves the browser
const fs = require("fs");
const path = require("path");

const from = path.dirname(require.resolve("@mediapipe/selfie_segmentation/package.json"));
const to = path.join(__dirname, "..", "public", "segmentation");
fs.mkdirSync(to, { recursive: true });
for (const name of [
  "selfie_segmentation.js", "selfie_segmentation.binarypb", "selfie_segmentation.tflite",
  "selfie_segmentation_solution_simd_wasm_bin.js", "selfie_segmentation_solution_simd_wasm_bin.wasm", "selfie_segmentation_solution_simd_wasm_bin.data",
  "selfie_segmentation_solution_wasm_bin.js", "selfie_segmentation_solution_wasm_bin.wasm",
]) fs.copyFileSync(path.join(from, name), path.join(to, name));
