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

/** Arches, lanterns and musicians */
function mehfil(r, w, h) {
  const arch = (cx, half, top, fill, stroke) => {
    const spring = top + half * 1.15;
    return `<path d="M${f(cx - half)} ${h}V${f(spring)}C${f(cx - half)} ${f(top + half * 0.45)} ${f(cx - half * 0.28)} ${f(top + half * 0.3)} ${f(cx)} ${f(top)}C${f(cx + half * 0.28)} ${f(top + half * 0.3)} ${f(cx + half)} ${f(top + half * 0.45)} ${f(cx + half)} ${f(spring)}V${h}Z" fill="${fill}" ${stroke ? `stroke="${stroke}" stroke-width="${f(w * 0.006)}"` : ""}/>`;
  };
  const arches = [0.17, 0.5, 0.83].map((x, i) => {
    const half = w * (i === 1 ? 0.185 : 0.13), top = h * (i === 1 ? 0.07 : 0.2);
    return arch(w * x, half * 1.12, top - h * 0.035, "#7a3b12") + arch(w * x, half, top, "url(#door)", "#f6c560") + arch(w * x, half * 0.9, top + h * 0.035, "none", "#f6c560");
  }).join("");
  const lantern = (x, drop, s) => `<path d="M${f(x)} 0V${f(drop)}" stroke="#f6c560" stroke-width="2.5"/>${glow(x, drop + s, s * 3.2, "lamp")}
    <path d="M${f(x - s * 0.5)} ${f(drop)}h${f(s)}l${f(s * 0.35)} ${f(s * 0.7)}l${f(-s * 0.45)} ${f(s * 1.3)}h${f(-s * 0.8)}l${f(-s * 0.45)} ${f(-s * 1.3)}Z" fill="${r.pick(["#ff9d3c", "#ffcf5c", "#ff6f61"])}" stroke="#7a3b12" stroke-width="3"/><path d="M${f(x)} ${f(drop)}v${f(s * 2)}" stroke="#7a3b12" stroke-width="2.5"/>`;
  const lamps = [0.06, 0.335, 0.665, 0.94, 0.25, 0.75].map((x, i) => lantern(w * x, h * r.between(0.1, 0.2) * (i > 3 ? 0.5 : 1.3), w * (i > 3 ? 0.014 : 0.021))).join("");
  const person = (x, s, cap) => {
    const y = h * 0.86;
    return `<path d="M${f(x - s * 1.25)} ${f(y)}Q${f(x - s * 1.1)} ${f(y - s * 1.75)} ${f(x)} ${f(y - s * 1.85)}Q${f(x + s * 1.1)} ${f(y - s * 1.75)} ${f(x + s * 1.25)} ${f(y)}Z" fill="#2a0d12"/><circle cx="${f(x)}" cy="${f(y - s * 2.35)}" r="${f(s * 0.52)}" fill="#2a0d12"/>${cap ? `<path d="M${f(x - s * 0.55)} ${f(y - s * 2.5)}Q${f(x)} ${f(y - s * 3.45)} ${f(x + s * 0.55)} ${f(y - s * 2.5)}Z" fill="#f6c560"/>` : ""}
      <path d="M${f(x + s * 0.7)} ${f(y - s * 1.35)}L${f(x + s * r.between(1.1, 1.5))} ${f(y - s * r.between(1.9, 2.7))}" stroke="#2a0d12" stroke-width="${f(s * 0.36)}" stroke-linecap="round"/>`;
  };
  const s = w * 0.042, y = h * 0.86;
  const people = [0.24, 0.37, 0.5, 0.63, 0.76].map((x, i) => person(w * x, s * (i === 2 ? 1.18 : 1), i % 2 === 0)).join("");
  const harmonium = (x) => `<rect x="${f(x - s * 1.05)}" y="${f(y - s * 0.95)}" width="${f(s * 2.1)}" height="${f(s * 1.05)}" rx="6" fill="#8b4513" stroke="#f6c560" stroke-width="3"/><rect x="${f(x - s * 0.9)}" y="${f(y - s * 0.8)}" width="${f(s * 1.8)}" height="${f(s * 0.32)}" fill="#fff4d6"/>${range(8).map((i) => `<path d="M${f(x - s * 0.8 + i * s * 0.22)} ${f(y - s * 0.8)}v${f(s * 0.18)}" stroke="#2a0d12" stroke-width="4"/>`).join("")}`;
  const tabla = (x) => `<path d="M${f(x - s * 0.5)} ${f(y - s * 0.75)}h${f(s)}l${f(-s * 0.12)} ${f(s * 0.8)}h${f(-s * 0.76)}Z" fill="#c0561f" stroke="#f6c560" stroke-width="3"/><ellipse cx="${f(x)}" cy="${f(y - s * 0.75)}" rx="${f(s * 0.5)}" ry="${f(s * 0.17)}" fill="#fff4d6"/><ellipse cx="${f(x)}" cy="${f(y - s * 0.75)}" rx="${f(s * 0.2)}" ry="${f(s * 0.07)}" fill="#2a0d12"/>`;
  return `<defs>${linear("sky", [[0, "#3b0d1f"], [0.6, "#7d1f2c"], [1, "#b8451f"]])}${linear("door", [[0, "#ffb347"], [0.55, "#ff8a3d"], [1, "#d1495b"]])}${radial("lamp", [[0, "#ffe9a8", 0.95], [0.3, "#ffb347", 0.45], [1, "#ffb347", 0]])}${linear("floor", [[0, "#8c1c3a"], [1, "#4a0c24"]])}</defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${arches}${lamps}${people}<rect y="${f(y)}" width="${w}" height="${f(h - y)}" fill="url(#floor)"/>
    ${harmonium(w * 0.5)}${harmonium(w * 0.31)}${tabla(w * 0.66)}${tabla(w * 0.71)}${range(24).map((i) => `<path d="M${f((w / 24) * (i + 0.5))} ${f(y + h * 0.025)}l${f(w * 0.012)} ${f(h * 0.03)}l${f(-w * 0.012)} ${f(h * 0.03)}l${f(-w * 0.012)} ${f(-h * 0.03)}Z" fill="${i % 2 ? "#f6c560" : "#ff8a3d"}"/>`).join("")}`;
}

