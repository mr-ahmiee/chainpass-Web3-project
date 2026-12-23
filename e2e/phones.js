// The live demo: customer, admin and organizer on three phones at the same time. Nobody reloads a page.
const { ADMIN, SYMBOL, chromium, rpc, check, user, go, connect, done, errors, OUT, fails } = require("./lib");
const { ethers } = require("ethers");
const NAME = "Three Phones Live";
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36" };
const local = (seconds) => {
  const d = new Date(seconds * 1000), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const shows = (locator, timeout = 25000) => locator.first().waitFor({ timeout }).then(() => true, () => false);
const seconds = async (work) => {
  const from = Date.now();
  const ok = await work;
  return [ok, `${((Date.now() - from) / 1000).toFixed(1)} s`];
};

(async () => {
  const A = await rpc("eth_accounts");
  const b = await chromium.launch({ channel: "chrome" });
  const [customer, admin, organizer, second, plain] = await Promise.all([user(b, A[7], PHONE), user(b, null, PHONE), user(b, null, PHONE), user(b, A[8], PHONE), user(b, null, PHONE)]);
  const phones = { customer, admin, organizer };
  try {
    // --- A phone browser without a wallet is sent to the MetaMask app
    await go(plain, "/events");
    await plain.locator("header").getByRole("button", { name: "Connect wallet" }).click();
    const link = await plain.getByRole("link", { name: "Open the site inside MetaMask" }).getAttribute("href");
    check("a phone without a wallet can open the page in MetaMask", link === "https://link.metamask.io/dapp/localhost:8090/events", link);
    await plain.screenshot({ path: OUT + "phone-metamask.png" });

    check("a phone can connect without leaving its browser", await plain.getByRole("button", { name: "Connect with MetaMask" }).isVisible());
    // MetaMask refuses a second request while the first is unanswered, also after a reload
    const stuck = await user(b, A[9], PHONE);
    await stuck.addInitScript(() => {
      const ask = window.ethereum.request;
      window.ethereum.request = (r) => r.method === "eth_requestAccounts"
        ? Promise.reject(Object.assign(Error("Request of type 'wallet_requestPermissions' already pending"), { code: -32002 })) : ask(r);
    });
    await go(stuck, "/events");
    await stuck.locator("header").getByRole("button", { name: "Connect wallet" }).click();
    check("a stuck MetaMask request is explained", await shows(stuck.getByText("close the MetaMask app completely")));
    await stuck.context().close();

    // --- All three are signed in and waiting
    await Promise.all([
      go(customer, "/events").then(() => connect(customer)),
      go(admin, "/admin").then(async () => {
        await admin.getByLabel("Email").fill(ADMIN.email);
        await admin.getByLabel("Password").fill(ADMIN.password);
        await admin.getByRole("button", { name: "Sign in" }).click();
        await admin.getByRole("button", { name: "Sign out" }).waitFor();
      }),
      go(organizer, "/organizer").then(async () => {
        await organizer.getByRole("button", { name: "Create an account" }).click();
        await organizer.getByLabel("Username").fill("phone-organizer");
        await organizer.getByLabel("Password").fill("long enough password");
        await organizer.getByRole("button", { name: "Create account" }).click();
        await organizer.getByText("No events yet").waitFor();
      }),
    ]);

    // --- Organizer sends an event
    await organizer.getByRole("link", { name: "Request event" }).first().click();
    const f = (label) => organizer.getByLabel(label);
    const day = Math.floor(Date.now() / 1000) + 15 * 86400;
    await f("Event title").fill(NAME);
    await f("Artist or performer").fill("Demo Artist");
    await f("Venue").fill("Main Stage");
    await f("City", { exact: true }).fill("Wah Cantt");
    await f("Starts").fill(local(day));
    await f("Check-in opens").fill(local(day - 7200));
    await f("Ends").fill(local(day + 7200));
    await organizer.getByText("Pulse").click();
    await f("Artist photo or poster").setInputFiles("frontend/public/hero.jpg");
    await organizer.getByRole("button", { name: "Change image" }).waitFor({ timeout: 60000 });
    await organizer.getByText("I own this image or have permission").click();
    await f("Ticket price").fill("10");
    await f("Number of tickets").fill("12");
    await f("Lowest resale price").fill("5");
    await f("Highest resale price").fill("20");
    // The organizer has no wallet, which is the default
    await f("Event type").selectOption("University");
    await organizer.getByRole("button", { name: "Send for approval" }).click();
    await organizer.waitForURL(/organizer$/);

    // --- It appears on the admin's phone, and after approval on the customer's
    const card = admin.locator("[data-request]", { hasText: NAME });
    let [ok, time] = await seconds(shows(card));
    check(`the request appears on the admin's phone (${time})`, ok);
    check("an event without an organizer wallet needs no address check", await shows(card.getByText("No wallet. You pay the organizer yourself")));
    await card.getByRole("button", { name: "Approve" }).click();
    await admin.getByRole("button", { name: "Approve and open sales" }).click();
    const event = customer.getByRole("article").filter({ hasText: NAME });
    [ok, time] = await seconds(shows(event));
    check(`the approved event appears on the customer's phone (${time})`, ok);
    await event.locator("[data-picture=ready]").waitFor();
    await customer.screenshot({ path: OUT + "phone-events.png" });
    check("its card shows tickets left and a bar, without the total or a percentage", (await event.locator("[data-left='12'][data-level=good]").count()) === 1 && !/of 12|%/.test(await event.innerText()));
    check("the organizer sees it go live", await shows(organizer.locator("article", { hasText: NAME })));
    await organizer.locator("article", { hasText: NAME }).click();
    await organizer.waitForURL(/organizer\/events\/\d+$/);
    await organizer.getByText("0 of 12").waitFor();

    // --- Customer buys ten tickets at once
    await event.click();
    await customer.locator("button:visible", { hasText: `Get 1,000 ${SYMBOL}` }).or(customer.locator("button:visible", { hasText: "Buy ticket" })).first().waitFor();
    if (await customer.locator("button:visible", { hasText: "Get 1,000" }).count()) {
      await customer.locator("button:visible", { hasText: "Get 1,000" }).click();
      await done(customer, `Get ${SYMBOL}`);
    }
    const more = customer.locator("button:visible[aria-label='One ticket more']");
    for (let i = 0; i < 9; i++) await more.click();
    check("at most ten tickets can be chosen", await more.isDisabled());
    const count = async (i) => Number(await rpc("eth_getTransactionCount", [A[i], "latest"]));
    const before = await count(7);
    await customer.locator("button:visible", { hasText: "Buy 10 tickets" }).click();
    await customer.locator("[data-minted='10'] [data-picture=ready]").nth(9).waitFor({ timeout: 30000 });
    await customer.waitForTimeout(2600);
    await customer.screenshot({ path: OUT + "phone-minted.png" });
    const ids = await customer.locator("[data-minted] img").evaluateAll((l) => l.map((i) => Number(/tickets\/(\d+)/.exec(i.src)[1])));
    check("ten tickets are ten NFTs in one transaction", new Set(ids).size === 10 && (await count(7)) - before === 1, ids.join());
    [ok, time] = await seconds(shows(organizer.getByText("10 of 12")));
    check(`the sale reaches the organizer's phone (${time})`, ok);
    check("the organizer sees the sales chart", await shows(organizer.getByText("Tickets sold over time")));
    await organizer.screenshot({ path: OUT + "phone-organizer.png", fullPage: true });
    check("the sale reaches the admin's phone", await shows(admin.locator(`[data-trade='${ids[9]}']`)));
    await customer.locator("[data-minted]").getByRole("button", { name: "Close" }).click();
    check("with two of twelve left, the bar is red", await shows(customer.locator("[data-left='2'][data-level=last]:visible")));
    await customer.locator("[data-left='2']:visible").first().scrollIntoViewIfNeeded();
    await customer.waitForTimeout(1600);
    await customer.screenshot({ path: OUT + "phone-low.png" });

    // --- Resale to a second wallet
    await go(customer, `/tickets/${ids[0]}`);
    await customer.getByRole("button", { name: "Resell" }).click();
    await customer.getByRole("dialog").getByLabel("Your price").fill("15");
    await customer.getByRole("button", { name: "List for resale" }).click();
    await go(second, "/resale");
    await connect(second);
    await second.locator("header").getByRole("button", { name: /0x/i }).click();
    await second.getByRole("menuitem", { name: `Get 1,000 ${SYMBOL}` }).click();
    await done(second, `Get ${SYMBOL}`);
    await second.locator(`[data-listing='${ids[0]}']`).getByRole("button", { name: `Buy for 15 ${SYMBOL}` }).click();
    await done(second, "Buy ticket #1");
    [ok, time] = await seconds(shows(customer.getByText("This ticket belongs to another wallet")));
    check(`the first owner's phone loses the ticket (${time})`, ok);
    await go(second, `/tickets/${ids[0]}`);
    check("the new owner has the entry QR section and the full history", (await shows(second.getByRole("heading", { name: "Entry QR" }))) && (await shows(second.getByText(`Resold for 15 ${SYMBOL}`))));
    await second.locator("[data-picture=ready]").first().waitFor();
    await second.screenshot({ path: OUT + "phone-ticket.png", fullPage: true });
    check("the admin's audit history has the approval", await shows(admin.getByRole("cell", { name: "Approve event" })));
    // --- The admin moves the platform's money to another wallet
    await admin.getByRole("button", { name: "Change wallet" }).click();
    await admin.getByLabel("New wallet address").fill(A[9]);
    await admin.getByLabel("Your admin password").fill("not the password");
    await admin.getByRole("dialog").getByRole("button", { name: "Change wallet" }).click();
    check("the admin wallet cannot be changed with a wrong password", await shows(admin.getByText("The password is wrong.")));
    await admin.getByRole("button", { name: "Change wallet" }).click();
    await admin.getByLabel("New wallet address").fill(A[9]);
    await admin.getByLabel("Your admin password").fill(ADMIN.password);
    await admin.getByRole("dialog").getByRole("button", { name: "Change wallet" }).click();
    await done(admin, "Change admin wallet");
    check("the admin changes the receiving wallet", await shows(admin.locator(`[data-admin-wallet="${ethers.utils.getAddress(A[9])}"]`)));
    await admin.screenshot({ path: OUT + "phone-admin.png", fullPage: true });
    await admin.locator("article", { hasText: NAME }).click();
    await admin.getByRole("button", { name: "Feature this event" }).click();
    check("a featured event gets a badge on the customer's phone", (await go(plain, "/events"), await shows(plain.locator("article", { hasText: NAME }).getByText("Featured"))));
    await plain.getByRole("button", { name: "University", exact: true }).click();
    check("events can be filtered by type", (await plain.locator("article").count()) === 1 && /type=University/.test(plain.url()));
  } catch (e) {
    check("three-phone demo finished", false, e.message.slice(0, 600));
    await Promise.all(Object.entries({ ...phones, second }).map(([n, p]) => p.screenshot({ path: OUT + "phone-fail-" + n + ".png" }).catch(() => {})));
  }
  console.log("console errors:", [...new Set(errors)]);
  console.log("failures:", fails());
  await b.close();
  process.exit(fails() ? 1 : 0);
})();
