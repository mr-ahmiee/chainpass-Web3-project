const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { ethers } = require("ethers");
const { ChainUnavailable, STATE, TICKETS_PER_EVENT, createChain } = require("./chain");
const { checkPassword, createLimiter, createSessions, createStaffCode, hashPassword, hashStaffCode, sameText, seconds } = require("./auth");
const { fetchImage } = require("./fetch-image");
const { createGate } = require("./gate");
const { LOOKS, TIERS, THEMES, eventDate } = require("./artwork");
const { createGallery, ticketMetadata } = require("./gallery");
const { createPinata, createStorage } = require("./storage");
const { createRate } = require("./rate");
const { serialOf } = require("./serial");
const { openDatabase } = require("./db");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => {
  throw new HttpError(status, message);
};
const check = (condition, message, status = 400) => condition || fail(status, message);

// --- Input checks -----------------------------------------------------------

const text = (value, name, max, min = 1) => {
  check(typeof value === "string", `${name} is required.`);
  const trimmed = value.trim();
  check(trimmed.length >= min, min === 1 ? `${name} is required.` : `${name} needs at least ${min} characters.`);
  check(trimmed.length <= max, `${name} is too long.`);
  return trimmed;
};
const integer = (value, name, min, max) => {
  check(Number.isSafeInteger(value) && value >= min && value <= max, `${name} is out of range.`);
  return value;
};
// Token amounts travel as whole-number strings in the smallest unit, never as decimals
const amount = (value, name, min = 1n) => {
  check(typeof value === "string" && /^\d{1,24}$/.test(value) && BigInt(value) >= min && BigInt(value) < 2n ** 96n, `${name} is out of range.`);
  return value;
};
const address = (value, name) => {
  check(typeof value === "string" && ethers.utils.isAddress(value), `${name} must be a wallet address.`);
  return ethers.utils.getAddress(value);
};

const CATEGORIES = ["Concert", "Qawwali", "Festival", "University", "Sports", "Comedy", "Food", "Business"];

/** What is written on the ticket and the event page */
function readDescription(body) {
  check(typeof body.theme === "string" && Object.hasOwn(THEMES, body.theme), "Choose an artwork theme.");
  const poster = body.poster || null;
  const look = poster ? body.look ?? "photo" : null;
  check(look === null || LOOKS.includes(look), "Choose an image style.");
  check(poster === null || /^[0-9a-f]{64}$/.test(poster), "Upload the poster again.");
  // The organizer's time zone, so the date printed on the ticket is the date at the venue
  const timeZone = body.timeZone || "Asia/Karachi";
  try {
    eventDate({ startsAt: 0, timeZone: String(timeZone) });
  } catch (_) {
    fail(400, "The time zone is not known.");
  }
  const category = body.category ?? "Concert";
  check(CATEGORIES.includes(category), "Choose an event type.");
  return {
    name: text(body.name, "Title", 80),
    category,
    artist: text(body.artist ?? "", "Artist", 80, 0),
    description: text(body.description ?? "", "Description", 2000, 0),
    venue: text(body.venue, "Venue", 200),
    city: text(body.city ?? "", "City", 80, 0),
    theme: body.theme, poster, look, cutout: Boolean(poster) && body.cutout === true, timeZone,
  };
}

function readRequest(body) {
  check(!body.imageURI, "Upload the poster instead of linking to it.");
  const startsAt = integer(body.startsAt, "Start time", seconds() + 60, seconds() + 700 * 86400);
  const checkInAt = integer(body.checkInAt, "Check-in time", seconds() + 60, startsAt);
  const endsAt = integer(body.endsAt, "End time", startsAt + 60, startsAt + 60 * 86400);
  const resale = body.canBeResold === true;
  const minResalePrice = resale ? amount(body.minResalePrice, "Lowest resale price", 0n) : "0";
  const maxResalePrice = resale ? amount(body.maxResalePrice, "Highest resale price") : "0";
  check(BigInt(minResalePrice) <= BigInt(maxResalePrice), "The highest resale price must be at least the lowest.");
  const extra = body.tiers ?? [];
  check(Array.isArray(extra) && extra.length < TIERS.length, "Choose up to three ticket types.");
  const supply = integer(body.supply, "Number of tickets", 1, TICKETS_PER_EVENT - 1);
  const tiers = extra.map((t, i) => ({
    price: amount(t?.price, `${TIERS[i + 1]} price`), supply: integer(t?.supply, `Number of ${TIERS[i + 1]} tickets`, 1, TICKETS_PER_EVENT - 1),
  }));
  check(tiers.reduce((sum, t) => sum + t.supply, supply) < TICKETS_PER_EVENT, "There are too many tickets in total.");
  return {
    details: { ...readDescription(body), startsAt },
    terms: {
      price: amount(body.price, "Price"),
      supply, tiers,
      checkInAt, endsAt, minResalePrice, maxResalePrice,
      royaltyBps: resale ? integer(body.royaltyBps, "Royalty", 0, 5000) : 0,
    },
    // Empty when the organizer has no wallet and is paid by ChainPass directly
    payout: body.payout ? address(body.payout, "Payout address") : null,
  };
}

const payoutMessage = (request, config) =>
  `ChainPass payout address\n\nI control ${request.payout} and want it to receive the money for event request ${request.ref}.\n\nNetwork: ${config.network} (${config.chainId})`;

// --- App --------------------------------------------------------------------

