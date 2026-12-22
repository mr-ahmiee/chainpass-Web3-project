// Background artwork for events without a poster. Each theme has its own shapes and colours.
// art(random, w, h) returns SVG shapes that fill a w by h area. `random` is seeded, so the same event always looks the same.

const range = (n) => Array.from({ length: n }, (_, i) => i);
const f = (n) => n.toFixed(1);

/** Small seeded generator (mulberry32) */
function createRandom(seedHex) {
  let a = parseInt(seedHex.slice(0, 8), 16) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, between: (min, max) => min + next() * (max - min), pick: (list) => list[Math.floor(next() * list.length)] };
}

const linear = (id, stops, angle = "x1='0' y1='0' x2='0' y2='1'") =>
  `<linearGradient id="${id}" ${angle}>${stops.map(([at, color, opacity = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${opacity}"/>`).join("")}</linearGradient>`;
const radial = (id, stops) => linear(id, stops, "").replace(/linearGradient/g, "radialGradient");
const glow = (x, y, r, id) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#${id})"/>`;

function stars(r, w, h, count, color) {
  return range(count).map(() => `<circle cx="${f(r.between(0, w))}" cy="${f(r.between(0, h))}" r="${f(r.between(0.8, 2.8))}" fill="${color}" opacity="${f(r.between(0.2, 0.9))}"/>`).join("");
}

/** Spotlights over a crowd */
function stage(r, w, h) {
  const colors = ["#ff3d9a", "#8b5cff", "#31d7ff", "#ffb03a"];
  const beams = range(9).map((i) => {
    const x = (w / 8) * i + r.between(-20, 20);
    const reach = r.between(-0.35, 0.35) * w;
    const spread = r.between(0.05, 0.1) * w;
    return `<path d="M${f(x - 5)} 0L${f(x + 5)} 0L${f(x + reach + spread)} ${h}L${f(x + reach - spread)} ${h}Z" fill="url(#beam${i % 4})"/><circle cx="${f(x)}" cy="6" r="13" fill="#fff"/>`;
  }).join("");
  const crowd = (y, size, color) => range(Math.ceil(w / size) + 2).map((i) => {
    const x = i * size + r.between(-size / 4, size / 4), top = y + r.between(-size / 3, size / 3);
    const arm = r.next() < 0.4 ? `<path d="M${f(x + size * 0.2)} ${f(top + size * 0.6)}L${f(x + size * r.between(0.15, 0.5))} ${f(top - size * 0.9)}" stroke="${color}" stroke-width="${f(size * 0.2)}" stroke-linecap="round"/>` : "";
    return `<circle cx="${f(x)}" cy="${f(top)}" r="${f(size * 0.3)}" fill="${color}"/><path d="M${f(x - size * 0.6)} ${h}V${f(top + size * 0.75)}a${f(size * 0.6)} ${f(size * 0.42)} 0 0 1 ${f(size * 1.2)} 0V${h}Z" fill="${color}"/>${arm}`;
  }).join("");
  return `<defs>${linear("sky", [[0, "#1c0b45"], [0.55, "#4a1273"], [1, "#c1206f"]])}${colors.map((c, i) => linear(`beam${i}`, [[0, c, 0.85], [1, c, 0]])).join("")}${radial("hot", [[0, "#ffd9f1", 0.95], [0.35, "#ff5fb3", 0.6], [1, "#ff5fb3", 0]])}</defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${glow(w / 2, h * 0.86, w * 0.42, "hot")}${beams}${stars(r, w, h * 0.6, 60, "#fff")}
    ${crowd(h * 0.8, w * 0.062, "#35104f")}${crowd(h * 0.9, w * 0.085, "#150725")}`;
}

/** Northern lights over mountains */
function aurora(r, w, h) {
  const ribbon = (i) => {
    const y = h * (0.16 + i * 0.1), a = r.between(0.05, 0.11) * h, shift = r.between(0, 6);
    const points = range(25).map((k) => [(w / 24) * k, y + Math.sin(k / 3.2 + shift) * a + Math.sin(k / 1.7 + shift) * a * 0.3]);
    const top = points.map(([x, yy]) => `${f(x)} ${f(yy)}`).join("L");
    return `<path d="M${top}L${w} ${f(y + h * 0.42)}L0 ${f(y + h * 0.42)}Z" fill="url(#ribbon${i})"/>`;
  };
  const ridge = (base, height, color) => {
    let d = `M0 ${h}L0 ${f(base)}`;
    const step = w / 9;
    for (let i = 0; i <= 9; i++) d += `L${f(i * step + r.between(0, step * 0.5))} ${f(base - (i % 2 ? height * r.between(0.6, 1) : height * r.between(0, 0.3)))}`;
    return `<path d="${d}L${w} ${f(base)}L${w} ${h}Z" fill="${color}"/>`;
  };
  return `<defs>${linear("sky", [[0, "#04122b"], [0.6, "#0a3a5a"], [1, "#12807d"]])}${["#3dffc8", "#22c6ff", "#9b6bff"].map((c, i) => linear(`ribbon${i}`, [[0, c, 0.75], [0.35, c, 0.28], [1, c, 0]])).join("")}${radial("moon", [[0, "#fffbe8"], [0.28, "#fff3c4"], [0.3, "#fff3c4", 0.25], [1, "#fff3c4", 0]])}</defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${stars(r, w, h * 0.7, 130, "#e7fbff")}${range(3).map(ribbon).join("")}
    ${glow(r.between(0.6, 0.82) * w, h * 0.24, w * 0.11, "moon")}${ridge(h * 0.86, h * 0.28, "#0c4a5c")}${ridge(h * 0.94, h * 0.22, "#073246")}${ridge(h, h * 0.14, "#041d2e")}`;
}

