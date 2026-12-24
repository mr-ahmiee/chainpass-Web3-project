const { THEMES, TIERS, VERSION, bannerSvg, readImage, render, sha256, ticketSvg } = require("./artwork");
const { serialOf } = require("./serial");

const FULL = 1000;
const SMALL = 500;
const BANNER = 1200;

const inline = (jpeg) => `data:image/jpeg;base64,${jpeg.toString("base64")}`;

/** Draws event and ticket pictures once, then serves them from storage */
function createGallery({ storage }) {
  const drawing = new Map();

  const picture = async (key, draw, width) => {
    const saved = await storage.load(key);
    if (saved) return saved;
    // Several visitors asking at once wait for the same drawing
    if (!drawing.has(key)) {
      drawing.set(key, Promise.resolve(draw()).then((svg) => render(svg, width)).then((data) => storage.save(key, data, "image/jpeg")).finally(() => drawing.delete(key)));
    }
    return drawing.get(key);
  };
  const posterOf = async (details) => {
    if (!details.poster) return null;
    const poster = await storage.loadPoster(details.poster);
    if (!poster) throw new Error(`Poster ${details.poster} is missing`);
    return poster;
  };
  // The hash of the approved description is in every key, so a picture can never belong to another event
  const base = (details) => `v${VERSION}:${sha256(JSON.stringify(details))}`;
  const ticketKey = (details, tier, ticketId, width, stamp) => `${base(details)}:${tier}:${ticketId ?? "preview"}:${width}${stamp ? `:${stamp}` : ""}`;

  return {
    /** Checks and saves an uploaded poster, and returns its hash */
    async savePoster(data) {
      const image = readImage(data);
      if (!image) return { problem: "Use a PNG or JPEG image." };
      if (image.width < 300 || image.height < 300) return { problem: "Use an image that is at least 300 pixels wide and high." };
      if (image.width > 4096 || image.height > 4096) return { problem: "Use an image that is at most 4096 pixels wide and high." };
      const hash = sha256(data);
      await storage.savePoster(hash, data, image.type);
      return { hash };
    },
    hasPoster: async (hash) => Boolean(await storage.loadPoster(hash)),

    /** The event's own artwork, without ticket text */
    banner: (details) => picture(`${base(details)}:banner`, async () => bannerSvg(details, await posterOf(details)), BANNER),

    /** stamp is printed across the ticket, for example after the event */
    ticket: (details, tier, ticketId, small, stamp) => {
      const width = small ? SMALL : FULL;
      return picture(ticketKey(details, tier, ticketId, width, stamp), async () => ticketSvg({ details, tier, ticketId, stamp, poster: await posterOf(details) }), width);
    },
    /**
     * The picture for wallets: its ipfs:// address, or without IPFS the picture itself. MetaMask drops https picture
     * links that its link check does not trust, and then shows only the ticket number.
     */
    async forWallets(details, tier, ticketId, stamp) {
      return (await storage.publish(ticketKey(details, tier, ticketId, FULL, stamp), () => this.ticket(details, tier, ticketId, false, stamp)))
        || inline((await this.ticket(details, tier, ticketId, true, stamp)).data);
    },

    /** All ticket types of an event that is still being written. Nothing is saved. */
    async preview(details, tiers) {
      const poster = await posterOf(details);
      return Promise.all(tiers.map(async (tier) => ({
        tier: TIERS[tier],
        image: inline(await render(ticketSvg({ details, tier, ticketId: null, poster }), SMALL)),
      })));
    },
  };
}

/** ERC-721 metadata. Built only from the approved description and the contract. */
function ticketMetadata({ details, tier, ticketId, stamp, image, publicUrl }) {
  const number = String(ticketId % 1000000).padStart(5, "0");
  const place = [details.venue, details.city].filter(Boolean).join(", ");
  return {
    name: `${details.name} - ${TIERS[tier]} Ticket #${number}`,
    description: `Official ChainPass digital ticket for ${details.name}, ${place}. The picture is a collectible. Entry needs the live QR code from ChainPass.`,
    image,
    external_url: `${publicUrl}/tickets/${ticketId}`,
    attributes: [
      ["Event", details.name], details.category && ["Event Type", details.category], details.artist && ["Artist", details.artist], ["Venue", details.venue], details.city && ["City", details.city],
      ["Ticket Type", TIERS[tier]], ["Ticket Number", number], ["Serial", serialOf(ticketId)], ["Theme", THEMES[details.theme].label], ["Status", stamp || "Valid"],
    ].filter(Boolean).map(([trait_type, value]) => ({ trait_type, value }))
      .concat({ display_type: "date", trait_type: "Event Date", value: details.startsAt }),
  };
}

module.exports = { createGallery, ticketMetadata };