/** Jets over a glowing grid, for technology events */
function nexus(r, w, h) {
  const horizon = h * 0.62;
  const grid = range(23).map((i) => {
    const from = w / 2 + (i - 11) * w * 0.03, to = w / 2 + (i - 11) * w * 0.17;
    // Lines end at the side of the picture: the renderer crashes on shapes that reach far outside it
    const part = Math.min(1, to < 0 ? from / (from - to) : to > w ? (w - from) / (to - from) : 1);
    return `<path d="M${f(from)} ${f(horizon)}L${f(from + (to - from) * part)} ${f(horizon + (h - horizon) * part)}" stroke="#22e0ff" stroke-width="2" stroke-opacity="0.55"/>`;
  }).join("")
    + range(9).map((i) => { const y = horizon + (h - horizon) * (i / 8) ** 2; return `<path d="M0 ${f(y)}H${w}" stroke="#22e0ff" stroke-width="2" stroke-opacity="${f(0.25 + i * 0.07)}"/>`; }).join("");
  const nodes = range(15).map(() => [r.between(0.03, 0.97) * w, r.between(0.05, 0.55) * h]);
  const net = nodes.map(([x, y], i) => nodes.slice(i + 1).filter(([a, b]) => Math.hypot(a - x, b - y) < w * 0.24).map(([a, b]) => `<path d="M${f(x)} ${f(y)}L${f(a)} ${f(b)}" stroke="#7c9bff" stroke-width="1.8" stroke-opacity="0.45"/>`).join("")).join("")
    + nodes.map(([x, y]) => `${glow(x, y, w * 0.022, "node")}<circle cx="${f(x)}" cy="${f(y)}" r="${f(r.between(3, 6))}" fill="#dff8ff"/>`).join("");
  const jet = (x, y, s, tone) => `<g transform="translate(${f(x)} ${f(y)}) rotate(-24) scale(${f(s)})"><path d="M-330 -9L-40 -5V5L-330 9Z" fill="url(#trail)"/><path d="M95 0L40 -9L12 -10L-22 -52L-38 -52L-22 -11L-46 -10L-60 -27L-70 -27L-62 0L-70 27L-60 27L-46 10L-22 11L-38 52L-22 52L12 10L40 9Z" fill="${tone}" stroke="#0a1a3f" stroke-width="2"/><path d="M42 -4L64 0L42 4Z" fill="#22e0ff"/></g>`;
  const k = w / 1000, sway = r.between(-0.03, 0.03) * w;
  return `<defs>${linear("sky", [[0, "#050b26"], [0.5, "#132a78"], [0.62, "#5a3fd6"], [0.621, "#071436"], [1, "#030817"]])}${radial("sun", [[0, "#ffffff", 0.95], [0.25, "#7ee8ff", 0.7], [1, "#5a3fd6", 0]])}${radial("node", [[0, "#7ee8ff", 0.8], [1, "#7ee8ff", 0]])}${linear("trail", [[0, "#7ee8ff", 0], [1, "#ffffff", 0.9]], "x1='0' y1='0' x2='1' y2='0'")}</defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${stars(r, w, h * 0.55, 90, "#cfe6ff")}${glow(w / 2 + sway, horizon, w * 0.34, "sun")}<rect y="${f(horizon)}" width="${w}" height="${f(h - horizon)}" fill="#050f2c" opacity="0.9"/>${grid}${net}
    ${jet(w * 0.66 + sway, h * 0.27, 1.75 * k, "#f3f7ff")}${jet(w * 0.42 + sway, h * 0.4, 1.15 * k, "#c9d6ff")}${jet(w * 0.86 + sway, h * 0.47, 0.95 * k, "#a9bdf5")}`;
}

