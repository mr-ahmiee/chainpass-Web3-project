const crypto = require("crypto");
const path = require("path");
const { Resvg, renderAsync } = require("@resvg/resvg-js");
const jpeg = require("jpeg-js");
const { serialOf } = require("./serial");
const { THEMES, createRandom, linear, radial } = require("./themes");

// Raise this when the design changes, so saved images are drawn again
const VERSION = 3;
const TIERS = ["General", "VIP", "Platinum"];
// How the organizer's image is drawn
const LOOKS = ["photo", "duotone", "pop"];

const font = (name) => require.resolve(`@expo-google-fonts/${name}`);
const FONTS = {
  loadSystemFonts: false, // the same picture on every computer
  defaultFontFamily: "Manrope",
  fontFiles: [
    font("manrope/600SemiBold/Manrope_600SemiBold.ttf"), font("manrope/800ExtraBold/Manrope_800ExtraBold.ttf"),
    font("bebas-neue/400Regular/BebasNeue_400Regular.ttf"), font("playfair-display/800ExtraBold/PlayfairDisplay_800ExtraBold.ttf"),
    font("noto-naskh-arabic/700Bold/NotoNaskhArabic_700Bold.ttf"),
  ],
};

const FOIL = {
  General: [[0, "#ffffff", 0.95], [0.5, "#b9c6d8", 0.75], [1, "#ffffff", 0.95]],
  VIP: [[0, "#fff1b8"], [0.25, "#d99a1f"], [0.5, "#fff6cf"], [0.75, "#c98512"], [1, "#ffe48f"]],
  Platinum: [[0, "#d9fbff"], [0.2, "#b9a7ff"], [0.4, "#ffc2ec"], [0.6, "#fff7d1"], [0.8, "#9ff5e0"], [1, "#c5d4ff"]],
};

const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
// Characters that XML does not allow would make the whole image fail
const clean = (text) => String(text ?? "").toWellFormed().replace(/[\u0000-\u001f\u007f\ufffe\uffff]+/g, " ").replace(/\s+/g, " ").trim();
const escape = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const weightOf = (family) => (family === "Bebas Neue" ? 400 : 800);

// --- Text that fits ---------------------------------------------------------

