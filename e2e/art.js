// Ticket artwork from the organizer's form to the buyer's gallery. Run after flow.js, which creates the accounts
const { ethers } = require("ethers");
const fs = require("fs");
const crypto = require("crypto");
const { CHAIN_ID, SYMBOL, adminSignIn, buyTickets, chromium, rpc, check, user, go, connect, done, errors, OUT, BASE, fails } = require("./lib");
const { tickets: TICKETS } = JSON.parse(fs.readFileSync(OUT + "deployments.json"))[CHAIN_ID];
const NAME = "Artwork Gala";
const local = (seconds) => {
  const d = new Date(seconds * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const shows = (locator) => locator.first().waitFor().then(() => true, () => false);
const hash = (data) => crypto.createHash("sha256").update(data).digest("hex");
const fetchBytes = async (url) => Buffer.from(await (await fetch(url)).arrayBuffer());

(async () => {
  const A = await rpc("eth_accounts");
  const b = await chromium.launch({ channel: "chrome" });
  const [org, admin, buyer, guest] = await Promise.all([user(b, A[1]), user(b, A[0]), user(b, A[6]), user(b, null)]);
  const contract = new ethers.Contract(
    TICKETS, ["function tokenURI(uint) view returns (string)"], new ethers.providers.StaticJsonRpcProvider("http://127.0.0.1:8546", CHAIN_ID));
  try {
    // --- Organizer designs the tickets
    await go(org, "/organizer/new");
    await org.getByLabel("Username").fill("ahmed-events");
    await org.getByLabel("Password").fill("long enough password");
    await org.getByRole("button", { name: "Sign in" }).click();
    const f = (label) => org.getByLabel(label);
    const day = Math.floor(Date.now() / 1000) + 20 * 86400;
    await f("Event title").fill(NAME);
    await f("Artist or performer").fill("The Test Players");
    await f("Venue").fill("City Hall");
    await f("City", { exact: true }).fill("Wah Cantt");
    await f("Starts").fill(local(day));
    await f("Check-in opens").fill(local(day - 7200));
    await f("Ends").fill(local(day + 7200));
    const preview = org.locator("[data-preview]");
    const designs = async () => {
      // Drawing starts after a pause in typing
      await org.waitForTimeout(1300);
      await org.locator("[data-preview=ready]").waitFor();
      return preview.locator("img").evaluateAll((list) => list.map((i) => [i.alt, i.naturalWidth, i.src.length, i.src.slice(-80)].join()));
    };
    const stage = await designs();
    check("form previews General, VIP and Platinum", stage.length === 3 && new Set(stage).size === 3 && /General.*500/.test(stage[0]), stage.join(" "));
    await org.getByText("Velvet").click();
    const velvet = await designs();
    check("another theme changes the preview", velvet[0] !== stage[0]);
    await f("Artist photo or poster").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
    check("a broken image file is refused", await shows(org.getByText("not an image your browser can open")));
    await f("Artist photo or poster").setInputFiles("frontend/public/hero.jpg");
    await org.getByRole("button", { name: "Change image" }).waitFor({ timeout: 45000 });
    const cut = await designs();
    check("AI in the browser cuts out the person and puts them on the theme", cut[0] !== velvet[0] && (await org.getByRole("checkbox", { name: /Cut out the artist/ }).isChecked()));
    await org.locator("[data-preview]").screenshot({ path: OUT + "art-cutout.png" });
    await org.getByText("Two-tone").click();
    check("an image style changes the preview", (await designs())[0] !== cut[0]);
    await org.getByText("Original", { exact: true }).click();
    await org.getByText("Cut out the artist with AI").click();
    check("the cut-out can be turned off", (await designs())[0] !== cut[0] && !(await org.getByRole("checkbox", { name: /Cut out the artist/ }).isChecked()));
    await org.getByText("Cut out the artist with AI").click();
    await designs();
    await org.getByLabel("Link to an image").fill("https://127.0.0.1/private.jpg");
    await org.getByRole("button", { name: "Use link" }).click();
    check("a link to a private address is refused", await shows(org.getByText("Enter a full image address")));
    await org.route("**/api/organizer/fetch-image", (route) => route.fulfill({ json: { type: "image/jpeg", image: fs.readFileSync("frontend/public/hero.jpg").toString("base64") } }));
    await org.getByLabel("Link to an image").fill("https://images.example/artist.jpg");
    await org.getByRole("button", { name: "Use link" }).click();
    await org.getByLabel("Link to an image").and(org.locator("[value='']")).waitFor({ timeout: 45000 });
    check("a linked image is used like an uploaded one", (await designs())[0] === cut[0]);
    await f("Ticket price").fill("10");
    await f("Number of tickets").fill("6");
    await org.getByText("Add VIP tickets").click();
    await f("VIP price").fill("25");
    await f("VIP quantity").fill("3");
    await org.getByText("Add Platinum tickets").click();
    await f("Platinum price").fill("60");
    await f("Platinum quantity").fill("1");
    await f("Lowest resale price").fill("5");
    await f("Highest resale price").fill("15");
    await org.getByText("Pay to my own wallet").click();
    await f("Payout wallet address").fill(A[1]);
    await org.getByRole("button", { name: "Send for approval" }).click();
    check("a poster needs permission to be confirmed", await shows(org.getByText("Confirm that you may use this image")));
    await org.getByText("I own this image or have permission").click();
    await org.screenshot({ path: OUT + "art-form.png", fullPage: true });
    await org.getByRole("button", { name: "Send for approval" }).click();
    await org.waitForURL(/organizer$/);
    await connect(org);
    await org.locator("[data-request]", { hasText: NAME }).getByRole("button", { name: "Sign to confirm" }).click();
    await org.getByText("Payout address confirmed").waitFor();

    // --- Admin reviews and approves
    await adminSignIn(admin);
    const card = admin.locator("[data-request]", { hasText: NAME });
    await card.locator("[data-picture=ready]").nth(2).waitFor();
    check("admin sees all three designs before approving", (await card.locator("[data-picture=ready]").count()) === 3);
    await admin.screenshot({ path: OUT + "art-admin.png", fullPage: true });
    await card.getByRole("button", { name: "Approve" }).click();
    await admin.getByRole("alertdialog").getByRole("button", { name: "Approve and open sales" }).click();
    await admin.getByRole("article").filter({ hasText: NAME }).waitFor();
    const EVENT = Number(/(\d+)$/.exec(await admin.locator("a", { has: admin.getByRole("article").filter({ hasText: NAME }) }).getAttribute("href"))[1]);

    // --- Buyer
    await go(buyer, `/events/${EVENT}`);
    await connect(buyer);
    await buyer.locator("button:visible", { hasText: `Get 1,000 ${SYMBOL}` }).or(buyer.locator("button:visible", { hasText: "Buy ticket" })).first().waitFor();
    if (await buyer.locator("button:visible", { hasText: "Get 1,000" }).count()) {
      await buyer.locator("button:visible", { hasText: "Get 1,000" }).click();
      await done(buyer, `Get ${SYMBOL}`);
    }
    const buy = async (type) => {
      await buyer.locator("label:visible", { hasText: new RegExp(`^${type}`) }).click();
      return buyTickets(buyer);
    };
    const before = Number(await rpc("eth_getTransactionCount", [A[6], "latest"]));
    await buy("General");
    await buy("VIP");
    await buy("Platinum");
    check("each type is bought in one transaction, with none for the artwork", Number(await rpc("eth_getTransactionCount", [A[6], "latest"])) - before === 3);
    check("a sold-out type cannot be chosen", await shows(buyer.locator("label:visible", { hasText: /^PlatinumSold out/ })));
    await buyer.screenshot({ path: OUT + "art-event.png", fullPage: true });

    // --- My tickets
    await go(buyer, "/tickets");
    await buyer.locator("article [data-picture=ready]").nth(2).waitFor();
    check("My tickets shows three different ticket pictures", (await buyer.locator("article [data-picture=ready] img").evaluateAll((l) => new Set(l.map((i) => i.src)).size)) === 3);
    check("pictures describe the ticket for screen readers", await shows(buyer.getByAltText(`VIP ticket 00002 for ${NAME}`)));
    await buyer.screenshot({ path: OUT + "art-tickets.png", fullPage: true });
    const vip = EVENT * 1e6 + 2;
    await buyer.locator(`[data-ticket='${vip}']`).getByAltText(/VIP ticket/).click();
    await buyer.waitForURL(new RegExp(`/tickets/${vip}$`));
    await buyer.locator("[data-picture=ready]").first().waitFor();
    check("a ticket opens its own page with the entry QR section", await shows(buyer.getByRole("heading", { name: "Entry QR" })));
    check("before check-in the page says when the QR opens", await shows(buyer.getByText(/Your entry QR appears here when check-in opens/)));
    const shown = await buyer.locator("[data-picture=ready] img").first().getAttribute("src");
    const metadata = await (await fetch(await contract.tokenURI(vip))).json();
    check("the ticket page shows its serial and purchase", (await shows(buyer.getByText(/^CP-\w{4}-\w{4}$/))) && (await shows(buyer.getByText(`Created and sold for 25 ${SYMBOL}`))));
    check("tokenURI leads to metadata for this ticket", metadata.name === `${NAME} - VIP Ticket #00002`, metadata.name);
    check("wallets and the website get the same picture", hash(await fetchBytes(metadata.image)) === hash(await fetchBytes(`${BASE + shown}?size=small`)));
    await buyer.getByRole("button", { name: "Add to wallet" }).click();
    check("the ticket can be offered to the wallet", await shows(buyer.getByText("Your wallet accepted the request")));
    await buyer.screenshot({ path: OUT + "art-ticket.png", fullPage: true });
    await go(guest, `/tickets/${vip}`);
    check("a visitor sees the ticket but no QR", (await shows(guest.getByText("Is this your ticket?"))) && (await guest.getByRole("button", { name: "Create entry QR" }).count()) === 0);
    await go(guest, `/tickets/${EVENT * 1e6 + 9}`);
    check("a ticket that was never sold is not found", await shows(guest.getByText("Ticket not found")));

    // --- Collection
    await go(guest, "/collection");
    await guest.locator("[data-ticket] [data-picture=ready]").nth(4).waitFor();
    const cards = await guest.locator("[data-ticket]").count();
    check("the collection shows tickets of several events", new Set(await guest.locator("[data-ticket]").evaluateAll((l) => l.map((x) => x.dataset.ticket.slice(0, 1)))).size > 1, cards);
    await guest.getByLabel("Ticket type").selectOption({ label: "Platinum" });
    check("the collection can be filtered by type", (await guest.locator("[data-ticket]").count()) === 1);

    // --- Pictures that do not load
    let asked = 0;
    await guest.route("**/image.png**", (route) => (++asked <= 1 ? route.abort() : route.fallback()));
    await go(guest, `/tickets/${vip}`);
    check("a picture that fails once is loaded again", await shows(guest.locator("[data-picture=ready]")), asked);
    await guest.unrouteAll();
    await guest.route("**/image.png**", (route) => route.abort());
    await go(guest, `/tickets/${vip}`);
    check("a picture that keeps failing becomes a readable ticket", (await shows(guest.locator("[data-picture=failed]"))) && (await shows(guest.getByText("Your ticket is not affected"))));
    await guest.screenshot({ path: OUT + "art-fallback.png" });
  } catch (e) {
    check("artwork flow finished", false, e.message.slice(0, 600));
    await Promise.all(Object.entries({ org, admin, buyer, guest }).map(([n, p]) => p.screenshot({ path: OUT + "art-fail-" + n + ".png" }).catch(() => {})));
  }
  // Blocked pictures are part of the test
  console.log("console errors:", [...new Set(errors)].filter((e) => !/ERR_FAILED/.test(e)));
  console.log("failures:", fails());
  await b.close();
  process.exit(fails() ? 1 : 0);
})();