/** Cricket under floodlights */
function stadium(r, w, h) {
  const light = (x, side) => `<path d="M${f(x)} ${f(h * 0.6)}L${f(x)} ${f(h * 0.16)}" stroke="#0b2230" stroke-width="${f(w * 0.009)}"/><path d="M${f(x)} ${f(h * 0.13)}L${f(x + side * w * 0.62)} ${f(h * 0.95)}L${f(x + side * w * 0.2)} ${f(h * 0.95)}Z" fill="url(#ray)" opacity="0.5"/>
    <rect x="${f(x - w * 0.05)}" y="${f(h * 0.055)}" width="${f(w * 0.1)}" height="${f(h * 0.13)}" rx="6" fill="#0b2230"/>${range(12).map((i) => `<circle cx="${f(x - w * 0.037 + (i % 4) * w * 0.0247)}" cy="${f(h * 0.083 + Math.floor(i / 4) * h * 0.037)}" r="${f(w * 0.0085)}" fill="#fffbe0"/>`).join("")}${glow(x, h * 0.12, w * 0.13, "lamp")}`;
  const seats = range(5).flatMap((row) => range(56).map((i) => {
    const x = (w / 56) * (i + 0.5 * (row % 2)), y = h * (0.44 + row * 0.034) - Math.sin((x / w) * Math.PI) * h * 0.04;
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(w * 0.0072)}" fill="${r.pick(["#ffffff", "#2fbf71", "#ffd23f", "#ff6b5e", "#5fb4ff", "#0f6b47"])}" opacity="0.9"/>`;
  })).join("");
  const px = w * 0.5, py = h * 0.8, s = w * 0.05;
  const stumps = `${[-0.55, 0, 0.55].map((d) => `<rect x="${f(px + d * s - s * 0.09)}" y="${f(py - s * 2.3)}" width="${f(s * 0.18)}" height="${f(s * 2.3)}" rx="4" fill="#ffe3a3" stroke="#8a5a1c" stroke-width="2"/>`).join("")}<rect x="${f(px - s * 0.7)}" y="${f(py - s * 2.44)}" width="${f(s * 0.66)}" height="${f(s * 0.15)}" rx="4" fill="#fff"/><rect x="${f(px + s * 0.04)}" y="${f(py - s * 2.44)}" width="${f(s * 0.66)}" height="${f(s * 0.15)}" rx="4" fill="#fff"/>`;
  const bx = w * r.between(0.64, 0.76), by = h * r.between(0.24, 0.36);
  const bat = `<g transform="translate(${f(w * 0.3)} ${f(h * 0.82)}) rotate(28)"><rect x="${f(-s * 0.13)}" y="${f(-s * 4)}" width="${f(s * 0.26)}" height="${f(s * 1.4)}" rx="6" fill="#1b2a4a"/><path d="M${f(-s * 0.42)} ${f(-s * 2.45)}Q0 ${f(-s * 2.9)} ${f(s * 0.42)} ${f(-s * 2.45)}V0Q0 ${f(s * 0.3)} ${f(-s * 0.42)} 0Z" fill="#f0c27b" stroke="#8a5a1c" stroke-width="3"/><path d="M0 ${f(-s * 2.4)}V0" stroke="#d49a4a" stroke-width="5"/></g>`;
  return `<defs>${linear("sky", [[0, "#041c2c"], [0.5, "#0b4f6c"], [1, "#19a974"]])}${linear("grass", [[0, "#1fa35c"], [1, "#0a5a34"]])}${radial("lamp", [[0, "#fffbe0", 0.9], [1, "#fffbe0", 0]])}${linear("ray", [[0, "#fffbe0", 0.6], [1, "#fffbe0", 0]])}</defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${stars(r, w, h * 0.3, 40, "#fff")}<path d="M0 ${f(h * 0.4)}Q${f(w / 2)} ${f(h * 0.32)} ${w} ${f(h * 0.4)}V${f(h * 0.66)}H0Z" fill="#0b2e3d"/>${seats}
    <path d="M0 ${f(h * 0.62)}Q${f(w / 2)} ${f(h * 0.56)} ${w} ${f(h * 0.62)}V${h}H0Z" fill="url(#grass)"/>${range(6).map((i) => `<ellipse cx="${f(w / 2)}" cy="${f(h * 0.86)}" rx="${f(w * (0.18 + i * 0.13))}" ry="${f(h * (0.05 + i * 0.045))}" fill="none" stroke="#35c77a" stroke-width="9" stroke-opacity="0.28"/>`).join("")}
    <path d="M${f(w * 0.43)} ${f(h * 0.64)}H${f(w * 0.57)}L${f(w * 0.66)} ${h}H${f(w * 0.34)}Z" fill="#d8b377"/>${light(w * 0.11, 1)}${light(w * 0.89, -1)}${stumps}${bat}
    <path d="M${f(w * 0.36)} ${f(h * 0.66)}Q${f(w * 0.48)} ${f(h * 0.2)} ${f(bx)} ${f(by)}" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="3 15" stroke-linecap="round"/><circle cx="${f(bx)}" cy="${f(by)}" r="${f(w * 0.021)}" fill="#d62839" stroke="#fff" stroke-width="2"/><path d="M${f(bx - w * 0.012)} ${f(by - w * 0.015)}Q${f(bx + w * 0.004)} ${f(by)} ${f(bx - w * 0.012)} ${f(by + w * 0.015)}" stroke="#fff" stroke-width="3" fill="none"/>`;
}

