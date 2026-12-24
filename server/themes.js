const fs = require("fs");
const path = require("path");

// Background artwork for events without a poster. Eight themes are 3D scenes, rendered once with scripts/scenes and saved in
// server/backdrops. The other four are drawn here.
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

/** A rendered 3D scene. Each ticket sees it from a slightly different place. */
const scene = (name) => {
  let file = null;
  return (r, w, h) => {
    file ||= fs.readFileSync(path.join(__dirname, "backdrops", `${name}.jpg`)).toString("base64");
    const zoom = r.between(1.0, 1.07), [dx, dy] = [r.next(), r.next()].map((n) => n * (1 - zoom));
    return `<image x="${f(dx * w)}" y="${f(dy * h)}" width="${f(zoom * w)}" height="${f(zoom * h)}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${file}"/>`;
  };
};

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
  stage: { label: "Stage lights", art: scene("stage"), panel: "#1a0a33", accent: "#ff7cc0", font: "Bebas Neue" },
  aurora: { label: "Aurora", art: scene("aurora"), panel: "#06203a", accent: "#4be3c6", font: "Manrope" },
  sunrise: { label: "Sunrise", art: sunrise, panel: "#38103c", accent: "#ffb95e", font: "Bebas Neue" },
  mosaic: { label: "Mosaic", art: mosaic, panel: "#0b1f3f", accent: "#f5b83d", font: "Playfair Display" },
  pulse: { label: "Pulse", art: pulse, panel: "#0d1140", accent: "#5fd4ff", font: "Bebas Neue" },
  velvet: { label: "Velvet", art: velvet, panel: "#35061a", accent: "#f2c55c", font: "Playfair Display" },
  mehfil: { label: "Mehfil", art: scene("mehfil"), panel: "#3a0a1c", accent: "#ffc34d", font: "Playfair Display" },
  nexus: { label: "Nexus", art: scene("nexus"), panel: "#071436", accent: "#5fe6ff", font: "Manrope" },
  stadium: { label: "Stadium", art: scene("stadium"), panel: "#06302b", accent: "#ffd23f", font: "Bebas Neue" },
  comedy: { label: "Comedy", art: scene("comedy"), panel: "#2b0d0a", accent: "#ffd23f", font: "Bebas Neue" },
  bazaar: { label: "Food street", art: scene("bazaar"), panel: "#34104a", accent: "#ffb35c", font: "Manrope" },
  campus: { label: "Campus", art: scene("campus"), panel: "#16245c", accent: "#ffd3a5", font: "Manrope" },
};

module.exports = { THEMES, createRandom, linear, radial };