/** Sun with rays over dunes */
function sunrise(r, w, h) {
  const cx = w * r.between(0.4, 0.6), cy = h * 0.6, turn = r.between(0, 0.2);
  const rays = range(28).map((i) => {
    const a = (Math.PI * 2 * i) / 28 + turn, b = a + Math.PI / 28, d = w * 1.3;
    return `<path d="M${f(cx)} ${f(cy)}L${f(cx + Math.cos(a) * d)} ${f(cy + Math.sin(a) * d)}L${f(cx + Math.cos(b) * d)} ${f(cy + Math.sin(b) * d)}Z" fill="#ffd36b" opacity="0.22"/>`;
  }).join("");
  const sun = w * 0.2;
  const bands = range(5).map((i) => `<rect x="${f(cx - sun)}" y="${f(cy + sun * (0.12 + i * 0.17))}" width="${f(sun * 2)}" height="${f(3 + i * 4)}" fill="#e2446b"/>`).join("");
  const dune = (y, color) => {
    const a = r.between(0.03, 0.08) * h, b = r.between(0.03, 0.08) * h;
    return `<path d="M0 ${f(y)}C${f(w * 0.25)} ${f(y - a * 2)} ${f(w * 0.35)} ${f(y + a)} ${f(w * 0.55)} ${f(y)}S${f(w * 0.85)} ${f(y - b * 2)} ${w} ${f(y + b)}V${h}H0Z" fill="${color}"/>`;
  };
  const birds = range(7).map(() => { const x = r.between(0.08, 0.92) * w, y = r.between(0.14, 0.34) * h, s = r.between(8, 18); return `<path d="M${f(x - s)} ${f(y - s * 0.4)}Q${f(x - s * 0.4)} ${f(y - s * 0.6)} ${f(x)} ${f(y)}Q${f(x + s * 0.4)} ${f(y - s * 0.6)} ${f(x + s)} ${f(y - s * 0.4)}" fill="none" stroke="#5b1746" stroke-width="3.5" stroke-linecap="round"/>`; }).join("");
  return `<defs>${linear("sky", [[0, "#6a1b6e"], [0.42, "#e2446b"], [0.78, "#ff9d45"], [1, "#ffd36b"]])}${linear("sun", [[0, "#fff6cf"], [1, "#ffb62e"]])}</defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${rays}<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(sun * 1.22)}" fill="#ffe6a3" opacity="0.28"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(sun)}" fill="url(#sun)"/>${bands}${birds}
    ${dune(h * 0.78, "#a32a5f")}${dune(h * 0.87, "#6b1a55")}${dune(h * 0.95, "#38103c")}`;
}

/** Eight-pointed star tiles */
function mosaic(r, w, h) {
  const size = w / 8, colors = ["#0fb5a6", "#f5b83d", "#e8543f", "#2c6bd6", "#f3e6c8", "#0b7f86"];
  const star = (cx, cy, s, turn = 0) => range(16).map((i) => { const a = (Math.PI * i) / 8 + turn, d = i % 2 ? s * 0.76 : s; return `${f(cx + Math.cos(a) * d)} ${f(cy + Math.sin(a) * d)}`; }).join(" ");
  const tiles = range(Math.ceil(h / size) + 1).flatMap((row) => range(9).map((col) => {
    const cx = col * size, cy = row * size, [a, b] = [r.pick(colors), r.pick(colors)];
    return `<polygon points="${star(cx, cy, size * 0.53)}" fill="${a}"/><polygon points="${star(cx, cy, size * 0.37, Math.PI / 8)}" fill="#0b1f3f"/><polygon points="${star(cx, cy, size * 0.28)}" fill="${b}"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(size * 0.09)}" fill="#fff4d6"/>
      <path d="M${f(cx + size / 2)} ${f(cy + size * 0.24)}L${f(cx + size * 0.76)} ${f(cy + size / 2)}L${f(cx + size / 2)} ${f(cy + size * 0.76)}L${f(cx + size * 0.24)} ${f(cy + size / 2)}Z" fill="${r.pick(["#f5b83d", "#0fb5a6"])}"/><circle cx="${f(cx + size / 2)}" cy="${f(cy + size / 2)}" r="${f(size * 0.1)}" fill="#0b1f3f"/>`;
  })).join("");
  return `<defs>${radial("shine", [[0, "#fff1c4", 0.5], [1, "#fff1c4", 0]])}</defs><rect width="${w}" height="${h}" fill="#12305e"/>${tiles}${glow(w * r.between(0.3, 0.7), h * 0.32, w * 0.5, "shine")}`;
}