/** Microphone in front of a brick wall */
function comedy(r, w, h) {
  const bw = w / 11, bh = h / 15;
  const bricks = range(16).flatMap((row) => range(13).map((i) => `<rect x="${f((i - 0.5 * (row % 2)) * bw - bw * 0.5 + 3)}" y="${f(row * bh + 3)}" width="${f(bw - 6)}" height="${f(bh - 6)}" rx="4" fill="${r.pick(["#a63d2f", "#b5483a", "#963428", "#c05544"])}"/>`)).join("");
  const cx = w * 0.5, top = h * 0.3, s = w * 0.05;
  const bulbs = range(13).map((i) => { const t = i / 12, x = t * w, y = h * 0.04 + Math.sin(t * Math.PI * 3) ** 2 * h * 0.06; return `${glow(x, y + 12, w * 0.032, "bulb")}<circle cx="${f(x)}" cy="${f(y + 12)}" r="${f(w * 0.0085)}" fill="#fff3b0"/>`; }).join("");
  const wire = `<path d="M${range(61).map((i) => { const t = i / 60; return `${f(t * w)} ${f(h * 0.04 + Math.sin(t * Math.PI * 3) ** 2 * h * 0.06)}`; }).join("L")}" fill="none" stroke="#2b1210" stroke-width="4"/>`;
  const marks = range(9).map(() => { const x = (r.next() < 0.5 ? r.between(0.06, 0.3) : r.between(0.7, 0.94)) * w, y = r.between(0.25, 0.62) * h; return `<text x="${f(x)}" y="${f(y)}" font-family="Bebas Neue" font-size="${f(r.between(0.05, 0.1) * w)}" fill="${r.pick(["#ffd23f", "#fff", "#5fe0c8"])}" opacity="0.92" transform="rotate(${f(r.between(-20, 20))} ${f(x)} ${f(y)})">HA</text>`; }).join("");
  return `<defs>${radial("spot", [[0, "#fff6d8", 0.95], [0.45, "#ffd98a", 0.5], [1, "#ffd98a", 0]])}${radial("bulb", [[0, "#ffe680", 0.9], [1, "#ffe680", 0]])}${linear("dark", [[0, "#1a0606", 0.25], [0.6, "#1a0606", 0.35], [1, "#1a0606", 0.85]])}${linear("steel", [[0, "#f4f6fb"], [0.5, "#9aa6b8"], [1, "#4a5568"]], "x1='0' y1='0' x2='1' y2='0'")}</defs>
    <rect width="${w}" height="${h}" fill="#4a1a14"/>${bricks}<rect width="${w}" height="${h}" fill="url(#dark)"/>${glow(cx, h * 0.45, w * 0.4, "spot")}${wire}${bulbs}${marks}
    <rect y="${f(h * 0.88)}" width="${w}" height="${f(h * 0.12)}" fill="#3a1c10"/><ellipse cx="${f(cx)}" cy="${f(h * 0.9)}" rx="${f(s * 2)}" ry="${f(s * 0.4)}" fill="#15100f"/>
    <rect x="${f(cx - s * 0.11)}" y="${f(top + s * 2.4)}" width="${f(s * 0.22)}" height="${f(h * 0.9 - top - s * 2.4)}" fill="url(#steel)"/><path d="M${f(cx - s * 0.36)} ${f(top + s * 1.3)}h${f(s * 0.72)}l${f(-s * 0.14)} ${f(s * 1.75)}h${f(-s * 0.44)}Z" fill="#1c2233"/>
    <circle cx="${f(cx)}" cy="${f(top + s * 0.5)}" r="${f(s * 0.86)}" fill="url(#steel)"/>${range(6).map((i) => `<path d="M${f(cx - s * 0.8)} ${f(top + s * (0.02 + i * 0.19))}Q${f(cx)} ${f(top + s * (0.2 + i * 0.19))} ${f(cx + s * 0.8)} ${f(top + s * (0.02 + i * 0.19))}" stroke="#3c465a" stroke-width="2.5" fill="none"/>`).join("")}<rect x="${f(cx - s * 0.9)}" y="${f(top + s * 1.08)}" width="${f(s * 1.8)}" height="${f(s * 0.3)}" rx="8" fill="#ffd23f"/>`;
}

