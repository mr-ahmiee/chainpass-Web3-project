// Every page at desktop, tablet and phone width. Run after flow.js, which creates the events
const { adminSignIn, chromium, rpc, check, user, go, connect, errors, OUT, fails } = require("./lib");
/** Text that is hard to see: colour and background closer than 3 to 1. Text over pictures is measured against the colour behind them. */
const faint = () => {
  const parse = (c) => { const n = (c.match(/[\d.]+/g) || []).map(Number); return n.length < 3 ? [0, 0, 0, 0] : [n[0], n[1], n[2], n[3] ?? 1]; };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const light = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const found = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent.trim(), el = walker.currentNode.parentElement;
    if (!text || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest("[disabled],[aria-hidden=true],noscript,script,style,[aria-label='Sample sponsors']")) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    if (getComputedStyle(el).backgroundImage !== "none") continue;
    const layers = [];
    for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c[3]) layers.push(c); if (c[3] === 1) break; }
    const back = layers.reduceRight((under, top) => over(top, under), [255, 255, 255, 1]);
    const [a, b] = [light(over(parse(getComputedStyle(el).color), back)), light(back)].sort((x, y) => y - x);
    if ((a + 0.05) / (b + 0.05) < 3) found.push(text.slice(0, 40));
  }
  return [...new Set(found)];
};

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
      await adminSignIn(admin);
      await admin.locator("article").first().waitFor();
      for (const [page, url, name] of [
        [guest, "/", "landing"],
        [guest, "/events", "events"],
        [guest, "/events/1", "detail"],
        [guest, "/tickets", "tickets-nowallet"],
        [guest, "/organizer", "organizer-signin"],
        [guest, "/gate", "gate"],
        [guest, "/nope", "404"],
        [guest, "/admin", "admin-signin"],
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
        await page.waitForTimeout(1200);
        // Wait for pictures, so the screenshots show them
        await page.waitForFunction(() => !document.querySelector("[data-picture=loading]"), null, { timeout: 15000 });
        const [width, screen, headings] = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          innerWidth,
          document.querySelectorAll("h1").length,
        ]);
        const pale = [await page.evaluate(faint)];
        await page.getByRole("button", { name: "Switch to dark mode" }).click();
        await page.waitForTimeout(350);
        pale.push(await page.evaluate(faint));
        await page.screenshot({ path: `${OUT}${size}-${name}-dark.png`, fullPage: name !== "admin-event" });
        await page.getByRole("button", { name: "Switch to light mode" }).click();
        check(`${size} ${name}: text is readable in light and dark mode`, !pale.flat().length, JSON.stringify(pale));
        check(`${size} ${name}: fits the screen, one h1`, width <= screen && headings === 1, [width, screen, headings].join());
        await page.screenshot({ path: `${OUT}${size}-${name}.png`, fullPage: name !== "admin-event" });
      }
      // The wallet menu, whose text once was white on white
      await go(org, "/organizer");
      const button = org.locator("header").getByRole("button", { name: /0x/i });
      for (const mode of ["dark", "light"]) {
        await org.getByRole("button", { name: `Switch to ${mode} mode` }).click();
        await button.click();
        await org.getByRole("menuitem", { name: "Copy address" }).waitFor();
        await org.waitForTimeout(400);
        const pale = await org.evaluate(faint);
        check(`${size} wallet menu is readable in ${mode} mode`, !pale.length, pale.join());
        await org.screenshot({ path: `${OUT}${size}-menu-${mode}.png` });
        await org.keyboard.press("Escape");
        if (mode === "dark") {
          await org.reload();
          check(`${size} dark mode is kept after a reload`, await org.getByRole("button", { name: "Switch to light mode" }).waitFor().then(() => true, () => false));
          await button.waitFor();
        }
      }
    }),
  );
  console.log("console errors:", [...new Set(errors)], "failures:", fails());
  await b.close();
  process.exit(fails() ? 1 : 0);
})();
