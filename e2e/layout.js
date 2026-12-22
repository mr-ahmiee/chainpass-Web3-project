// Every page at desktop, tablet and phone width. Run after flow.js, which creates the events
const { chromium, rpc, check, user, go, connect, errors, OUT, fails } = require("./lib");
(async () => {
  const A = await rpc("eth_accounts");
  const b = await chromium.launch({ channel: "chrome" });
  const sizes = [
    ["d", { width: 1280, height: 900 }],
    ["t", { width: 768, height: 1024 }],
    ["m", { width: 360, height: 740 }],
  ];
  await Promise.all(
    sizes.map(async ([size, viewport]) => {
      const guest = await user(b, null, { viewport });
      const org = await user(b, A[2], { viewport });
      const admin = await user(b, A[0], { viewport });
      await go(org, "/organizer");
      await connect(org);
      await org.getByLabel("Username").fill("ahmed-events");
      await org.getByLabel("Password").fill("long enough password");
      await org.getByRole("button", { name: "Sign in" }).click();
      await org.locator("article").first().waitFor();
      await go(admin, "/admin");
      await connect(admin);
      await admin.getByRole("button", { name: /Sign in as/ }).click();
      await admin.locator("article").first().waitFor();
      for (const [page, url, name] of [
        [guest, "/", "landing"],
        [guest, "/events", "events"],
        [guest, "/events/1", "detail"],
        [guest, "/tickets", "tickets-nowallet"],
        [guest, "/organizer", "organizer-signin"],
        [guest, "/gate", "gate"],
        [guest, "/nope", "404"],
        [guest, "/collection", "collection"],
        [org, "/tickets", "tickets"],
        [org, "/tickets/1000002", "ticket"],
        [org, "/resale", "resale"],
        [org, "/organizer", "organizer"],
        [org, "/organizer/new", "request"],
        [org, "/organizer/events/1", "organizer-event"],
        [admin, "/admin", "admin"],
        [admin, "/admin/events/1", "admin-event"],
      ]) {
        await go(page, url);
        await page.waitForTimeout(700);
        // Wait for pictures, so the screenshots show them
        await page.waitForFunction(() => !document.querySelector("[data-picture=loading]"), null, { timeout: 15000 });
        const [width, screen, headings] = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          innerWidth,
          document.querySelectorAll("h1").length,
        ]);
        check(`${size} ${name}: fits the screen, one h1`, width <= screen && headings === 1, [width, screen, headings].join());
        await page.screenshot({ path: `${OUT}${size}-${name}.png`, fullPage: name !== "admin-event" });
      }
    }),
  );
  console.log("console errors:", [...new Set(errors)], "failures:", fails());
  await b.close();
  process.exit(fails() ? 1 : 0);
})();
