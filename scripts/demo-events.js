// Sample events for the demo. They are not real concerts, and no artist, venue or organizer is involved.
// Prices are General, VIP and Platinum in test USDT. bought: tickets the local demo buys, as [type, quantity].
const DAY = 86400;
const NOTE = "DEMO event for a student project. It is not a real concert and has no link to the artist.";
const EVENTS = [
  { name: "HAVI Live Concert (DEMO)", artist: "HAVI", venue: "City Auditorium", city: "Wah Cantt", theme: "pulse", days: 14, prices: [10, 25, 60], supply: [70, 20, 10], bought: [[0, 3], [1, 1], [2, 1]] },
  { name: "Atif Aslam Live (DEMO)", artist: "Atif Aslam", venue: "Expo Ground", city: "Lahore", theme: "stage", days: 21, prices: [15, 40, 90], supply: [30, 8, 4], bought: [[0, 10], [0, 10], [1, 6], [2, 1]] },
  { name: "ChainPass Music Festival (DEMO)", artist: "Student bands", venue: "Lakeside Park", city: "Islamabad", theme: "aurora", days: 30, prices: [5, 12, 30], supply: [20, 6, 2], bought: [[0, 10], [0, 8], [1, 5], [2, 1]] },
];

/** The request an organizer would send from the website. now and the result's times are in seconds. */
function requestFor({ days, prices, supply, bought, ...details }, now, payout) {
  // 7:30 in the evening in Pakistan
  const startsAt = Math.floor((now + days * DAY) / DAY) * DAY + 14.5 * 3600;
  const units = (n) => String(Math.round(n * 1e6));
  return {
    ...details, description: NOTE, timeZone: "Asia/Karachi", startsAt, checkInAt: startsAt - 2 * 3600, endsAt: startsAt + 4 * 3600,
    price: units(prices[0]), supply: supply[0], tiers: [1, 2].map((i) => ({ price: units(prices[i]), supply: supply[i] })),
    canBeResold: true, minResalePrice: units(prices[0] / 2), maxResalePrice: units(prices[0] * 1.5), royaltyBps: 500, payout,
  };
}

/** Talks to a ChainPass server like a browser does: keeps the sign-in cookie */
function createClient(server) {
  let cookie = "";
  return async (url, body) => {
    const response = await fetch(`${server}/api${url}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", Cookie: cookie }, body: body && JSON.stringify(body) });
    const [set] = response.headers.getSetCookie();
    if (set) cookie = set.split(";")[0];
    const answer = await response.json().catch(() => ({ error: `${server} did not answer like a ChainPass server` }));
    if (!response.ok) throw Object.assign(new Error(answer.error), { status: response.status });
    return answer;
  };
}

module.exports = { EVENTS, createClient, requestFor };
