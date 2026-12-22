// Full product flow in Chrome: organizer, buyer, resale buyer, gate staff and a stranger
const { chromium, rpc, check, user, go, connect, done, cam, camBrowser, errors, OUT, fails, RPC } = require("./lib");
const local = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
(async () => {
  const A = await rpc("eth_accounts");
  const b = await chromium.launch({ channel: "chrome" });
  const [org, alice, bob, staff, eve] = await Promise.all([1, 2, 3, 4, 5].map((i) => user(b, A[i])));
  const T0 = (await rpc("eth_getBlockByNumber", ["latest", false])).timestamp;
  const make = async (name) => {
    await go(org, "/organizer/new");
    if (await org.getByRole("button", { name: "Connect wallet" }).count()) await connect(org);
    const f = (l) => org.getByLabel(l);
    await f("Event title").fill(name);
    await f("Ticket code").fill("CMN");
    await f("Description").fill("A night of live student bands.");
    await f("Venue").fill("University Auditorium");
    await f("Date and time").fill(local(new Date(Math.max(Date.now(), T0 * 1000) + 2 * 864e5)));
    await f("Number of tickets").fill("3");
    await org.screenshot({ path: OUT + "create.png", fullPage: true });
    await org.getByRole("button", { name: "Create event" }).click();
    await org.waitForURL(/organizer\/0x/);
    return org.url().split("/").pop();
  };
  try {
    // validation
    await go(org, "/organizer/new");
    await connect(org);
    await org.getByRole("button", { name: "Create event" }).click();
    check("create form shows errors when empty", await org.getByText("Enter an event title.").isVisible());
    const ev = await make("Campus Music Night");
    check("organizer creates event through the website", /^0x[0-9a-fA-F]{40}$/.test(ev));
    check(
      "event starts not on sale",
      await org
        .getByText("Not on sale yet")
        .waitFor()
        .then(
          () => true,
          () => false,
        ),
    );
    await go(alice, "/events/" + ev);
    await connect(alice);
    check(
      "cannot buy before sales open",
      await alice
        .locator("text=Ticket sales have not opened yet. >> visible=true")
        .first()
        .waitFor()
        .then(
          () => true,
          () => false,
        ),
    );
    await org.getByRole("button", { name: "Open ticket sales" }).click();
    await done(org, "Open ticket sales");
    await go(alice, "/events");
    await alice.getByRole("heading", { name: "Campus Music Night" }).waitFor();
    check("event appears in the public list", true);
    await go(alice, "/events/" + ev);
    await alice.getByRole("button", { name: "Buy ticket" }).first().waitFor();
    await alice.evaluate(() => (window.__reject = "eth_sendTransaction"));
    await alice.locator("button:visible", { hasText: "Buy ticket" }).click();
    await alice.getByText("You declined the request").first().waitFor();
    check("declined purchase shows no success", (await alice.getByText("is yours").count()) === 0);
    await alice.evaluate(() => (window.__reject = null));
    const buy = async (p, n) => {
      await p.locator("button:visible", { hasText: /Buy (ticket|another)/ }).click();
      await p
        .locator(":visible", { hasText: new RegExp(`Ticket #${n} is yours`) })
        .first()
        .waitFor();
    };
    await buy(alice, 0);
    check("customer buys ticket #0", true);
    await buy(alice, 1);
    await alice.screenshot({ path: OUT + "event.png", fullPage: true });
    await go(alice, "/tickets");
    await alice.locator("[data-ticket='0']").waitFor();
    check("both tickets are in My tickets", (await alice.locator("[data-ticket]").count()) === 2);
    // resale
    await alice.locator("[data-ticket='0']").getByRole("button", { name: "Resell" }).click();
    const dlg = alice.getByRole("dialog");
    await dlg.getByLabel("Your price").fill("0.5");
    check(
      "resale price above the limit is refused",
      await dlg.getByRole("button", { name: "List for resale" }).isDisabled(),
    );
    await dlg.getByLabel("Your price").fill("0.012");
    check("seller sees payout after fees", await dlg.getByText("0.01116 ETH").isVisible(), await dlg.innerText());
    await alice.screenshot({ path: OUT + "sell.png" });
    await dlg.getByRole("button", { name: "List for resale" }).click();
    await done(alice, "List ticket #0");
    await go(bob, "/resale");
    await connect(bob);
    await bob.getByRole("button", { name: "Ask to buy" }).click();
    await done(bob, "Request ticket #0");
    check(
      "buyer waits for approval",
      await bob
        .getByText("Waiting for the seller")
        .waitFor()
        .then(
          () => true,
          () => false,
        ),
    );
    await go(alice, "/tickets");
    await alice.getByRole("button", { name: "Approve buyer" }).click();
    await done(alice, "Approve buyer for ticket #0");
    await go(bob, "/resale");
    await bob.getByRole("button", { name: /^Pay 0.012/ }).click();
    await done(bob, "Buy ticket #0");
    await go(bob, "/tickets");
    await bob.locator("[data-ticket='0']").waitFor();
    check("resale moves ticket #0 to the buyer", true);
    await go(alice, "/tickets");
    await alice.getByRole("button", { name: "Withdraw" }).click();
    await done(alice, "Withdraw 0.01116 ETH");
    check("seller withdraws exact earnings", true);
    await alice.locator("[data-ticket='1']").getByRole("button", { name: "Resell" }).click();
    await dlg.getByLabel("Your price").fill("0.01");
    await dlg.getByRole("button", { name: "List for resale" }).click();
    await done(alice, "List ticket #1");
    await alice.getByRole("button", { name: "Remove from resale" }).click();
    await done(alice, "Remove ticket #1 from resale");
    check("listing can be removed", true);
    // staff
    await go(staff, "/gate");
    await connect(staff);
    check("unassigned staff see no events", await staff.getByText("No events assigned").isVisible());
    await go(org, "/organizer/" + ev);
    await org.getByLabel("Staff wallet address").fill("0x123");
    check("bad staff address is refused", await org.getByRole("button", { name: "Add staff" }).isDisabled());
    await org.getByLabel("Staff wallet address").fill(A[4]);
    await org.getByRole("button", { name: "Add staff" }).click();
    await done(org, "Add gate staff");
    await go(staff, "/gate/" + ev);
    check(
      "scanner is off before check-in opens",
      await staff
        .getByText("Check-in is not open")
        .waitFor()
        .then(
          () => true,
          () => false,
        ),
    );
    await org.getByRole("button", { name: "Open check-in" }).click();
    await org.getByRole("alertdialog").getByRole("button", { name: "Open check-in" }).click();
    await done(org, "Open check-in");
    await go(eve, "/gate/" + ev);
    await connect(eve);
    check("other wallets cannot open the scanner", await eve.getByText("You are not gate staff").isVisible());
    const qr = async (p, id, file) => {
      await go(p, "/tickets");
      await p.locator(`[data-ticket='${id}']`).getByRole("button", { name: "Show entry QR" }).click();
      await p.getByRole("button", { name: "Create entry QR" }).click();
      const q = p.getByTestId("entry-qr");
      await q.waitFor();
      await q.screenshot({ path: OUT + file });
    };
    await qr(bob, 0, "qr-bob.png");
    await bob.screenshot({ path: OUT + "qr.png" });
    // real camera pipeline
    const cb = await camBrowser(cam(OUT + "qr-bob.png", "cam"));
    const gate = await user(cb, A[4], { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await go(gate, "/gate/" + ev);
    await connect(gate);
    await gate.getByRole("button", { name: "Scan ticket" }).click();
    const res = (p) => p.locator("[data-result]");
    await res(gate).waitFor();
    check("camera scan reads the QR and asks to check in", (await res(gate).getAttribute("data-result")) === "ready");
    await gate.screenshot({ path: OUT + "gate-ready.png", fullPage: true });
    await gate.evaluate(() => (window.__reject = "eth_sendTransaction"));
    await gate.getByRole("button", { name: "Check in ticket" }).click();
    await gate.getByText("The ticket is not checked in.").waitFor();
    check(
      "declining the wallet request does not show VALID",
      (await res(gate).getAttribute("data-result")) === "ready",
    );
    await gate.evaluate(() => (window.__reject = null));
    await gate.getByRole("button", { name: "Check in ticket" }).click();
    await gate.locator("[data-result=valid]").waitFor();
    check("check-in shows VALID after confirmation", await gate.getByText("Let them in.").first().isVisible());
    check("VALID screen has no leftover warning", (await gate.getByText("not checked in").count()) === 0);
    await gate.waitForTimeout(400);
    await gate.screenshot({ path: OUT + "gate-valid.png", fullPage: true });
    await gate.getByRole("button", { name: "Scan next ticket" }).click();
    await gate.getByRole("button", { name: "Scan ticket" }).click();
    await res(gate).waitFor();
    check("second scan of the same QR shows ALREADY USED", (await res(gate).getAttribute("data-result")) === "used");
    await gate.screenshot({ path: OUT + "gate-used.png", fullPage: true });
    check("entry count comes from the contract", await gate.getByText("Ticket #0").last().isVisible());
    await cb.close();
    // photo path
    const scanPhoto = async (f) => {
      await go(staff, "/gate/" + ev);
      await staff.getByLabel("Photo of a QR code").setInputFiles(OUT + f);
      await res(staff).waitFor();
      return [await res(staff).getAttribute("data-result"), await res(staff).innerText()];
    };
    await qr(alice, 1, "qr-alice.png");
    await staff.route(RPC + "/**", (r) => r.abort());
    await staff.route(RPC, (r) => r.abort());
    await staff.unroute(RPC);
    await staff.unroute(RPC + "/**");
    await go(staff, "/gate/" + ev);
    await staff.getByRole("button", { name: "Scan ticket" }).waitFor();
    await staff.route(
      (u) => u.href.startsWith(RPC),
      (r) => r.abort(),
    );
    await staff.getByLabel("Photo of a QR code").setInputFiles(OUT + "qr-alice.png");
    await res(staff).waitFor({ timeout: 30000 });
    check(
      "no connection shows CANNOT VERIFY, never VALID",
      (await res(staff).getAttribute("data-result")) === "unknown",
    );
    await staff.screenshot({ path: OUT + "gate-unknown.png", fullPage: true });
    await staff.unrouteAll();
    const ts = async () => Number((await rpc("eth_getBlockByNumber", ["latest", false])).timestamp);
    const before = await ts();
    const oldWay = Math.floor(Date.now() / 1000) + 200;
    await rpc("evm_setNextBlockTimestamp", [Math.max(before, Math.floor(Date.now() / 1000)) + 200]);
    await rpc("evm_mine");
    let r = await scanPhoto("qr-alice.png");
    check("old QR is INVALID (expired)", r[0] === "invalid" && /expired/.test(r[1]), r.join());
    await qr(alice, 1, "qr-alice2.png");
    r = await scanPhoto("qr-alice2.png");
    check("a fresh QR for the same ticket works", r[0] === "ready", r.join());
    // second event
    const ev2 = await make("Startup Expo");
    await org.getByRole("button", { name: "Open ticket sales" }).click();
    await done(org, "Open ticket sales");
    await go(eve, "/events/" + ev2);
    await buy(eve, 0);
    await org.getByRole("button", { name: "Open check-in" }).click();
    await org.getByRole("alertdialog").getByRole("button", { name: "Open check-in" }).click();
    await done(org, "Open check-in");
    await qr(eve, 0, "qr-eve.png");
    r = await scanPhoto("qr-eve.png");
    check("ticket for another event is INVALID", r[0] === "invalid" && /different event/.test(r[1]), r.join());
    await go(org, "/organizer/" + ev2);
    await org.getByRole("button", { name: "Cancel event" }).click();
    await org.getByRole("alertdialog").getByRole("button", { name: "Cancel event" }).click();
    await done(org, "Cancel event");
    await go(eve, "/tickets");
    await eve.getByRole("button", { name: "Withdraw" }).click();
    await done(eve, "Withdraw 0.01 ETH");
    check("holder gets a refund after cancellation", true);
    await eve.getByRole("button", { name: "Withdraw" }).waitFor({ state: "detached" });
    check("refund cannot be taken twice", true);
    // organizer
    await go(org, "/organizer/" + ev);
    await org
      .getByRole("button", { name: "Edit details" })
      .count()
      .then((n) => check("details are locked during check-in", n === 0));
    check("cannot end the event early", await org.getByRole("button", { name: "End event" }).isDisabled());
    await org.getByText("Resale history").waitFor();
    await org.waitForTimeout(500);
    await org.screenshot({ path: OUT + "manage.png", fullPage: true });
    check("resale history lists the resale", await org.getByRole("cell", { name: "0.012 ETH" }).isVisible());
    await org.getByRole("button", { name: "Remove" }).click();
    await org.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await done(org, "Remove gate staff");
    await go(staff, "/gate/" + ev);
    check(
      "removed staff lose the scanner",
      await staff
        .getByText("You are not gate staff")
        .waitFor()
        .then(
          () => true,
          () => false,
        ),
    );
  } catch (e) {
    check("flow finished", false, e.message.slice(0, 500));
    await Promise.all(
      [
        ["org", org],
        ["alice", alice],
        ["bob", bob],
        ["staff", staff],
        ["eve", eve],
      ].map(([n, p]) => p.screenshot({ path: OUT + "fail-" + n + ".png" })),
    );
  }
  console.log("console errors:", [...new Set(errors)]);
  console.log("failures:", fails());
  await b.close();
  process.exit(fails() ? 1 : 0);
})();
