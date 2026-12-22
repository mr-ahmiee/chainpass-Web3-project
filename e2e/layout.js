// Every page at desktop, tablet and phone width. Run after flow.js, which creates the events
const { chromium, rpc, check, user, go, connect, errors, OUT, fails } = require("./lib");
(async () => {
  const A = await rpc("eth_accounts");
  const b = await chromium.launch({ channel: "chrome" });
  for (const [size, vp] of [
    ["d", { width: 1280, height: 900 }],
    ["t", { width: 768, height: 1024 }],
    ["m", { width: 360, height: 740 }],
  ]) {
    const p = await user(b, null, { viewport: vp });
    const o = await user(b, A[1], { viewport: vp });
    await go(o, "/");
    await connect(o);
    await go(o, "/organizer");
    await o.locator("article").first().waitFor();
    const ev = (await o.locator("a[href^='/organizer/0x']").last().getAttribute("href")).split("/").pop();
    for (const [q, u, n] of [
      [p, "/", "landing"],
      [p, "/events", "events"],
      [p, "/events/" + ev, "detail"],
      [p, "/tickets", "tickets-nowallet"],
      [p, "/nope", "404"],
      [o, "/organizer", "organizer"],
      [o, "/organizer/new", "new"],
      [o, "/organizer/" + ev, "manage"],
      [o, "/gate", "gate"],
      [o, "/resale", "resale"],
    ]) {
      await go(q, u);
      await q.waitForTimeout(700);
      const w = await q.evaluate(() => [
        document.documentElement.scrollWidth,
        innerWidth,
        document.querySelectorAll("h1").length,
      ]);
      check(`${size} ${n}: fits the screen, one h1`, w[0] <= w[1] && w[2] === 1, w.join());
      await q.screenshot({ path: OUT + size + "-" + n + ".png", fullPage: n === "landing" });
    }
  }
  console.log("console errors:", [...new Set(errors)], "failures:", fails());
  await b.close();
  process.exit(fails() ? 1 : 0);
})();
