// Full product flow in Chrome: organizer, admin, buyers, resale, gate staff, refund and settlement
const { ethers } = require("ethers");
const fs = require("fs");
const { ADMIN, CHAIN_ID, SYMBOL, adminSignIn, buyTickets, chromium, rpc, check, user, go, connect, done, cam, camBrowser, errors, OUT, fails } = require("./lib");
const PROXY = "http://127.0.0.1:8091";
const DAY = 86400;
const { token: TOKEN } = JSON.parse(fs.readFileSync(OUT + "deployments.json"))[CHAIN_ID];
const local = (seconds) => {
  const d = new Date(seconds * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const shows = (locator) =>
  locator
    .first()
    .waitFor()
    .then(
      () => true,
      () => false,
    );
const count = async (a) => Number(await rpc("eth_getTransactionCount", [a, "latest"]));
const balance = async (a) => {
  const data = "0x70a08231" + a.slice(2).toLowerCase().padStart(64, "0");
  return Number(ethers.utils.formatUnits(await rpc("eth_call", [{ to: TOKEN, data }, "latest"]), 6));
};

(async () => {
  const A = await rpc("eth_accounts");
  const b = await chromium.launch({ channel: "chrome" });
  const pages = {};
  const people = { admin: 0, org: 1, alice: 2, bob: 3, zara: 4, eve: 5 };
  await Promise.all(Object.entries(people).map(async ([name, i]) => (pages[name] = await user(b, A[i]))));
  pages.staff = await user(b, null);
  const { admin, org, alice, bob, zara, eve, staff } = pages;
  const start = Math.floor(Date.now() / 1000) + 2 * DAY;

  // Moves the blockchain and every open page to the same moment
  const travel = async (seconds) => {
    await rpc("evm_setNextBlockTimestamp", [seconds]);
    await rpc("evm_mine");
    await Promise.all(Object.values(pages).map((p) => p.context().clock.setSystemTime(seconds * 1000)));
  };
  const request = async (name) => {
    await go(org, "/organizer/new");
    const f = (label) => org.getByLabel(label);
    await f("Event title").fill(name);
    await f("Description").fill("A night of live student bands.");
    await f("Venue").fill("University Auditorium");
    await f("Starts").fill(local(start));
    await f("Check-in opens").fill(local(start - 7200));
    await f("Ends").fill(local(start + 7200));
    await f("Ticket price").fill("10");
    await f("Number of tickets").fill("6");
    await f("Lowest resale price").fill("5");
    await f("Highest resale price").fill("15");
    await org.getByText("Pay to my own wallet").click();
    await f("Payout wallet address").fill(A[1]);
    await org.screenshot({ path: OUT + "request.png", fullPage: true });
    await org.getByRole("button", { name: "Send for approval" }).click();
    await org.waitForURL(/organizer$/);
    await org.locator("[data-request]", { hasText: name }).waitFor();
  };
  const approve = async (name) => {
    const card = admin.locator("[data-request]", { hasText: name });
    await card.getByRole("button", { name: "Approve" }).click();
    const dialog = admin.getByRole("alertdialog");
    await dialog.getByLabel("Time for problem reports before payout").selectOption("600");
    await dialog.getByRole("button", { name: "Approve and open sales" }).click();
    await admin.getByRole("article").filter({ hasText: name }).waitFor();
  };
  const buy = async (p, n) => {
    const [id] = await buyTickets(p);
    if (id % 1e6 !== n) throw new Error(`Bought ticket ${id}, expected #${n}`);
  };
  const sell = async (p, id, price) => {
    await go(p, "/tickets");
    await p.locator(`[data-ticket='${id}']`).getByRole("button", { name: "Resell" }).click();
    const dialog = p.getByRole("dialog");
    await dialog.getByLabel("Your price").fill(price);
    return dialog;
  };
  const list = async (p, dialog) => {
    await dialog.getByRole("button", { name: "List for resale" }).click();
    await p.getByRole("button", { name: "Remove from resale" }).waitFor();
  };
  const showQr = async (p, button, file) => {
    await p.getByRole("button", { name: button }).click();
    await p.getByTestId("entry-qr").waitFor();
    await p.getByTestId("entry-qr").screenshot({ path: OUT + file });
  };
  const qr = async (p, id, file) => {
    await go(p, "/tickets");
    await p.locator(`[data-ticket='${id}']`).getByRole("link", { name: "View QR" }).click();
    await showQr(p, "Create entry QR", file);
  };
  const result = (p) => p.locator("[data-result]");
  const scanPhoto = async (file, direction = "Coming in") => {
    await go(staff, "/gate");
    await staff.getByRole("button", { name: direction }).click();
    await staff.getByLabel("Photo of a QR code").setInputFiles(OUT + file);
    await result(staff).waitFor({ timeout: 30000 });
    return [await result(staff).getAttribute("data-result"), await result(staff).innerText()];
  };

  try {
    // --- Organizer and admin
    await go(org, "/organizer");
    await org.getByRole("button", { name: "Create an account" }).click();
    await org.getByLabel("Username").fill("ahmed-events");
    await org.getByLabel("Password").fill("long enough password");
    await org.getByRole("button", { name: "Create account" }).click();
    await org.getByText("No events yet").waitFor();
    check(
      "organizer signs up without a wallet",
      await org.locator("header").getByRole("button", { name: "Connect wallet" }).isVisible(),
    );
    await go(org, "/organizer/new");
    await org.getByRole("button", { name: "Send for approval" }).click();
    check("request form shows errors when empty", await shows(org.getByText("Enter an event title.")));
    await org.getByLabel("Ticket price").fill("10");
    if (CHAIN_ID === 137) check("a currency without cash value has no PKR estimate", await shows(org.getByText("Charged in CPC")));
    else check("form shows the PKR estimate", await shows(org.getByText("≈ Rs 2,800")));
    await request("Campus Music Night");
    await connect(org);
    await org.getByRole("button", { name: "Sign to confirm" }).click();
    check("payout wallet is proved by signature", await shows(org.getByText("Payout address confirmed")));
    check("proving the payout wallet sends no transaction", (await count(A[1])) === 0);

    await go(eve, "/admin");
    await eve.getByLabel("Email").fill(ADMIN.email);
    await eve.getByLabel("Password").fill("long enough password");
    await eve.getByRole("button", { name: "Sign in" }).click();
    check("a wrong admin password is refused", await shows(eve.getByText("The email or password is wrong.")));
    check("there is no admin sign-up", (await eve.getByRole("button", { name: /create|sign up|register/i }).count()) === 0);
    await adminSignIn(admin);
    await admin.locator("[data-request]").waitFor();
    await admin.screenshot({ path: OUT + "admin.png", fullPage: true });
    await approve("Campus Music Night");
    check("admin approves the event", true);

    // --- Buying with a permit
    await go(alice, "/events");
    check("event is public, in USDT", await shows(alice.getByRole("article").filter({ hasText: `10 ${SYMBOL}` })));
    await go(alice, "/events/1");
    await connect(alice);
    await alice.locator("button:visible", { hasText: `Get 1,000 ${SYMBOL}` }).click();
    await done(alice, `Get ${SYMBOL}`);
    if (CHAIN_ID === 137) check("page says the currency has no cash value", await shows(alice.getByText("ChainPass Credit has no cash value").locator("visible=true")));
    else check(
      "page shows PKR, its source and time",
      await shows(alice.getByText(/PKR is an estimate at Rs 280\.00.*updated/).locator("visible=true")),
    );
    await alice.evaluate(() => (window.__reject = "eth_signTypedData_v4"));
    await alice.locator("button:visible", { hasText: "Buy ticket" }).click();
    await alice.getByText("You declined the request").first().waitFor();
    check("declined purchase shows no success", (await alice.locator("[data-minted]").count()) === 0);
    await alice.evaluate(() => (window.__reject = null));
    let before = await count(A[2]);
    await buy(alice, 1);
    check("customer buys ticket #1 in exactly one transaction", (await count(A[2])) - before === 1);
    check("customers see how many tickets are left, not the total", (await shows(alice.locator("[data-left='5']:visible").first())) && !/of 6/.test(await alice.locator("main").innerText()));
    check(`price was paid in ${SYMBOL}`, (await balance(A[2])) === 990);
    check("organizer has received nothing yet", (await balance(A[1])) === 0);
    await buy(alice, 2);
    await alice.screenshot({ path: OUT + "event.png", fullPage: true });

    // --- Buying with a token that has no permit, like USDT on Ethereum
    await zara.route(
      (u) => u.port === "8546",
      (route) => {
        const body = route.request().postDataJSON();
        if (body.method !== "eth_call" || body.params[0].data !== "0x3644e515") return route.fallback();
        return route.fulfill({
          json: { jsonrpc: "2.0", id: body.id, error: { code: 3, message: "execution reverted", data: "0x" } },
        });
      },
    );
    await go(zara, "/events/1");
    await connect(zara);
    await zara.locator("button:visible", { hasText: `Get 1,000 ${SYMBOL}` }).click();
    await done(zara, `Get ${SYMBOL}`);
    before = await count(A[4]);
    await zara.locator("button:visible", { hasText: "Buy ticket" }).click();
    await zara.getByLabel("Spending limit").fill("5");
    check(
      "a limit below the price is refused",
      await zara.getByRole("button", { name: "Set limit and pay" }).isDisabled(),
    );
    await zara.getByLabel("Spending limit").fill("25");
    await zara.getByRole("button", { name: "Set limit and pay" }).click();
    await zara.locator("[data-minted='1']").getByText("Ticket #3 is now an NFT").waitFor();
    await zara.locator("[data-minted]").getByRole("button", { name: "Close" }).click();
    check("without permit, the first purchase takes two transactions", (await count(A[4])) - before === 2);
    await buy(zara, 4);
    check("while the limit lasts, the next takes one", (await count(A[4])) - before === 3);

    // --- Resale
    await go(alice, "/tickets");
    await alice.locator("[data-ticket='1000001']").waitFor();
    check("both tickets are in My tickets", (await alice.locator("[data-ticket]").count()) === 2);
    let dialog = await sell(alice, 1000001, "50");
    check(
      "resale price above the limit is refused",
      await dialog.getByRole("button", { name: "List for resale" }).isDisabled(),
    );
    await dialog.getByLabel("Your price").fill("12");
    check("seller sees earnings after fees", await shows(dialog.getByText(`11.16 ${SYMBOL}`)), await dialog.innerText());
    await alice.screenshot({ path: OUT + "sell.png" });
    before = await count(A[2]);
    await list(alice, dialog);
    check("listing sends no transaction", (await count(A[2])) === before);
    await go(bob, "/resale");
    await connect(bob);
    await bob.locator("header").getByRole("button", { name: /0x/i }).click();
    await bob.getByRole("menuitem", { name: `Get 1,000 ${SYMBOL}` }).click();
    await done(bob, `Get ${SYMBOL}`);
    check(
      "buyer sees the refund value before paying",
      await shows(bob.getByText(new RegExp(`cancelled you get back 10\\.84 ${SYMBOL}`))),
    );
    await bob.screenshot({ path: OUT + "resale.png", fullPage: true });
    before = [await count(A[3]), await balance(A[2])];
    await bob.getByRole("button", { name: `Buy for 12 ${SYMBOL}` }).click();
    await done(bob, "Buy ticket #1");
    check("resale purchase takes one transaction", (await count(A[3])) - before[0] === 1);
    check("seller is paid 11.16 at once", Math.abs((await balance(A[2])) - before[1] - 11.16) < 1e-9);
    await go(bob, "/tickets");
    check("ticket #1 now belongs to the buyer", await shows(bob.locator("[data-ticket='1000001']")));
    dialog = await sell(alice, 1000002, "10");
    await list(alice, dialog);
    before = await count(A[2]);
    await alice.getByRole("button", { name: "Remove from resale" }).click();
    await alice.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await done(alice, "Remove ticket #2 from resale");
    check("removing a listing cancels it on the blockchain", (await count(A[2])) - before === 1);

    // --- Second event: resale, then cancellation
    await request("Startup Expo");
    await admin.locator("[data-request]", { hasText: "Startup Expo" }).waitFor();
    await admin.getByRole("button", { name: "Confirm payout address" }).click();
    dialog = admin.getByRole("alertdialog");
    await dialog.getByLabel("How you checked it").fill("Video call with the organizer");
    await dialog.getByRole("button", { name: "Confirm address" }).click();
    await approve("Startup Expo");
    check("admin can confirm a payout address without its wallet", true);
    await go(alice, "/events/2");
    await buy(alice, 1);
    await buy(alice, 2);
    await list(alice, await sell(alice, 2000001, "15"));
    await go(eve, "/events/2");
    await connect(eve);
    await eve.locator("button:visible", { hasText: `Get 1,000 ${SYMBOL}` }).click();
    await done(eve, `Get ${SYMBOL}`);
    await eve.getByRole("button", { name: `Buy for 15 ${SYMBOL}` }).click();
    await done(eve, "Buy ticket #1");

    // --- Gate staff
    await go(admin, "/admin/events/1");
    check("the admin sees gate staff but cannot add them", (await shows(admin.getByText("The organizer adds and deletes"))) && (await admin.getByRole("button", { name: "Add staff" }).count()) === 0);
    await org.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await go(org, "/organizer/events/1");
    const addStaff = async (name) => {
      await org.getByLabel("Staff name").fill(name);
      await org.getByRole("button", { name: "Add staff" }).click();
      await org.getByRole("status").getByText(name).waitFor();
      return org.getByTestId("staff-code").innerText();
    };
    const wrongCode = await addStaff("Wrong person");
    const code = await addStaff("Gate A");
    await org.getByRole("button", { name: "Copy code" }).click();
    check("the organizer copies the new staff code", (await shows(org.getByRole("button", { name: "Copied" }))) && (await org.evaluate(() => navigator.clipboard.readText())) === code);
    await org.screenshot({ path: OUT + "organizer-staff.png", fullPage: true });
    await org.getByRole("button", { name: "Delete Wrong person" }).click();
    await org.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await org.getByRole("button", { name: "Delete Wrong person" }).waitFor({ state: "detached" });
    check("deleting one person keeps the other", await org.getByRole("button", { name: "Delete Gate A" }).isVisible());
    await go(staff, "/gate");
    await staff.getByLabel("Staff code").fill("AAAA-BBBB-CCCC-DDDD");
    await staff.getByRole("button", { name: "Start checking tickets" }).click();
    check("a wrong staff code is refused", await shows(staff.getByText("That staff code is not valid.")));
    await staff.getByLabel("Staff code").fill(wrongCode);
    await staff.getByRole("button", { name: "Start checking tickets" }).click();
    check("the code of a deleted person is refused", await shows(staff.getByText("That staff code is not valid.")));
    await staff.getByLabel("Staff code").fill(code);
    await staff.getByRole("button", { name: "Start checking tickets" }).click();
    check("staff sign in with a code and no wallet", await shows(staff.getByText("Signed in as Gate A")));
    check("staff see that check-in is not open yet", await shows(staff.getByText("Check-in is not open")));
    await go(staff, "/admin");
    check("staff cannot open the admin page", await shows(staff.getByText("Admin sign-in")));

    await travel(start - 3600);
    before = await count(A[3]);
    const block = await rpc("eth_blockNumber");
    await qr(bob, 1000001, "qr-bob.png");
    await bob.screenshot({ path: OUT + "qr.png" });
    const cb = await camBrowser(cam(OUT + "qr-bob.png", "cam"));
    const gate = await user(cb, null, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await gate.context().clock.setSystemTime((start - 3600) * 1000);
    await go(gate, "/gate");
    await gate.getByLabel("Staff code").fill(code.toLowerCase());
    await gate.getByRole("button", { name: "Start checking tickets" }).click();
    await gate.getByRole("button", { name: "Scan ticket" }).click();
    await result(gate).waitFor();
    check("camera scan shows VALID", (await result(gate).getAttribute("data-result")) === "valid");
    await gate.screenshot({ path: OUT + "gate-valid.png", fullPage: true });
    check("the guest's phone shows they are checked in", await shows(bob.getByText("Enjoy the event")));
    await gate.getByRole("button", { name: "Scan next ticket" }).click();
    await result(gate).waitFor();
    check("second scan shows ALREADY USED", (await result(gate).getAttribute("data-result")) === "used");
    await gate.screenshot({ path: OUT + "gate-used.png", fullPage: true });
    check("QR and scanning sent no transaction", (await count(A[3])) === before);
    check("QR and scanning created no block", (await rpc("eth_blockNumber")) === block);
    await cb.close();

    // --- Stepping out and coming back
    await showQr(bob, "Create exit QR", "qr-out.png");
    check("the guest is told to show the exit QR", await shows(bob.getByText("Show this at the exit")));
    let r = await scanPhoto("qr-out.png", "Going out");
    check("the exit scan is saved", r[0] === "exit", r.join());
    await staff.screenshot({ path: OUT + "gate-exit.png", fullPage: true });
    check("the guest's phone shows they stepped out", await shows(bob.getByText("You stepped out")));
    r = await scanPhoto("qr-out.png");
    check("a photo of the exit QR does not let anyone in", r[0] === "invalid" && /already scanned/.test(r[1]), r.join());
    await showQr(bob, "Create entry QR", "qr-back.png");
    r = await scanPhoto("qr-back.png");
    check("the guest comes back in", r[0] === "valid" && /Welcome back/.test(r[1]), r.join());
    await showQr(bob, "Create exit QR", "qr-friend.png");
    r = await scanPhoto("qr-friend.png");
    check("a friend cannot enter while the guest is inside", r[0] === "used", r.join());
    await go(staff, "/gate");
    await staff.getByTestId("inside").waitFor();
    check("the gate counts who is inside", (await staff.getByTestId("inside").innerText()) === "1" && (await staff.getByTestId("outside").innerText()) === "0");

    // --- Failures at the gate
    await qr(alice, 1000002, "qr-alice.png");
    await fetch(PROXY + "/off");
    r = await scanPhoto("qr-alice.png");
    check("server cannot reach the blockchain: CANNOT VERIFY", r[0] === "unknown", r.join());
    await staff.screenshot({ path: OUT + "gate-unknown.png", fullPage: true });
    await fetch(PROXY + "/on");
    await staff.route("**/api/gate/scan", (route) => route.abort());
    r = await scanPhoto("qr-alice.png");
    check("scanner cannot reach the server: CANNOT VERIFY", r[0] === "unknown", r.join());
    await staff.unrouteAll();
    await staff.getByRole("button", { name: "Try again" }).click();
    await staff.locator("[data-result=valid]").waitFor();
    check("trying again after the connection returns works", true);
    await zara.route("**/api/status", async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      return route.fulfill({ json: { ...body, time: body.time - 400 } });
    });
    await qr(zara, 1000003, "qr-old.png");
    await zara.unroute("**/api/status");
    r = await scanPhoto("qr-old.png");
    check("an old QR is INVALID (expired)", r[0] === "invalid" && /expired/.test(r[1]), r.join());
    await qr(eve, 2000001, "qr-eve.png");
    r = await scanPhoto("qr-eve.png");
    check("a ticket for another event is INVALID", r[0] === "invalid" && /different event/.test(r[1]), r.join());

    // --- Cancel and refund after resale
    await go(admin, "/admin/events/2");
    await admin.getByRole("button", { name: "Cancel event" }).click();
    await admin.getByRole("alertdialog").getByRole("button", { name: "Cancel event" }).click();
    await done(admin, "Cancel event");
    await go(eve, "/tickets");
    before = [await count(A[5]), await balance(A[5])];
    await eve.getByRole("button", { name: "Collect refund" }).click();
    await done(eve, `Refund 11.05 ${SYMBOL}`);
    check(
      "resale buyer is refunded price plus held fees in one transaction",
      Math.abs((await balance(A[5])) - before[1] - 11.05) < 1e-9 && (await count(A[5])) - before[0] === 1,
    );
    await eve.getByText("No tickets yet").waitFor();
    check("a refund cannot be taken twice", (await eve.getByRole("button", { name: "Collect refund" }).count()) === 0);
    before = await balance(A[2]);
    await admin.getByRole("button", { name: /Send up to/ }).click();
    await done(admin, "Send refunds");
    check("admin can send a refund, which goes to the owner", (await balance(A[2])) - before === 10);

    // --- Completion, report, settlement
    await travel(start + 7300);
    await go(admin, "/admin/events/1");
    await admin.getByRole("button", { name: "Mark completed" }).click();
    await admin.getByRole("alertdialog").getByRole("button", { name: "Mark completed" }).click();
    await done(admin, "Mark completed");
    check(
      "payout is not offered during the report window",
      (await admin.getByRole("button", { name: "Settle and pay out" }).count()) === 0,
    );
    await go(bob, "/tickets");
    check("an ended ticket is set apart and has no QR", (await shows(bob.getByRole("heading", { name: "Just ended" }))) && (await bob.getByRole("link", { name: "View QR" }).count()) === 0);
    await bob.locator("[data-ticket='1000001'] [data-picture=ready]").waitFor();
    await bob.screenshot({ path: OUT + "tickets-ended.png", fullPage: true });
    await bob.getByRole("button", { name: "Report a problem" }).click();
    await bob.getByLabel("What went wrong?").fill("The sound failed for an hour.");
    await bob.getByRole("button", { name: "Sign and send" }).click();
    check(
      "admin sees a problem report from a ticket holder",
      await shows(admin.getByText("The sound failed for an hour.")),
    );
    await travel(start + 7300 + 700);
    await go(admin, "/admin/events/1");
    before = await balance(A[1]);
    await admin.getByRole("button", { name: "Settle and pay out" }).click();
    check(
      "settlement shows both amounts first",
      await shows(admin.getByRole("alertdialog").getByText(new RegExp(`38\\.6 ${SYMBOL}.*2\\.24 ${SYMBOL}`))),
    );
    await admin.getByRole("alertdialog").getByRole("button", { name: "Settle and pay out" }).click();
    await done(admin, "Settle and pay out");
    check(`organizer receives exactly 38.6 ${SYMBOL}`, Math.abs((await balance(A[1])) - before - 38.6) < 1e-9);
    check(
      "an event cannot be settled twice",
      (await admin.getByRole("button", { name: "Settle and pay out" }).count()) === 0,
    );
    check("scan record keeps every result", await shows(admin.getByRole("cell", { name: "Cannot verify" })));
    await admin.screenshot({ path: OUT + "admin-event.png", fullPage: true });

    await go(org, "/organizer/events/1");
    check("organizer sees the payout", await shows(org.getByRole("main").getByText(`38.6 ${SYMBOL}`)));
    check("organizer sees the resale", await shows(org.getByRole("cell", { name: `12 ${SYMBOL}` })));
    check(
      "organizer has no button to withdraw",
      (await org.getByRole("button", { name: /withdraw|settle|pay out/i }).count()) === 0,
    );
    await org.screenshot({ path: OUT + "organizer-event.png", fullPage: true });
    await go(bob, "/tickets");
    await bob.getByText("No tickets yet").waitFor();
    check("tickets of an ended event are gone from My tickets", (await bob.locator("[data-ticket]").count()) === 0);
    await go(bob, "/collection");
    await bob.getByRole("heading", { level: 1 }).waitFor();
    await bob.waitForTimeout(1500);
    check("and from the collection", (await bob.locator("[data-ticket='1000001']").count()) === 0);
    await org.getByRole("button", { name: "Delete Gate A" }).click();
    await org.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await org.getByText("No gate staff yet.").waitFor();
    await go(staff, "/gate");
    check("deleted staff are signed out", await shows(staff.getByLabel("Staff code")));

    // --- Server offline
    await alice.route("**/api/**", (route) => route.abort());
    await go(alice, "/tickets/1000002");
    check("tickets still load without the server", await shows(alice.locator("[data-ticket='1000002']")));
    check("the page says the server is offline", await shows(alice.getByText("server is offline")));
  } catch (e) {
    check("flow finished", false, e.message.slice(0, 600));
    await Promise.all(
      Object.entries(pages).map(([n, p]) => p.screenshot({ path: OUT + "fail-" + n + ".png" }).catch(() => {})),
    );
  }
  console.log("console errors:", [...new Set(errors)]);
  console.log("failures:", fails());
  await b.close();
  process.exit(fails() ? 1 : 0);
})();