const widths = new Map();
/** Real width of a line at 100 px */
function widthOf(text, family, weight) {
  const key = `${family}|${weight}|${text}`;
  if (!widths.has(key)) {
    if (widths.size > 2000) widths.clear();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text y="100" font-size="100" font-family="${family}" font-weight="${weight}">${escape(text)}</text></svg>`;
    widths.set(key, new Resvg(svg, { font: FONTS }).getBBox()?.width || 1);
  }
  return widths.get(key);
}

/** Splits words over n lines so the longest line is as short as possible */
function splitLines(words, n) {
  if (n === 1 || words.length <= 1) return [words.join(" ")];
  let best = null;
  for (let i = 1; i <= words.length - n + 1; i++) {
    const lines = [words.slice(0, i).join(" "), ...splitLines(words.slice(i), n - 1)];
    const longest = Math.max(...lines.map((l) => l.length));
    if (!best || longest < best.longest) best = { longest, lines };
  }
  return best.lines;
}

/** Largest text that fits the box, on up to maxLines lines, shortened only when it would be too small to read */
function fit(value, { family, weight = weightOf(family), width, height, maxLines = 1, max, min, lineHeight = 1.05 }) {
  let text = clean(value);
  for (;;) {
    const words = text.split(" ");
    let best = null;
    for (let n = 1; n <= Math.min(maxLines, words.length); n++) {
      const lines = splitLines(words, n);
      const longest = Math.max(...lines.map((l) => widthOf(l, family, weight)));
      const size = Math.min(max, (width / longest) * 100, height / (n * lineHeight));
      if (!best || size > best.size * 1.12) best = { lines, size };
    }
    if (best.size >= min || text.length <= 4) return best;
    text = `${text.replace(/…$/, "").slice(0, Math.floor(text.length * 0.9)).trimEnd()}…`;
  }
}

const write = (text, x, y, size, { family = "Manrope", weight = weightOf(family), fill = "#fff", anchor = "start", extra = "" } = {}) =>
  `<text x="${x}" y="${y.toFixed(1)}" font-family="${family}" font-weight="${weight}" font-size="${size.toFixed(1)}" fill="${fill}" text-anchor="${anchor}" ${extra}>${escape(clean(text))}</text>`;

function eventDate(details) {
  const options = { timeZone: details.timeZone || "Asia/Karachi" };
  const at = new Date(details.startsAt * 1000);
  return {
    day: at.toLocaleDateString("en-GB", { ...options, weekday: "short", day: "numeric", month: "short", year: "numeric" }),
    time: at.toLocaleTimeString("en-US", { ...options, hour: "numeric", minute: "2-digit" }),
  };
}

// --- Pictures ---------------------------------------------------------------

const channels = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
const transfer = (type, tables) => `<feComponentTransfer>${["R", "G", "B"].map((c, i) => `<feFunc${c} type="${type}" tableValues="${tables[i].map((v) => v.toFixed(3)).join(" ")}"/>`).join("")}</feComponentTransfer>`;
const GREY = ["0.299 0.587 0.114 0 0", "0.299 0.587 0.114 0 0", "0.299 0.587 0.114 0 0", "0 0 0 1 0"].join(" ");

/** Filter steps that restyle the organizer's image. No outside service is involved. */
function lookSteps(look, theme) {
  if (look === "duotone") {
    const [dark, mid, light] = [theme.panel, theme.accent, "#fffaf0"].map(channels);
    return `<feColorMatrix type="matrix" values="${GREY}"/>${transfer("table", [0, 1, 2].map((i) => [dark[i], dark[i] * 0.55 + mid[i] * 0.45, mid[i], light[i]]))}`;
  }
  if (look === "pop") {
    const steps = [0.04, 0.3, 0.56, 0.8, 1];
    return `<feGaussianBlur stdDeviation="1.6"/><feColorMatrix type="saturate" values="2.1"/>${transfer("discrete", [steps, steps, steps])}`;
  }
  return "";
}

/**
 * The event's picture. poster: { type, data }, or null to draw only the theme.
 * With a cut-out, the artist stands in front of the theme with a glowing outline.
 * effects are drawn behind the artist, so they never cover a face.
 */
function background(details, seed, poster, w, h, effects = "") {
  const theme = THEMES[details.theme];
  const art = () => theme.art(createRandom(seed), w, h);
  if (!poster) return art() + effects;
  const steps = lookSteps(details.look, theme);
  const file = `href="data:${poster.type};base64,${poster.data.toString("base64")}"`;
  const look = steps && `<filter id="look" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">${steps}</filter>`;
  if (!details.cutout) return `<defs>${look}</defs><image width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" ${look && 'filter="url(#look)"'} ${file}/>${effects}`;
  const outline = `<filter id="outline" x="-0.1" y="-0.1" width="1.2" height="1.2" color-interpolation-filters="sRGB">
    <feMorphology in="SourceAlpha" operator="dilate" radius="${(h / 130).toFixed(1)}" result="wide"/><feGaussianBlur in="wide" stdDeviation="${(h / 32).toFixed(1)}" result="soft"/>
    <feFlood flood-color="${theme.accent}"/><feComposite in2="soft" operator="in" result="glow"/><feFlood flood-color="#ffffff"/><feComposite in2="wide" operator="in" result="edge"/>
    <feMerge><feMergeNode in="glow"/><feMergeNode in="glow"/><feMergeNode in="edge"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  return `${art()}${effects}<defs>${look}${outline}</defs><g filter="url(#outline)"><g ${look && 'filter="url(#look)"'}><image x="${(w * 0.2).toFixed(0)}" y="${(h * 0.05).toFixed(0)}" width="${(w * 0.74).toFixed(0)}" height="${(h * 0.95).toFixed(0)}" preserveAspectRatio="xMidYMax meet" ${file}/></g></g>`;
}

function bannerSvg(details, poster) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">${background(details, sha256(details.ref), poster, 1600, 900)}</svg>`;
}

/** Coloured light from the sides, and sparkles. They differ on every ticket, also when all tickets share one poster. */
function lights(r, w, h) {
  const hue = r.between(0, 360);
  const glows = [0, 1, 2].map((i) => {
    const color = `hsl(${Math.round((hue + i * r.between(70, 140)) % 360)}, 95%, 60%)`;
    return `${radial(`leak${i}`, [[0, color, 0.55], [1, color, 0]])}<ellipse cx="${((r.next() < 0.5 ? r.between(-0.05, 0.22) : r.between(0.78, 1.05)) * w).toFixed(0)}" cy="${(r.between(-0.05, 0.6) * h).toFixed(0)}" rx="${(r.between(0.22, 0.42) * w).toFixed(0)}" ry="${(r.between(0.2, 0.45) * h).toFixed(0)}" fill="url(#leak${i})"/>`;
  }).join("");
  const sparks = Array.from({ length: 16 }, () => {
    const x = r.between(0.03, 0.97) * w, y = r.between(0.04, 0.62) * h, s = r.between(4, 15);
    const color = `hsl(${Math.round((hue + r.between(0, 200)) % 360)}, 100%, 82%)`;
    return `<path d="M${x.toFixed(1)} ${(y - s).toFixed(1)}Q${x.toFixed(1)} ${y.toFixed(1)} ${(x + s).toFixed(1)} ${y.toFixed(1)}Q${x.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${(y + s).toFixed(1)}Q${x.toFixed(1)} ${y.toFixed(1)} ${(x - s).toFixed(1)} ${y.toFixed(1)}Q${x.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${(y - s).toFixed(1)}Z" fill="${color}" opacity="${r.between(0.55, 1).toFixed(2)}"/>`;
  }).join("");
  return glows + sparks;
}

/** A small emblem whose shape comes from the ticket's own number */
function seal(r, x, y, size) {
  const petals = 5 + Math.floor(r.next() * 8), depth = r.between(0.25, 0.6), twist = r.between(0.2, 1.6), turn = r.between(0, 6.28);
  const ring = (scale) => `${Array.from({ length: 121 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 120, d = size * scale * (1 - depth * (0.5 + 0.5 * Math.cos(a * petals + scale * twist * 6)));
    return `${i ? "L" : "M"}${(x + Math.cos(a + turn) * d).toFixed(1)} ${(y + Math.sin(a + turn) * d).toFixed(1)}`;
  }).join("")}Z`;
  const hue = Math.round(r.between(0, 360));
  return `${linear("seal", [[0, `hsl(${hue}, 95%, 72%)`], [0.5, `hsl(${(hue + 90) % 360}, 95%, 80%)`], [1, `hsl(${(hue + 200) % 360}, 95%, 70%)`]], "x1='0' y1='0' x2='1' y2='1'")}
    <circle cx="${x}" cy="${y}" r="${size * 1.12}" fill="#000" opacity="0.28"/><circle cx="${x}" cy="${y}" r="${size * 1.12}" fill="none" stroke="url(#seal)" stroke-width="2.5"/>
    ${[1, 0.8, 0.6, 0.4].map((k) => `<path d="${ring(k)}" fill="none" stroke="url(#seal)" stroke-width="2.4"/>`).join("")}`;
}

/** Greys the ticket out and prints a word across it, so nobody takes it for one that still works */
const stamped = (text, clip) => {
  const words = text.toUpperCase(), size = 88, width = widthOf(words, "Manrope", 800) * (size / 100) + 90;
  return `<path d="${clip}" fill="#0b1220" opacity="0.62"/><g transform="rotate(-16 500 470)">
    <rect x="${500 - width / 2}" y="395" width="${width}" height="150" rx="22" fill="#0b1220" fill-opacity="0.72" stroke="#f87171" stroke-width="9"/>
    ${write(words, 500, 501, size, { fill: "#f87171", anchor: "middle" })}</g>`;
};

/** ticketId is null for a preview. stamp is printed across a ticket that no longer works. */
function ticketSvg({ details, tier, ticketId, poster, stamp }) {
  const theme = THEMES[details.theme];
  const type = TIERS[tier];
  const number = ticketId ? String(ticketId % 1000000).padStart(5, "0") : "00000";
  const serial = ticketId ? serialOf(ticketId) : "CP-0000-0000";
  // The ticket's own serial is part of the seed, so every ticket has its own version of the event's artwork
  const seed = sha256(`${details.ref}:${serial}`);
  const random = createRandom(seed.slice(8));
  const art = background(details, seed, poster, 944, 640, lights(random, 944, 640));
  const { day, time } = eventDate(details);
  const M = 28, L = 76, R = 924, CUT = 688;

  // The ticket shape with its two notches, optionally drawn further in
  const outline = (inset) => {
    const m = M + inset, corner = 44 - inset, notch = 30 + inset, far = 1000 - m;
    const curve = (dx, dy, radius, turn) => `a${radius} ${radius} 0 0 ${turn} ${dx} ${dy}`;
    const dip = Math.sqrt(notch ** 2 - inset ** 2);
    return `M${m + corner} ${m}H${far - corner}${curve(corner, corner, corner, 1)}V${CUT - dip}${curve(0, dip * 2, notch, 0)}V${far - corner}${curve(-corner, corner, corner, 1)}H${m + corner}${curve(-corner, -corner, corner, 1)}V${CUT + dip}${curve(0, -dip * 2, notch, 0)}V${m + corner}${curve(corner, -corner, corner, 1)}Z`;
  };

  const title = fit(details.name, { family: theme.font, width: R - L, height: 190, maxLines: 3, max: 118, min: 40, lineHeight: 0.98 });
  const bottom = CUT - 46;
  const lines = title.lines.map((line, i) => write(line, L, bottom - (title.lines.length - 1 - i) * title.size * 0.98, title.size, { family: theme.font })).join("");
  const artist = details.artist && fit(details.artist, { family: "Manrope", width: R - L, height: 44, max: 34, min: 20 });
  const artistY = bottom - title.lines.length * title.size * 0.98 - 14;
  const place = fit([details.venue, details.city].filter(Boolean).join(", "), { family: "Manrope", width: 320, height: 74, maxLines: 2, max: 30, min: 19, lineHeight: 1.2 });
  const label = (text, x, y) => write(text, x, y, 19, { weight: 600, fill: theme.accent });

  const badgeWidth = widthOf(type, "Manrope", 800) * 0.27 + 56;
  // A second line inside the border sets VIP and Platinum apart from General
  const inner = tier === 0 ? "" : `<path d="${outline(16)}" fill="none" stroke="url(#foil)" stroke-width="2.5" opacity="0.9"/>`;
  const sheen = tier === 2 ? `<path d="M120 28L420 28L-20 668L-20 330Z" fill="url(#foil)" opacity="0.2"/><path d="M560 28L650 28L180 668L90 668Z" fill="url(#foil)" opacity="0.16"/>` : "";
  const shadeTop = Math.max(150, artistY - 150);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">
  <defs>
    ${linear("foil", FOIL[type], "x1='0' y1='0' x2='1' y2='1'")}
    ${linear("shade", [[0, theme.panel, 0], [0.4, theme.panel, 0.6], [0.7, theme.panel, 0.88], [1, theme.panel, 1]])}
    ${linear("top", [[0, "#000", 0.5], [1, "#000", 0]])}
    <clipPath id="card"><path d="${outline(0)}"/></clipPath>
  </defs>
  <rect width="1000" height="1000" fill="#070d1a"/>
  <g clip-path="url(#card)">
    <rect width="1000" height="1000" fill="${theme.panel}"/>
    <svg x="${M}" y="${M}" width="944" height="640" viewBox="0 0 944 640">${art}</svg>
    ${sheen}
    <rect y="${shadeTop.toFixed(1)}" width="1000" height="${(669 - shadeTop).toFixed(1)}" fill="url(#shade)"/><rect y="668" width="1000" height="40" fill="${theme.panel}"/>
    <rect y="${M}" width="1000" height="150" fill="url(#top)"/>
  </g>
  <path d="${outline(0)}" fill="none" stroke="url(#foil)" stroke-width="${tier === 0 ? 4 : 9}"/>
  ${inner}
  <path d="M${M + 50} ${CUT}H${1000 - M - 50}" stroke="${theme.accent}" stroke-width="4" stroke-dasharray="2 15" stroke-linecap="round" opacity="0.8"/>
  <g transform="translate(${L} 66) scale(0.82)"><rect width="64" height="64" rx="15" fill="#0f8579"/><path d="M13 20h38v7a5 5 0 0 0 0 10v7H13v-7a5 5 0 0 0 0-10z" fill="#fff"/><path d="M25 32.5l5.2 5.2L40 27.5" fill="none" stroke="#0a1728" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></g>
  ${write("ChainPass", L + 66, 103, 32)}
  <rect x="${R - badgeWidth}" y="65" width="${badgeWidth}" height="54" rx="27" fill="url(#foil)"/>${write(type, R - badgeWidth / 2, 102, 27, { fill: "#141a2b", anchor: "middle" })}
  ${artist ? write(artist.lines[0], L, artistY, artist.size, { fill: theme.accent }) : ""}
  ${lines}
  ${label("Date", L, 762)}${write(day, L, 800, 31)}${write(time, L, 838, 26, { weight: 600, fill: "#dfe7f3" })}
  ${label("Venue", 484, 762)}${place.lines.map((line, i) => write(line, 484, 798 + i * place.size * 1.22, place.size)).join("")}
  <path d="M${L} 866H${R}" stroke="#fff" opacity="0.16" stroke-width="2"/>
  ${seal(random, 868, 802, 42)}
  ${label("Ticket number", L, 898)}${write(number, L, 936, 38, { fill: "url(#foil)" })}
  ${label("Serial", 280, 898)}${write(serial, 280, 933, 29)}
  ${label("Token ID", 580, 898)}${write(ticketId ? String(ticketId) : "Preview", 580, 933, 29)}
  ${write("Not for entry.", R, 912, 17, { weight: 600, fill: "#dfe7f3", anchor: "end" })}${write("Use your live QR.", R, 933, 17, { weight: 600, fill: "#dfe7f3", anchor: "end" })}
  ${stamp ? stamped(stamp, outline(0)) : ""}
</svg>`;
}

// --- Rendering --------------------------------------------------------------

// Drawing uses a whole processor core, so only two pictures are drawn at a time
let running = 0;
const queue = [];
/** Returns a JPEG: with rendered scenes inside, a PNG would be about six times as large */
async function render(svg, width) {
  if (running >= 2) await new Promise((resolve) => queue.push(resolve));
  running++;
  try {
    const { pixels, width: w, height: h } = await renderAsync(svg, { font: FONTS, fitTo: { mode: "width", value: width } });
    return jpeg.encode({ data: pixels, width: w, height: h }, 88).data;
  } finally {
    running--;
    queue.shift()?.();
  }
}

/** Type and size of a PNG or JPEG file, read from its own bytes. Null for anything else. */
function readImage(data) {
  if (data.length > 24 && data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return { type: "image/png", width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  if (data[0] !== 0xff || data[1] !== 0xd8) return null;
  for (let at = 2; at + 9 < data.length; ) {
    if (data[at] !== 0xff) return null;
    const marker = data[at + 1];
    if (marker === 0xff) { at++; continue; }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { type: "image/jpeg", height: data.readUInt16BE(at + 5), width: data.readUInt16BE(at + 7) };
    at += 2 + data.readUInt16BE(at + 2);
  }
  return null;
}

module.exports = { LOOKS, TIERS, THEMES, VERSION, bannerSvg, eventDate, readImage, render, sha256, ticketSvg };