/** Record and equalizer */
function pulse(r, w, h) {
  const cx = w * r.between(0.62, 0.72), cy = h * 0.44, big = w * 0.34;
  const rings = range(13).map((i) => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(big * (1 - i * 0.05))}" fill="${i ? "none" : "#0a0f2c"}" stroke="${i % 3 ? "#23307a" : "#4f6bff"}" stroke-width="${i % 3 ? 3 : 5}"/>`).join("");
  const bars = 34, gap = w / bars;
  const eq = range(bars).map((i) => {
    const level = h * (0.12 + 0.42 * Math.abs(Math.sin(i / 3.1 + r.between(0, 0.7))) * r.between(0.55, 1));
    return `<rect x="${f(i * gap + gap * 0.16)}" y="${f(h - level)}" width="${f(gap * 0.68)}" height="${f(level)}" rx="${f(gap * 0.3)}" fill="url(#bar)"/>`;
  }).join("");
  return `<defs>${linear("sky", [[0, "#0b1040"], [1, "#2a1a8a"]], "x1='0' y1='0' x2='1' y2='1'")}${linear("bar", [[0, "#ffef5e"], [0.35, "#ff4fa0"], [1, "#6a35ff"]])}${radial("hot", [[0, "#22e0ff", 0.75], [1, "#22e0ff", 0]])}${linear("label", [[0, "#ff4fa0"], [1, "#ffb03a"]])}</defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${glow(cx, cy, w * 0.52, "hot")}${rings}<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(big * 0.33)}" fill="url(#label)"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(big * 0.05)}" fill="#0a0f2c"/>
    <path d="M${f(cx + big * 1.05)} ${f(cy - big * 0.95)}L${f(cx + big * 0.72)} ${f(cy + big * 0.1)}L${f(cx + big * 0.42)} ${f(cy + big * 0.36)}" fill="none" stroke="#e8ecff" stroke-width="${f(w * 0.011)}" stroke-linecap="round" stroke-linejoin="round"/>${eq}`;
}

/** Theatre curtain */
function velvet(r, w, h) {
  const folds = 22, fold = w / folds;
  const curtain = range(folds).map((i) => `<rect x="${f(i * fold)}" width="${f(fold + 1)}" height="${h}" fill="url(#fold${i % 2})"/>`).join("");
  const swag = range(4).map((i) => { const x = (w / 4) * i, d = h * r.between(0.24, 0.3); return `<path d="M${f(x)} 0H${f(x + w / 4)}Q${f(x + w / 8)} ${f(d * 2)} ${f(x)} 0Z" fill="url(#swag)" stroke="#f2c55c" stroke-width="6"/>${range(9).map((k) => { const t = (k + 0.5) / 9, y = 4 * t * (1 - t) * d; return `<path d="M${f(x + (w / 4) * t)} ${f(y)}v${f(h * 0.045)}" stroke="#f2c55c" stroke-width="5" stroke-linecap="round"/>`; }).join("")}`; }).join("");
  const dust = range(46).map(() => `<circle cx="${f(r.between(0, w))}" cy="${f(r.between(h * 0.3, h))}" r="${f(r.between(1.5, 6))}" fill="#ffdf94" opacity="${f(r.between(0.15, 0.7))}"/>`).join("");
  return `<defs>${linear("fold0", [[0, "#4a0618"], [0.5, "#c01f45"], [1, "#5b0a20"]], "x1='0' y1='0' x2='1' y2='0'")}${linear("fold1", [[0, "#5b0a20"], [0.5, "#96163a"], [1, "#4a0618"]], "x1='0' y1='0' x2='1' y2='0'")}${linear("swag", [[0, "#7d1030"], [1, "#d02a50"]])}${radial("spot", [[0, "#ffe9b8", 0.75], [0.5, "#ffb86b", 0.28], [1, "#ffb86b", 0]])}</defs>
    ${curtain}${glow(w * r.between(0.4, 0.6), h * 0.58, w * 0.42, "spot")}${swag}${dust}`;
}

// panel: ticket stub. accent: labels and lines on it.
const THEMES = {
  stage: { label: "Stage lights", art: stage, panel: "#1a0a33", accent: "#ff7cc0", font: "Bebas Neue" },
  aurora: { label: "Aurora", art: aurora, panel: "#06203a", accent: "#4be3c6", font: "Manrope" },
  sunrise: { label: "Sunrise", art: sunrise, panel: "#38103c", accent: "#ffb95e", font: "Bebas Neue" },
  mosaic: { label: "Mosaic", art: mosaic, panel: "#0b1f3f", accent: "#f5b83d", font: "Playfair Display" },
  pulse: { label: "Pulse", art: pulse, panel: "#0d1140", accent: "#5fd4ff", font: "Bebas Neue" },
  velvet: { label: "Velvet", art: velvet, panel: "#35061a", accent: "#f2c55c", font: "Playfair Display" },
};

module.exports = { THEMES, createRandom, linear, radial };