// What the admin can do with an event, and the contract function behind each
const REFUND_BATCH = 40;
const EVENT_ACTIONS = {
  activate: { call: "activateEvent", args: (id) => [id], label: "open sales" },
  complete: { call: "completeEvent", args: (id) => [id], label: "mark completed" },
  dispute: { call: "disputeEvent", args: (id) => [id], label: "pause payout" },
  release: { call: "resolveDispute", args: (id) => [id, false], label: "dismiss problem" },
  refund: { call: "resolveDispute", args: (id) => [id, true], label: "refund ticket holders" },
  settle: { call: "settleEvent", args: (id) => [id], label: "settle and pay out" },
  cancel: { call: "cancelEvent", args: (id) => [id], label: "cancel event" },
};
// After this time an approval that never reached the blockchain can be tried again
const APPROVAL_TIME = 300;
const MAX_STAFF = 50;

function createHandler(config, overrides = {}) {
  const db = overrides.db || openDatabase(config.database, config.databaseHome);
  const chain = overrides.chain || createChain(config);
  const sessions = createSessions(db, config.secureCookies);
  const gate = createGate({ db, chain, config });
  const getRate = overrides.getRate || createRate(db, { fixedRate: config.fixedPkrRate });
  const downloadImage = overrides.fetchImage || fetchImage;
  const ipfs = overrides.ipfs || (config.pinataJwt && createPinata({ jwt: config.pinataJwt }));
  const gallery = createGallery({ storage: createStorage({ db, folder: config.artFolder, ipfs }) });
  const drawLimit = createLimiter(db, "draw", 200);
  const loginLimit = createLimiter(db, "login", 10);
  const addressLimit = createLimiter(db, "address", config.maxAttempts);

  const audit = (actor, action, detail, { txHash = null, eventId = null } = {}) =>
    db.run("INSERT INTO audit (actor, action, detail, tx_hash, event_id, at) VALUES (?, ?, ?, ?, ?, ?)", actor, action, detail ?? null, txHash, eventId, seconds());

  // Events of another contract must never mix with this one's
  let checked = null;
  const checkDatabase = async () => {
    const here = `${config.chainId}:${config.contract}`;
    if (!(await db.meta("contract"))) await db.setMeta("contract", here);
    check((await db.meta("contract")) === here, "This database belongs to another ChainPass contract. Use a new database.", 503);
  };

  // --- Who is asking

  const organizer = async (req) => {
    const id = await sessions.subject(req, "organizer");
    const user = id && (await db.get("SELECT id, username FROM users WHERE id = ?", Number(id)));
    return user || fail(401, "Sign in to continue.");
  };
  // Changes with the password, so a new password ends every older admin session
  const adminSubject = () => config.admin && crypto.createHash("sha256").update(`${config.admin.email}|${config.admin.passwordHash}`).digest("hex");
  /** Every admin route starts with this. There is no other way in. */
  const admin = async (req) => {
    const subject = await sessions.subject(req, "admin");
    check(subject && subject === adminSubject(), "Sign in as the administrator.", 401);
    return config.admin.email;
  };
  /** The organizer who asked for this event. Nobody else's event is ever found. */
  const eventOwner = async (req, id) => {
    const user = await organizer(req);
    const owns = () => db.get("SELECT 1 AS yes FROM requests WHERE event_id = ? AND organizer_id = ?", Number(id), user.id);
    if (!(await owns())) await linkedEvents(Number(id));
    check(await owns(), "Event not found.", 404);
    return user;
  };
  const staff = async (req) => {
    const id = await sessions.subject(req, "staff");
    return (id && (await db.get("SELECT * FROM staff WHERE id = ? AND active = 1", Number(id)))) || fail(401, "Enter your staff code to continue.");
  };

  // --- Shared reads

  /** Joins on-chain events to their descriptions. The hash in the contract proves which request each event came from. */
  async function linkedEvents(atLeast) {
    const [events, open] = await Promise.all([chain.events(atLeast), db.all("SELECT id, details_hash, payout FROM requests WHERE event_id IS NULL")]);
    for (const request of open) {
      const event = events.find((e) => e.detailsHash === request.details_hash && e.payout === request.payout);
      if (event) await db.run("UPDATE requests SET event_id = ?, status = 'live' WHERE id = ? AND event_id IS NULL", event.id, request.id);
    }
    return events;
  }
  const requestView = (row) => ({
    id: row.id, ref: row.ref, details: JSON.parse(row.details), detailsHash: row.details_hash, terms: JSON.parse(row.terms),
    payout: row.payout, payoutProof: row.payout_proof, paidByPlatform: row.payout === config.platform, status: row.status, reason: row.reason, eventId: row.event_id, createdAt: row.created_at,
    approving: !row.event_id && (row.approving_at || 0) > seconds() - APPROVAL_TIME, txHash: row.tx_hash,
  });
  const requestRow = async (id, extra = "", ...args) =>
    (await db.get(`SELECT * FROM requests WHERE id = ? ${extra}`, Number(id), ...args)) || fail(404, "Event request not found.");

  const detailsByRef = async (ref) => JSON.parse(((await db.get("SELECT details FROM requests WHERE ref = ?", ref)) || fail(404, "Event not found.")).details);

  /** Everything needed to draw or describe a ticket that exists on the blockchain */
  async function mintedTicket(ticketId) {
    const eventId = Math.floor(ticketId / TICKETS_PER_EVENT);
    const [event, owner, now] = await Promise.all([chain.event(eventId), chain.ownerOf(ticketId), chain.now().catch(seconds)]);
    check(owner, "Ticket not found.", 404);
    const find = () => db.get("SELECT details, details_hash FROM requests WHERE event_id = ?", eventId);
    let row = await find();
    if (!row) {
      await linkedEvents(eventId);
      row = await find();
    }
    // Only the description that was approved on the blockchain may appear on a ticket
    check(row && row.details_hash === event.detailsHash, "Ticket not found.", 404);
    return { ticketId, details: JSON.parse(row.details), tier: await chain.tierOf(ticketId), state: event.state, stamp: stampFor(event, now) };
  }
  const stampFor = (event, now) => (event.state === STATE.CANCELLED ? "Event cancelled" : event.state > STATE.ACTIVE || now >= event.endsAt ? "Event ended" : null);
  const image = (picture, cache) => ({ picture, cache });
  // An approved ticket's picture never changes. s-maxage lets the host's network keep a copy, so it is drawn once.
  const LONG = "public, max-age=604800, s-maxage=604800";

  /** Copies new purchases and resales from the contract's log. False if some could not be read yet. */
  let copying = { at: 0, promise: null };
  function copyTrades() {
    if (!copying.promise || Date.now() - copying.at > 2000) {
      copying = { at: Date.now(), promise: (async () => {
        try {
          const { trades, next, caughtUp } = await chain.tradesFrom(Number((await db.meta("tradeBlock")) || config.deployBlock || 0));
          for (const { name, args, txHash, logIndex, block, at } of trades) {
            await db.run("INSERT INTO trades VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING", txHash, logIndex, args.eventId.toNumber(),
              args.ticketId.toNumber(), name === "TicketResold" ? args.seller : null, args.buyer, args.price.toString(), (args.royalty || 0).toString(), block, at);
          }
          await db.setMeta("tradeBlock", next);
          return caughtUp;
        } catch (error) {
          if (!(error instanceof ChainUnavailable)) throw error;
          return false;
        }
      })() };
    }
    return copying.promise;
  }
  const tradeView = (r) => ({ eventId: r.event_id, ticketId: r.ticket_id, seller: r.seller, buyer: r.buyer, price: r.price, royalty: r.royalty, txHash: r.tx_hash, at: r.at });
  const entryCounts = async () => new Map((await db.all("SELECT event_id, COUNT(*) AS n FROM redemptions GROUP BY event_id")).map((r) => [r.event_id, r.n]));
  const entryCount = async (eventId) => (await db.get("SELECT COUNT(*) AS n FROM redemptions WHERE event_id = ?", eventId)).n;

  // Tickets whose last scan was at the exit
  const outsideNow = async (eventId) => (await db.all("SELECT ticket_id FROM movements WHERE event_id = ? GROUP BY ticket_id HAVING MAX(step) % 2 = 1", eventId)).map((r) => r.ticket_id);

  const staffList = async (eventId) => ({ staff: await db.all("SELECT id, name, created_at FROM staff WHERE event_id = ? AND active = 1 ORDER BY id", eventId) });
  async function scanList(eventId) {
    const rows = await db.all(`SELECT scans.id, staff.name, ticket_id, result, reason, at FROM scans JOIN staff ON staff.id = staff_id
      WHERE scans.event_id = ? ORDER BY scans.id DESC LIMIT 200`, eventId);
    return { scans: rows.map((r) => ({ id: r.id, staff: r.name, ticketId: r.ticket_id, result: r.result, reason: r.reason, at: r.at })) };
  }

  async function report(eventId) {
    const [tickets, complete, payment, outside, redemptions] = await Promise.all([
      chain.tickets(eventId), copyTrades(), db.get("SELECT method, note, at FROM organizer_payments WHERE event_id = ?", eventId), outsideNow(eventId), db.all("SELECT ticket_id, at FROM redemptions WHERE event_id = ?", eventId)]);
    const trades = (await db.all("SELECT * FROM trades WHERE event_id = ? ORDER BY block DESC, log_index DESC LIMIT 1000", eventId)).map(tradeView);
    const entries = new Map(redemptions.map((r) => [r.ticket_id, r.at]));
    return {
      checkedIn: entries.size,
      outside: outside.length,
      organizerPayment: payment || null,
      tickets: tickets.map((t) => {
        const id = t.ticketId.toNumber();
        return { id, tier: t.tier, owner: ethers.constants.AddressZero === t.owner ? null : t.owner, checkedInAt: entries.get(id) || null, outside: outside.includes(id) };
      }),
      purchases: trades.filter((t) => !t.seller),
      resales: { complete, sales: trades.filter((t) => t.seller) },
    };
  }

  // --- Routes

  const routes = {
    "GET /api/status": async () => ({ network: config.network, chainId: config.chainId, contract: config.contract, time: seconds() }),
    "GET /api/rate": async () => ({ pkr: await getRate() }),

    "GET /api/events": async (req, { count }) => {
      await linkedEvents(Number(count) || 0);
      // Details stay as the exact text that was hashed, so the website can check them against the contract
      const [described, featured] = await Promise.all([db.all("SELECT event_id AS id, details FROM requests WHERE event_id IS NOT NULL"), db.all("SELECT event_id FROM featured")]);
      return { events: described, featured: featured.map((r) => r.event_id) };
    },
    // Latest purchases and resales. Everything here is already public on the blockchain.
    "GET /api/activity": async () => {
      const complete = await copyTrades();
      return { complete, trades: (await db.all("SELECT * FROM trades ORDER BY block DESC, log_index DESC LIMIT 12")).map(tradeView) };
    },
    // Ticket metadata and pictures. Public, and readable by wallets and marketplaces on other sites.
    "GET /api/tickets/:id": async (req, { id }) => {
      const ticket = await mintedTicket(Number(id));
      return ticketMetadata({ ...ticket, image: await gallery.forWallets(ticket.details, ticket.tier, ticket.ticketId, ticket.stamp), publicUrl: config.publicUrl });
    },
    // The website adds "ended" to the address after an event, because copies of the earlier picture are kept for a week
    "GET /api/tickets/:id/image.jpg": async (req, { id, size, ended }) => {
      const { details, tier, ticketId, stamp } = await mintedTicket(Number(id));
      return image(await gallery.ticket(details, tier, ticketId, size === "small", stamp), Boolean(stamp) === Boolean(ended) ? LONG : "no-store");
    },
    "GET /api/tickets/:id/history": async (req, { id }) => {
      const complete = await copyTrades();
      const trades = await db.all("SELECT * FROM trades WHERE ticket_id = ? ORDER BY block, log_index", Number(id));
      return { complete, serial: serialOf(Number(id) % 2 ** 40), trades: trades.map(tradeView) };
    },
    // The reference is random, so artwork of a request that is not public yet cannot be guessed
    "GET /api/artwork/:ref": async (req, { ref }) => image(await gallery.banner(await detailsByRef(ref)), LONG),
    "GET /api/artwork/:ref/:tier": async (req, { ref, tier }) => image(await gallery.ticket(await detailsByRef(ref), Number(tier), null, true), LONG),

    // Organizer accounts
    "POST /api/organizer/register": async (req, _, body, res) => {
      const username = text(body.username, "Username", 40, 3);
      check(/^[\w.@-]+$/.test(username), "Use letters, numbers, dots, dashes or @ in the username.");
      check(typeof body.password === "string" && body.password.length >= 10 && body.password.length <= 200, "The password needs at least 10 characters.");
      const password = await hashPassword(body.password);
      const user = await db.get("INSERT INTO users (username, password, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING RETURNING id", username, password, seconds());
      check(user, "That username is taken.", 409);
      await sessions.start(res, "organizer", user.id);
      return { username };
    },
    "POST /api/organizer/login": async (req, _, body, res) => {
      const username = String(body.username || "").trim();
      check(await loginLimit(`${req.ip}|${username.toLowerCase()}`), "Too many attempts. Wait 15 minutes and try again.", 429);
      const user = await db.get("SELECT * FROM users WHERE lower(username) = lower(?)", username);
      check(await checkPassword(String(body.password || "").slice(0, 200), user?.password), "The username or password is wrong.", 401);
      await sessions.start(res, "organizer", user.id);
      return { username: user.username };
    },
    "POST /api/organizer/logout": async (req, _, body, res) => (await sessions.end(req, res, "organizer"), {}),
    "GET /api/organizer": async (req) => {
      const user = await organizer(req);
      const load = () => db.all("SELECT * FROM requests WHERE organizer_id = ? ORDER BY id DESC", user.id);
      let rows = await load();
      if (rows.some((r) => r.status === "pending")) {
        await linkedEvents();
        rows = await load();
      }
      const entries = await entryCounts();
      return { username: user.username, requests: rows.map((r) => ({ ...requestView(r), checkedIn: entries.get(r.event_id) || 0 })) };
    },
    "POST /api/organizer/requests": async (req, _, body) => {
      const user = await organizer(req);
      check((await db.get("SELECT COUNT(*) AS n FROM requests WHERE organizer_id = ? AND status = 'pending'", user.id)).n < 20, "You have too many pending requests.");
      const { details, terms, ...wanted } = readRequest(body);
      const payout = wanted.payout || config.platform || fail(400, "Payout address is required.");
      check(!details.poster || (await gallery.hasPoster(details.poster)), "Upload the poster again.");
      const ref = crypto.randomBytes(6).toString("hex");
      // The reference makes every hash unique, even for two events with the same description
      const json = JSON.stringify({ ref, ...details });
      const { id } = await db.get(
        "INSERT INTO requests (organizer_id, ref, details, details_hash, terms, payout, payout_proof, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
        user.id, ref, json, ethers.utils.id(json), JSON.stringify(terms), payout, payout === config.platform ? "No wallet needed. ChainPass pays the organizer directly." : null, seconds());
      return requestView(await requestRow(id));
    },
    "POST /api/organizer/posters": async (req, _, body) => {
      check(await drawLimit((await organizer(req)).id), "Too many images. Wait 15 minutes and try again.", 429);
      const { hash, problem } = await gallery.savePoster(Buffer.from(String(body.image || ""), "base64"));
      check(hash, problem);
      return { poster: hash };
    },
    // Hands a linked picture to the organizer's own browser, which prepares it like an uploaded file
    "POST /api/organizer/fetch-image": async (req, _, body) => {
      check(await drawLimit((await organizer(req)).id), "Too many images. Wait 15 minutes and try again.", 429);
      const { type, data } = await downloadImage(text(body.url, "Image address", 2000)).catch((error) => fail(400, error.problem || "The image could not be downloaded."));
      return { type, image: data.toString("base64") };
    },
    "POST /api/organizer/preview": async (req, _, body) => {
      check(await drawLimit((await organizer(req)).id), "Too many previews. Wait 15 minutes and try again.", 429);
      const details = { ref: "preview", ...readDescription({ ...body, name: body.name?.trim() || "Your event", venue: body.venue?.trim() || "Venue" }),
        startsAt: integer(body.startsAt, "Start time", 0, seconds() + 700 * 86400) };
      check(!details.poster || (await gallery.hasPoster(details.poster)), "Upload the poster again.");
      return { designs: await gallery.preview(details, TIERS.map((_, i) => i)) };
    },
    "GET /api/organizer/requests/:id/payout-message": async (req, { id }) =>
      ({ message: payoutMessage(await requestRow(id, "AND organizer_id = ?", (await organizer(req)).id), config) }),
    "POST /api/organizer/requests/:id/payout-proof": async (req, { id }, body) => {
      const row = await requestRow(id, "AND organizer_id = ?", (await organizer(req)).id);
      check(row.status === "pending", "This request is no longer pending.");
      check(chain.messageSigner(payoutMessage(row, config), String(body.signature)) === row.payout, "That signature is not from the payout address.");
      await db.run("UPDATE requests SET payout_proof = 'Signed by the payout wallet' WHERE id = ?", row.id);
      return requestView(await requestRow(id));
    },
    "GET /api/organizer/events/:id/report": async (req, { id }) => (await eventOwner(req, id), report(Number(id))),
    // Gate staff belong to the organizer, who runs the door. The admin can only look.
    "GET /api/organizer/events/:id/staff": async (req, { id }) => (await eventOwner(req, id), staffList(Number(id))),
    "GET /api/organizer/events/:id/scans": async (req, { id }) => (await eventOwner(req, id), scanList(Number(id))),
    "POST /api/organizer/events/:id/staff": async (req, { id }, body) => {
      const user = await eventOwner(req, id);
      const eventId = Number(id);
      const name = text(body.name, "Name", 60);
      check((await staffList(eventId)).staff.length < MAX_STAFF, `An event can have up to ${MAX_STAFF} gate staff.`);
      const code = createStaffCode();
      await db.run("INSERT INTO staff (event_id, name, code_hash, created_at) VALUES (?, ?, ?, ?)", eventId, name, hashStaffCode(code), seconds());
      await audit(user.username, "add gate staff", name, { eventId });
      // Shown once. Only its hash is stored.
      return { code };
    },
    // The row stays, switched off, because the scan record names who scanned. The code and every open session stop working at once.
    "POST /api/organizer/staff/:id/remove": async (req, { id }) => {
      await organizer(req);
      const row = (await db.get("SELECT name, event_id FROM staff WHERE id = ? AND active = 1", Number(id))) || fail(404, "Staff member not found.");
      const user = await eventOwner(req, row.event_id);
      await db.run("UPDATE staff SET active = 0 WHERE id = ?", Number(id));
      await db.run("DELETE FROM sessions WHERE kind = 'staff' AND subject = ?", String(Number(id)));
      await audit(user.username, "remove gate staff", row.name, { eventId: row.event_id });
      return {};
    },

    // The administrator: one account from the server's settings. There is no route that creates another.
    "POST /api/admin/login": async (req, _, body, res) => {
      check(config.admin, "Admin sign-in is not set up on this server. Run: npm run admin:password", 503);
      check(await loginLimit(`admin|${req.ip}`), "Too many attempts. Wait 15 minutes and try again.", 429);
      const known = sameText(String(body.email || "").trim().toLowerCase(), config.admin.email);
      const correct = await checkPassword(String(body.password || "").slice(0, 200), config.admin.passwordHash);
      if (!known || !correct) {
        await audit("unknown", "failed sign-in");
        fail(401, "The email or password is wrong.");
      }
      await sessions.start(res, "admin", adminSubject());
      await audit(config.admin.email, "sign in");
      return { email: config.admin.email };
    },
    "POST /api/admin/logout": async (req, _, body, res) => {
      await audit(await admin(req), "sign out");
      await sessions.end(req, res, "admin");
      return {};
    },
    "GET /api/admin": async (req) => {
      const email = await admin(req);
      await linkedEvents();
      const [rows, reports, entries, operator, platform] = await Promise.all([
        db.all("SELECT requests.*, users.username FROM requests JOIN users ON users.id = organizer_id ORDER BY requests.id DESC"),
        db.all("SELECT event_id, ticket_id, owner, message, at FROM reports ORDER BY id DESC LIMIT 200"),
        entryCounts(), chain.operator(), chain.platformWallet()]);
      return {
        email, operator, platform,
        requests: rows.map((r) => ({
          ...requestView(r), organizer: r.username, checkedIn: entries.get(r.event_id) || 0,
          reports: reports.filter((p) => p.event_id === r.event_id).map((p) => ({ ticketId: p.ticket_id, owner: p.owner, message: p.message, at: p.at })),
        })),
      };
    },
    // Decides where the platform's money goes, so the password is asked again
    "POST /api/admin/platform-wallet": async (req, _, body) => {
      const email = await admin(req);
      const wallet = address(body.address, "Wallet");
      check(await loginLimit(`wallet|${req.ip}`), "Too many attempts. Wait 15 minutes and try again.", 429);
      check(await checkPassword(String(body.password || "").slice(0, 200), config.admin.passwordHash), "The password is wrong.", 400);
      const { wallet: before } = (await chain.platformWallet()) || {};
      check(wallet !== before, "That is already the admin wallet.");
      const hash = await chain.actOnPlatform("setWallet", [wallet]);
      await audit(email, "change admin wallet", `From ${before} to ${wallet}`, { txHash: hash });
      return { hash };
    },
    "POST /api/admin/platform-wallet/send": async (req) => {
      const email = await admin(req);
      const hash = await chain.actOnPlatform("send", [config.token]);
      await audit(email, "send platform money to admin wallet", (await chain.platformWallet()).wallet, { txHash: hash });
      return { hash };
    },
    "POST /api/admin/events/:id/feature": async (req, { id }, body) => {
      const email = await admin(req);
      const eventId = Number(id);
      await chain.event(eventId);
      if (body.featured === true) await db.run("INSERT INTO featured VALUES (?) ON CONFLICT DO NOTHING", eventId);
      else await db.run("DELETE FROM featured WHERE event_id = ?", eventId);
      await audit(email, body.featured === true ? "feature event" : "stop featuring event", null, { eventId });
      return {};
    },
    /** Written down once, after settlement, for organizers who are paid outside the blockchain */
    "POST /api/admin/events/:id/organizer-payment": async (req, { id }, body) => {
      const email = await admin(req);
      const eventId = Number(id);
      const method = ["Cash", "Bank transfer", "Crypto transfer"].find((m) => m === body.method) || fail(400, "Choose how the organizer was paid.");
      const note = text(body.note, "Note", 200, 5);
      const event = await chain.event(eventId);
      check(event.payout === config.platform, "This organizer is paid by the contract, to their own wallet.");
      check(event.state === STATE.SETTLED, "Settle the event first.");
      const added = await db.run("INSERT INTO organizer_payments VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING", eventId, method, note, seconds());
      check(added === 1, "This payment was already written down.", 409);
      await audit(email, "pay organizer", `${method}: ${note}`, { eventId });
      return {};
    },
    "POST /api/admin/requests/:id/confirm-payout": async (req, { id }, body) => {
      const email = await admin(req);
      const row = await requestRow(id, "AND status = 'pending'");
      const note = text(body.note, "How you checked the address", 200, 10);
      await db.run("UPDATE requests SET payout_proof = ? WHERE id = ?", `Confirmed by ChainPass: ${note}`, row.id);
      await audit(email, "confirm payout address", `${JSON.parse(row.details).name}, ${row.payout}: ${note}`);
      return requestView(await requestRow(id));
    },
    "POST /api/admin/requests/:id/approve": async (req, { id }, body) => {
      const email = await admin(req);
      const disputeWindow = integer(body.disputeWindow, "Time for problem reports", 0, 30 * 86400);
      await linkedEvents();
      const row = await requestRow(id, "AND status = 'pending'");
      check(row.payout_proof, "Confirm the payout address first.");
      // Only one approval can get past this line, so a double tap never creates the event twice
      const claimed = await db.run("UPDATE requests SET approving_at = ? WHERE id = ? AND status = 'pending' AND (approving_at IS NULL OR approving_at < ?)", seconds(), row.id, seconds() - APPROVAL_TIME);
      check(claimed === 1, "This event is already being approved.", 409);
      const { tiers, ...terms } = JSON.parse(row.terms);
      let hash;
      try {
        hash = await chain.act("createTieredEvent", [{ ...terms, payout: row.payout, disputeWindow, detailsHash: row.details_hash }, tiers.map((t) => ({ ...t, sold: 0 })), true]);
      } catch (error) {
        // Nothing was sent, so it can be tried again at once
        if (error.unsent) await db.run("UPDATE requests SET approving_at = NULL WHERE id = ?", row.id);
        throw error;
      }
      await db.run("UPDATE requests SET tx_hash = ? WHERE id = ?", hash, row.id);
      await audit(email, "approve event", JSON.parse(row.details).name, { txHash: hash });
      return { hash };
    },
    "POST /api/admin/requests/:id/reject": async (req, { id }, body) => {
      const email = await admin(req);
      const row = await requestRow(id, "AND status = 'pending'");
      const reason = text(body.reason, "Reason", 300);
      const changed = await db.run("UPDATE requests SET status = 'rejected', reason = ? WHERE id = ? AND status = 'pending' AND (approving_at IS NULL OR approving_at < ?)", reason, row.id, seconds() - APPROVAL_TIME);
      check(changed === 1, "This event is already being approved.", 409);
      await audit(email, "reject request", `${JSON.parse(row.details).name}: ${reason}`);
      return requestView(await requestRow(id));
    },
    "POST /api/admin/events/:id/action": async (req, { id }, body) => {
      const email = await admin(req);
      const eventId = Number(id);
      let action = Object.hasOwn(EVENT_ACTIONS, String(body.action)) && EVENT_ACTIONS[body.action];
      if (body.action === "send-refunds") {
        const ids = (await chain.tickets(eventId)).filter((t) => t.owner !== ethers.constants.AddressZero).slice(0, REFUND_BATCH).map((t) => t.ticketId.toNumber());
        check(ids.length, "Every ticket was already refunded.");
        action = { call: "refundTickets", args: () => [ids], label: `send ${ids.length} refunds` };
      }
      check(action, "That action does not exist.");
      const hash = await chain.act(action.call, action.args(eventId));
      await audit(email, action.label, null, { txHash: hash, eventId });
      return { hash };
    },
    "GET /api/admin/events/:id/staff": async (req, { id }) => {
      await admin(req);
      return staffList(Number(id));
    },
    "GET /api/admin/events/:id/report": async (req, { id }) => (await admin(req), report(Number(id))),
    "GET /api/admin/events/:id/scans": async (req, { id }) => {
      await admin(req);
      return scanList(Number(id));
    },
    "GET /api/admin/audit": async (req) => {
      await admin(req);
      const rows = await db.all("SELECT * FROM audit ORDER BY id DESC LIMIT 200");
      return { audit: rows.map((r) => ({ id: r.id, actor: r.actor, action: r.action, detail: r.detail, txHash: r.tx_hash, eventId: r.event_id, at: r.at })) };
    },

    // Gate staff, signed in with a code for one event
    "POST /api/gate/login": async (req, _, body, res) => {
      const row = (await db.get("SELECT * FROM staff WHERE code_hash = ? AND active = 1", hashStaffCode(body.code || ""))) || fail(401, "That staff code is not valid.");
      await sessions.start(res, "staff", row.id);
      return { eventId: row.event_id, name: row.name };
    },
    "POST /api/gate/logout": async (req, _, body, res) => (await sessions.end(req, res, "staff"), {}),
    "GET /api/gate": async (req) => {
      const row = await staff(req);
      const [recent, checkedIn, outside] = await Promise.all([
        db.all("SELECT id, ticket_id, result, reason, at, staff_id FROM scans WHERE event_id = ? AND result IN ('valid', 'exit') ORDER BY id DESC LIMIT 8", row.event_id),
        entryCount(row.event_id), outsideNow(row.event_id)]);
      return {
        eventId: row.event_id, name: row.name, checkedIn, outside: outside.length,
        recent: recent.map((r) => ({ id: r.id, ticketId: r.ticket_id, what: r.result === "exit" ? "out" : r.reason ? "back" : "in", at: r.at, mine: r.staff_id === row.id })),
      };
    },
    "POST /api/gate/scan": async (req, _, body) => {
      const row = await staff(req);
      check(typeof body.code === "string" && body.code.length < 1000, "The QR code is missing.");
      check(/^[0-9a-f-]{16,64}$/i.test(body.scanId || ""), "The scan reference is missing.");
      check(["in", "out", undefined].includes(body.direction), "Choose coming in or going out.");
      return gate.scan(body.code, body.scanId, row, body.direction === "out");
    },
    "POST /api/entry-status": async (req, _, body) => gate.status(body.code),

    // Resale listings: signed messages, no transaction
    "GET /api/listings": async () => {
      const rows = await db.all("SELECT * FROM listings WHERE expiry > ?", seconds() + 30);
      const events = new Map((await chain.events()).map((e) => [e.id, e]));
      const now = rows.length ? await chain.now() : 0;
      const open = rows.filter((r) => events.get(r.event_id)?.state === STATE.ACTIVE && now < events.get(r.event_id).checkInAt);
      const tickets = new Map();
      await Promise.all([...new Set(open.map((r) => r.event_id))].map(async (id) => (await chain.tickets(id)).forEach((t) => tickets.set(t.ticketId.toNumber(), t))));
      const live = open.filter((r) => tickets.get(r.ticket_id)?.owner === r.seller && tickets.get(r.ticket_id).listingNonce.toString() === r.nonce);
      return { listings: live.map((r) => ({ ticketId: r.ticket_id, eventId: r.event_id, seller: r.seller, price: r.price, nonce: r.nonce, expiry: r.expiry, signature: r.signature })) };
    },
    "POST /api/listings": async (req, _, body) => {
      const listing = {
        ticketId: integer(body.ticketId, "Ticket", TICKETS_PER_EVENT, Number.MAX_SAFE_INTEGER),
        price: amount(body.price, "Price"), nonce: amount(body.nonce, "Listing number", 0n),
        expiry: integer(body.expiry, "Expiry", seconds() + 60, seconds() + 30 * 86400),
      };
      const eventId = Math.floor(listing.ticketId / TICKETS_PER_EVENT);
      const [event, owner, nonce, now] = await Promise.all([chain.event(eventId), chain.ownerOf(listing.ticketId), chain.listingNonce(listing.ticketId), chain.now()]);
      check(event.state === STATE.ACTIVE && now < event.checkInAt, "Resale is closed for this event.");
      const [lowest, highest] = await chain.resaleLimits(event, listing.ticketId);
      check(highest.gte(listing.price) && lowest.lte(listing.price), "The price is outside the allowed range.");
      check(nonce.eq(listing.nonce), "This listing is out of date. Try again.");
      check(owner && chain.listingSigner(listing, String(body.signature)) === owner, "The listing was not signed by the ticket owner.", 403);
      // An earlier signature stays valid on-chain until it expires or is cancelled, so a new price must not hide it
      const earlier = await db.get("SELECT 1 FROM listings WHERE ticket_id = ? AND nonce = ? AND expiry > ?", listing.ticketId, listing.nonce, seconds());
      check(!earlier, "This ticket is already listed. Remove that listing first.", 409);
      await db.run(`INSERT INTO listings VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (ticket_id) DO UPDATE SET
        seller = excluded.seller, price = excluded.price, nonce = excluded.nonce, expiry = excluded.expiry, signature = excluded.signature, created_at = excluded.created_at`,
        listing.ticketId, eventId, owner, listing.price, listing.nonce, listing.expiry, String(body.signature), seconds());
      return {};
    },

    // Problems reported by ticket owners, for the dispute window
    "POST /api/reports": async (req, _, body) => {
      const ticketId = integer(body.ticketId, "Ticket", TICKETS_PER_EVENT, Number.MAX_SAFE_INTEGER);
      const message = text(body.message, "Description", 500, 10);
      const owner = await chain.ownerOf(ticketId);
      const signed = `ChainPass problem report\n\nTicket: ${ticketId}\nNetwork: ${config.chainId}\n\n${message}`;
      check(owner && chain.messageSigner(signed, String(body.signature)) === owner, "Only the ticket owner can report a problem.", 403);
      await db.run(`INSERT INTO reports (event_id, ticket_id, owner, message, at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (ticket_id) DO UPDATE SET owner = excluded.owner, message = excluded.message, at = excluded.at`,
        Math.floor(ticketId / TICKETS_PER_EVENT), ticketId, owner, message, seconds());
      return {};
    },
  };

  const compiled = Object.entries(routes).map(([key, handler]) => {
    const [method, route] = key.split(" ");
    return { method, handler, pattern: new RegExp(`^${route.replace(".", "\\.").replace(":id", "(?<id>\\d{1,15})").replace(":ref", "(?<ref>[0-9a-f]{12})").replace(":tier", "(?<tier>[0-2])")}$`) };
  });

  async function handleApi(req, res, { pathname, searchParams }) {
    // HEAD asks for the headers of a GET answer. Node leaves the body out by itself.
    const method = req.method === "HEAD" ? "GET" : req.method;
    const route = compiled.find((r) => r.method === method && r.pattern.test(pathname));
    if (!route) fail(404, "Not found.");
    // Browsers cannot send JSON across sites without permission, which this server never gives
    if (req.method === "POST") check((req.headers["content-type"] || "").startsWith("application/json"), "Send JSON.", 415);
    if (/login|register/.test(pathname)) check(await addressLimit(req.ip), "Too many attempts. Wait 15 minutes and try again.", 429);
    await (checked ||= checkDatabase().catch((error) => { checked = null; throw error; }));
    const body = req.method === "POST" ? await readJson(req, pathname.endsWith("/posters") ? MAX_POSTER : 32768) : undefined;
    return route.handler(req, { count: searchParams.get("count"), size: searchParams.get("size"), ended: searchParams.get("ended"), ...route.pattern.exec(pathname).groups }, body, res);
  }

  async function handler(req, res) {
    req.ip = (config.trustProxy && req.headers["x-real-ip"]) || req.socket.remoteAddress;
    try {
      const url = new URL(req.url, "http://localhost");
      const { pathname } = url;
      if (!pathname.startsWith("/api/") && pathname !== "/api") return serveWebsite(config, pathname, res);
      // Wallets and marketplaces read tickets from their own pages. These answers are public and need no sign-in.
      if (/^\/api\/tickets\//.test(pathname)) res.setHeader("Access-Control-Allow-Origin", "*");
      const result = await handleApi(req, res, url);
      if (result.picture) return sendImage(res, result);
      send(res, 200, result);
    } catch (error) {
      if (error instanceof HttpError) return send(res, error.status, { error: error.message });
      if (error instanceof ChainUnavailable) return send(res, 503, { error: `${config.network} could not be reached. Try again.` });
      if (error.refusal) return send(res, 404, { error: error.message });
      console.error(error);
      send(res, 500, { error: "Something went wrong on the server." });
    }
  }
  return { handler, db };
}

/** The same server as a normal program, for your own computer */
function createApp(config, overrides) {
  const { handler, db } = createHandler(config, overrides);
  const server = http.createServer(handler);
  server.on("close", () => db.close());
  return server;
}

function sendImage(res, { picture, cache }) {
  res.writeHead(200, { "Content-Type": picture.type, "Content-Length": picture.data.length, "Cache-Control": cache, "X-Content-Type-Options": "nosniff" });
  res.end(picture.data);
}

function send(res, status, body) {
  if (res.headersSent) return;
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify(body));
}