/** Food stalls under string lights */
function bazaar(r, w, h) {
  const stall = (x, sw, colors, icon) => {
    const y = h * 0.46, bh = h * 0.34, n = 6, cw = sw / n;
    return `<rect x="${f(x + sw * 0.04)}" y="${f(y)}" width="${f(sw * 0.92)}" height="${f(bh)}" fill="#3a1d3f"/><rect x="${f(x + sw * 0.08)}" y="${f(y + bh * 0.12)}" width="${f(sw * 0.84)}" height="${f(bh * 0.46)}" fill="url(#warm)"/>${icon(x + sw / 2, y + bh * 0.36, sw * 0.11)}
      <rect x="${f(x)}" y="${f(y + bh * 0.58)}" width="${f(sw)}" height="${f(bh * 0.13)}" rx="5" fill="#ffb35c"/><rect x="${f(x + sw * 0.03)}" y="${f(y + bh * 0.71)}" width="${f(sw * 0.94)}" height="${f(bh * 0.29)}" fill="${colors[0]}"/>
      ${range(n).map((i) => `<path d="M${f(x + i * cw)} ${f(y - h * 0.09)}h${f(cw)}l${f((i - n / 2 + 1) * 3)} ${f(h * 0.11)}a${f(cw / 2)} ${f(cw / 2)} 0 0 1 ${f(-cw - 3)} 0Z" fill="${colors[i % 2]}"/>`).join("")}`;
  };
  const burger = (x, y, s) => `<path d="M${f(x - s)} ${f(y - s * 0.1)}Q${f(x)} ${f(y - s * 1.4)} ${f(x + s)} ${f(y - s * 0.1)}Z" fill="#e79a3f"/><rect x="${f(x - s * 1.05)}" y="${f(y - s * 0.08)}" width="${f(s * 2.1)}" height="${f(s * 0.2)}" rx="6" fill="#58b84a"/><rect x="${f(x - s)}" y="${f(y + s * 0.12)}" width="${f(s * 2)}" height="${f(s * 0.3)}" rx="6" fill="#7a3a1d"/><rect x="${f(x - s)}" y="${f(y + s * 0.44)}" width="${f(s * 2)}" height="${f(s * 0.32)}" rx="8" fill="#e79a3f"/>`;
  const pizza = (x, y, s) => `<path d="M${f(x - s)} ${f(y - s * 0.7)}Q${f(x)} ${f(y - s * 1.15)} ${f(x + s)} ${f(y - s * 0.7)}L${f(x)} ${f(y + s)}Z" fill="#ffd05a" stroke="#c9752b" stroke-width="5"/>${[[-0.35, -0.4], [0.3, -0.45], [0, 0.1]].map(([a, b]) => `<circle cx="${f(x + a * s)}" cy="${f(y + b * s)}" r="${f(s * 0.17)}" fill="#d6402b"/>`).join("")}`;
  const cup = (x, y, s) => `<path d="M${f(x - s * 0.62)} ${f(y - s * 0.6)}h${f(s * 1.24)}l${f(-s * 0.18)} ${f(s * 1.5)}h${f(-s * 0.88)}Z" fill="#fff"/><rect x="${f(x - s * 0.56)}" y="${f(y - s * 0.12)}" width="${f(s * 1.12)}" height="${f(s * 0.42)}" fill="#ff5f7a"/><path d="M${f(x + s * 0.1)} ${f(y - s * 0.6)}l${f(s * 0.3)} ${f(-s * 0.7)}" stroke="#5fe0c8" stroke-width="6" stroke-linecap="round"/>`;
  const strings = [0.06, 0.15].map((base, k) => { const pts = range(41).map((i) => { const t = i / 40; return [t * w, h * (base + 0.09 * Math.abs(Math.sin(t * Math.PI * (2 + k))))]; }); return `<path d="M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}" fill="none" stroke="#2a1033" stroke-width="4"/>${pts.filter((_, i) => i % 2 === 0).map(([x, y]) => `${glow(x, y + 9, w * 0.022, "bulb")}<circle cx="${f(x)}" cy="${f(y + 9)}" r="${f(w * 0.0068)}" fill="${r.pick(["#fff3b0", "#ffd23f", "#ffb0c4", "#b0f0ff"])}"/>`).join("")}`; }).join("");
  const steam = [0.19, 0.5, 0.81].map((x) => range(3).map((i) => { const a = w * x + (i - 1) * w * 0.022; return `<path d="M${f(a)} ${f(h * 0.33)}q${f(w * 0.014)} ${f(-h * 0.035)} 0 ${f(-h * 0.07)}t0 ${f(-h * 0.06)}" stroke="#fff" stroke-width="5" fill="none" stroke-opacity="0.35" stroke-linecap="round"/>`; }).join("")).join("");
  const heads = range(17).map((i) => { const x = (w / 16) * i + r.between(-14, 14), s = w * r.between(0.021, 0.028), y = h * r.between(0.88, 0.93); return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s)}" fill="#1d0a26"/><path d="M${f(x - s * 1.8)} ${h}V${f(y + s * 2)}a${f(s * 1.8)} ${f(s * 1.2)} 0 0 1 ${f(s * 3.6)} 0V${h}Z" fill="#1d0a26"/>`; }).join("");
  return `<defs>${linear("sky", [[0, "#2b1055"], [0.5, "#b5367a"], [1, "#ff9a56"]])}${linear("warm", [[0, "#ffe6a3"], [1, "#ffb35c"]])}${radial("bulb", [[0, "#ffe680", 0.9], [1, "#ffe680", 0]])}</defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${stars(r, w, h * 0.3, 40, "#fff")}${steam}<rect y="${f(h * 0.8)}" width="${w}" height="${f(h * 0.2)}" fill="#5b2350"/>${stall(w * 0.05, w * 0.27, ["#e63946", "#fff5e6"], burger)}${stall(w * 0.365, w * 0.27, ["#0fa3a3", "#fff5e6"], pizza)}${stall(w * 0.68, w * 0.27, ["#f4a300", "#fff5e6"], cup)}${strings}${heads}`;
}

/** Campus building at dusk with bunting */
function campus(r, w, h) {
  const g = h * 0.8, cx = w * 0.5;
  const windows = (x0, cols, rows, y0) => range(rows).flatMap((j) => range(cols).map((i) => `<path d="M${f(x0 + i * w * 0.042)} ${f(y0 + j * h * 0.105 + h * 0.06)}v${f(-h * 0.038)}a${f(w * 0.011)} ${f(w * 0.011)} 0 0 1 ${f(w * 0.022)} 0v${f(h * 0.038)}Z" fill="${r.next() < 0.78 ? "#ffe08a" : "#3d4f86"}"/>`)).join("");
  const tree = (x, s) => `<rect x="${f(x - s * 0.08)}" y="${f(g - s * 0.7)}" width="${f(s * 0.16)}" height="${f(s * 0.7)}" fill="#24183f"/>${[[0, -1.25, 0.6], [-0.42, -0.9, 0.46], [0.42, -0.9, 0.46]].map(([a, b, c]) => `<circle cx="${f(x + a * s)}" cy="${f(g + b * s)}" r="${f(c * s)}" fill="${r.pick(["#1f7a6b", "#23907c", "#1a6a5e"])}"/>`).join("")}`;
  const flags = range(27).map((i) => { const t = i / 26, x = t * w, y = h * (0.05 + 0.09 * Math.sin((t * 2 % 1) * Math.PI)); return `<path d="M${f(x)} ${f(y)}h${f(w * 0.027)}l${f(-w * 0.0135)} ${f(h * 0.055)}Z" fill="${["#ff5f7a", "#ffd23f", "#5fe0c8", "#7c9bff", "#ffffff"][i % 5]}"/>`; }).join("");
  const caps = range(6).map(() => { const x = r.between(0.08, 0.92) * w, y = r.between(0.2, 0.42) * h, s = w * r.between(0.016, 0.026); return `<g transform="rotate(${f(r.between(-28, 28))} ${f(x)} ${f(y)})"><path d="M${f(x - s * 1.5)} ${f(y)}l${f(s * 1.5)} ${f(-s * 0.7)}l${f(s * 1.5)} ${f(s * 0.7)}l${f(-s * 1.5)} ${f(s * 0.7)}Z" fill="#141a3a"/><path d="M${f(x - s * 0.75)} ${f(y + s * 0.3)}v${f(s * 0.6)}q${f(s * 0.75)} ${f(s * 0.5)} ${f(s * 1.5)} 0v${f(-s * 0.6)}" fill="#232c5c"/><path d="M${f(x)} ${f(y)}l${f(s * 1.1)} ${f(s * 0.35)}v${f(s * 0.8)}" stroke="#ffd23f" stroke-width="3" fill="none"/></g>`; }).join("");
  return `<defs>${linear("sky", [[0, "#1b2a6b"], [0.5, "#7a4fb5"], [0.85, "#ff9a8b"], [1, "#ffd3a5"]])}${linear("wall", [[0, "#5d6cc0"], [1, "#39478f"]])}${radial("sun", [[0, "#fff1c9", 0.95], [1, "#ffb88c", 0]])}</defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${stars(r, w, h * 0.35, 40, "#fff")}${glow(w * r.between(0.25, 0.75), g, w * 0.3, "sun")}
    <rect x="${f(w * 0.13)}" y="${f(h * 0.5)}" width="${f(w * 0.74)}" height="${f(g - h * 0.5)}" fill="url(#wall)"/><rect x="${f(w * 0.12)}" y="${f(h * 0.475)}" width="${f(w * 0.76)}" height="${f(h * 0.032)}" fill="#8e9be6"/>${windows(w * 0.155, 5, 2, h * 0.54)}${windows(w * 0.655, 5, 2, h * 0.54)}
    <path d="M${f(cx - w * 0.135)} ${f(h * 0.47)}L${f(cx)} ${f(h * 0.345)}L${f(cx + w * 0.135)} ${f(h * 0.47)}Z" fill="#aeb8f2"/><rect x="${f(cx - w * 0.125)}" y="${f(h * 0.47)}" width="${f(w * 0.25)}" height="${f(g - h * 0.47)}" fill="#6f7fd2"/>${range(5).map((i) => `<rect x="${f(cx - w * 0.115 + i * w * 0.0515)}" y="${f(h * 0.5)}" width="${f(w * 0.022)}" height="${f(g - h * 0.5)}" fill="#dfe4ff"/>`).join("")}
    <rect x="${f(cx - w * 0.045)}" y="${f(h * 0.15)}" width="${f(w * 0.09)}" height="${f(h * 0.21)}" fill="#6f7fd2"/><path d="M${f(cx - w * 0.056)} ${f(h * 0.15)}L${f(cx)} ${f(h * 0.05)}L${f(cx + w * 0.056)} ${f(h * 0.15)}Z" fill="#aeb8f2"/><circle cx="${f(cx)}" cy="${f(h * 0.235)}" r="${f(w * 0.028)}" fill="#fff8e1" stroke="#39478f" stroke-width="5"/><path d="M${f(cx)} ${f(h * 0.235)}V${f(h * 0.205)}M${f(cx)} ${f(h * 0.235)}h${f(w * 0.013)}" stroke="#141a3a" stroke-width="4" stroke-linecap="round"/>
    <rect y="${f(g)}" width="${w}" height="${f(h - g)}" fill="#1c4d52"/><path d="M${f(cx - w * 0.06)} ${f(g)}h${f(w * 0.12)}L${f(cx + w * 0.22)} ${h}H${f(cx - w * 0.22)}Z" fill="#c9b8e8"/>${tree(w * 0.06, w * 0.075)}${tree(w * 0.94, w * 0.075)}${tree(w * 0.18, w * 0.05)}${tree(w * 0.82, w * 0.05)}${flags}${caps}`;
}

// panel: ticket stub. accent: labels and lines on it.
const THEMES = {
  stage: { label: "Stage lights", art: stage, panel: "#1a0a33", accent: "#ff7cc0", font: "Bebas Neue" },
  aurora: { label: "Aurora", art: aurora, panel: "#06203a", accent: "#4be3c6", font: "Manrope" },
  sunrise: { label: "Sunrise", art: sunrise, panel: "#38103c", accent: "#ffb95e", font: "Bebas Neue" },
  mosaic: { label: "Mosaic", art: mosaic, panel: "#0b1f3f", accent: "#f5b83d", font: "Playfair Display" },
  pulse: { label: "Pulse", art: pulse, panel: "#0d1140", accent: "#5fd4ff", font: "Bebas Neue" },
  velvet: { label: "Velvet", art: velvet, panel: "#35061a", accent: "#f2c55c", font: "Playfair Display" },
  mehfil: { label: "Mehfil", art: mehfil, panel: "#3a0a1c", accent: "#ffc34d", font: "Playfair Display" },
  nexus: { label: "Nexus", art: nexus, panel: "#071436", accent: "#5fe6ff", font: "Manrope" },
  stadium: { label: "Stadium", art: stadium, panel: "#06302b", accent: "#ffd23f", font: "Bebas Neue" },
  comedy: { label: "Comedy", art: comedy, panel: "#2b0d0a", accent: "#ffd23f", font: "Bebas Neue" },
  bazaar: { label: "Food street", art: bazaar, panel: "#34104a", accent: "#ffb35c", font: "Manrope" },
  campus: { label: "Campus", art: campus, panel: "#16245c", accent: "#ffd3a5", font: "Manrope" },
};

module.exports = { THEMES, createRandom, linear, radial };
