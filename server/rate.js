// Approximate PKR value of 1 USDT, for display only. Prices are always charged in USDT.
const SOURCES = [
  {
    name: "CoinGecko",
    url: "https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=pkr&include_last_updated_at=true",
    read: (body) => ({ rate: body.tether.pkr, updatedAt: body.tether.last_updated_at }),
    maxAge: 2 * 3600,
  },
  {
    // US dollar rate, updated once a day. Assumes 1 USDT is about 1 US dollar.
    name: "ExchangeRate-API",
    url: "https://open.er-api.com/v6/latest/USD",
    read: (body) => ({ rate: body.rates.PKR, updatedAt: body.time_last_update_unix }),
    maxAge: 26 * 3600,
  },
];
const REFRESH_MS = 5 * 60 * 1000;

function createRate(db, { fixedRate = null, fetchJson = defaultFetch, now = () => Date.now() } = {}) {
  let checkedAt = 0;
  let pending = null;

  async function refresh() {
    for (const source of SOURCES) {
      try {
        const { rate, updatedAt } = source.read(await fetchJson(source.url));
        // Refuse nonsense rather than show it
        if (!(rate > 1 && rate < 100000) || !(updatedAt > 0)) throw new Error("Unexpected rate");
        await db.setMeta("pkr", JSON.stringify({ rate, updatedAt, source: source.name, maxAge: source.maxAge }));
        return;
      } catch (_) {
        // Try the next source; the last good rate stays in place and is marked stale when old
      }
    }
  }

  return async function getRate() {
    if (fixedRate) return { rate: fixedRate, updatedAt: Math.floor(now() / 1000), source: "Fixed test rate", stale: false };
    if (now() - checkedAt > REFRESH_MS) {
      checkedAt = now();
      pending = refresh();
    }
    await pending;
    const saved = await db.meta("pkr");
    if (!saved) return null;
    const { maxAge, ...rate } = JSON.parse(saved);
    return { ...rate, stale: now() / 1000 - rate.updatedAt > maxAge };
  };
}

async function defaultFetch(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`Status ${response.status}`);
  return response.json();
}

module.exports = { createRate };