// A 3 MB image, written as text
const MAX_POSTER = 4 * 1024 * 1024 + 1024;

async function readJson(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= limit) chunks.push(chunk);
    // Reading a little further lets the browser receive the message below instead of a broken connection
    else if (size > limit * 4) break;
  }
  check(size <= limit, "The file or message is too large.", 413);
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch (_) {}
  return fail(400, "The request could not be read.");
}

// --- Website files, when frontend/build exists ------------------------------

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain",
};
const { headers: SECURITY_HEADERS } = require("../vercel.json").headers[0];

function serveWebsite({ website, isLocal }, pathname, res) {
  const root = path.resolve(website);
  let file = path.join(root, decodeURIComponent(pathname));
  if (!`${file}${path.sep}`.startsWith(root + path.sep)) return send(res, 404, { error: "Not found." });
  if (!path.extname(file)) file = path.join(root, "index.html");
  fs.readFile(file, (error, data) => {
    if (error) return send(res, 404, { error: "Not found." });
    // Local development talks to a blockchain on http, which the production policy does not allow
    const local = "connect-src 'self' https: http://127.0.0.1:8545 http://127.0.0.1:8546";
    for (const { key, value } of SECURITY_HEADERS) res.setHeader(key, isLocal ? value.replace("connect-src 'self' https:", local) : value);
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
}

module.exports = { createApp, createHandler };
