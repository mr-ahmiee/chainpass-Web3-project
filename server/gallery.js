const { THEMES, TIERS, VERSION, bannerSvg, readImage, render, sha256, ticketSvg } = require("./artwork");

const FULL = 1000;
const SMALL = 500;
const BANNER = 1200;

/** Draws event and ticket pictures once, then serves them from storage */
function createGallery({ storage }) {
  const drawing = new Map();

  const picture = async (key, draw, width) => {
    const saved = storage.load(key);
    if (saved) return saved;
    // Several visitors asking at once wait for the same drawing
    if (!drawing.has(key)) {
      drawing.set(key, render(draw(), width).then((data) => storage.save(key, data, "image/png")).finally(() => drawing.delete(key)));
    }
    return drawing.get(key);
  };
  const posterOf = (details) => {
    if (!details.poster) return null;
    const poster = storage.load(`poster:${details.poster}`);
    if (!poster) throw new Error(`Poster ${details.poster} is missing`);
    return poster;
  };
  // The hash of the approved description is in every key, so a picture can never belong to another event
  const base = (details) => `v${VERSION}:${sha256(JSON.stringify(details))}`;
  const ticketKey = (details, tier, ticketId, width) => `${base(details)}:${tier}:${ticketId ?? "preview"}:${width}`;

  return {
    /** Checks and saves an uploaded poster, and returns its hash */
    savePoster(data) {
      const image = readImage(data);
      if (!image) return { problem: "Use a PNG or JPEG image." };
      if (image.width < 600 || image.height < 400) return { problem: "Use an image that is at least 600 by 400 pixels." };
      if (image.width > 4096 || image.height > 4096) return { problem: "Use an image that is at most 4096 pixels wide and high." };
      const hash = sha256(data);
      storage.save(`poster:${hash}`, data, image.type);
      return { hash };
    },
    hasPoster: (hash) => Boolean(storage.load(`poster:${hash}`)),

    /** The event's own artwork, without ticket text */
    banner: async (details) => posterOf(details) || picture(`${base(details)}:banner`, () => bannerSvg(details, null), BANNER),

    ticket: (details, tier, ticketId, small) => {
      const width = small ? SMALL : FULL;
      return picture(ticketKey(details, tier, ticketId, width), () => ticketSvg({ details, tier, ticketId, poster: posterOf(details) }), width);
    },
    /** Public ipfs:// address of the full ticket picture, or null */
    async publish(details, tier, ticketId) {
      await this.ticket(details, tier, ticketId);
      return storage.publish(ticketKey(details, tier, ticketId, FULL));
    },

    /** All ticket types of an event that is still being written. Nothing is saved. */
    preview: (details, tiers) =>
      Promise.all(tiers.map(async (tier) => ({
        tier: TIERS[tier],
        image: `data:image/png;base64,${(await render(ticketSvg({ details, tier, ticketId: null, poster: posterOf(details) }), SMALL)).toString("base64")}`,
      }))),
  };
}

const STATUS = ["Not on sale yet", "Valid", "Event ended", "Event cancelled", "Event ended", "Event ended"];

/** ERC-721 metadata. Built only from the approved description and the contract. */
function ticketMetadata({ details, tier, ticketId, state, image, publicUrl }) {
  const serial = String(ticketId % 1000000).padStart(5, "0");
  const place = [details.venue, details.city].filter(Boolean).join(", ");
  return {
    name: `${details.name} - ${TIERS[tier]} Ticket #${serial}`,
    description: `Official ChainPass digital ticket for ${details.name}, ${place}. The picture is a collectible. Entry needs the live QR code from ChainPass.`,
    image,
    external_url: `${publicUrl}/tickets/${ticketId}`,
    attributes: [
      ["Event", details.name], details.artist && ["Artist", details.artist], ["Venue", details.venue], details.city && ["City", details.city],
      ["Ticket Type", TIERS[tier]], ["Ticket Number", serial], ["Theme", THEMES[details.theme].label], ["Status", STATUS[state]],
    ].filter(Boolean).map(([trait_type, value]) => ({ trait_type, value }))
      .concat({ display_type: "date", trait_type: "Event Date", value: details.startsAt }),
  };
}

module.exports = { createGallery, ticketMetadata };
