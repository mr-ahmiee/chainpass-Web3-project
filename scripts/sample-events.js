// Sample events for the website. None of them is a real event, and no artist, university, venue or company is involved.
// Prices are General, VIP and Platinum, in the currency of the network. bought: tickets the seed scripts buy, as [type, quantity].
const DAY = 86400;
const EVENTS = [
  { name: "HAVI Live Concert", category: "Concert", artist: "HAVI", venue: "City Auditorium", city: "Wah Cantt", theme: "pulse", days: 14, prices: [1, 2, 4], supply: [60, 15, 5], bought: [[0, 10], [0, 10], [1, 6], [2, 2]],
    about: "An evening of new songs and old favourites, with a full band and a light show." },
  { name: "Atif Aslam Live", category: "Concert", artist: "Atif Aslam", venue: "Expo Ground", city: "Lahore", theme: "stage", days: 24, prices: [25, 60, 120], supply: [100, 30, 10], bought: [[0, 8], [1, 2], [2, 1]],
    about: "The big stadium night of the season. Gates open two hours early." },
  { name: "Mehfil-e-Qawwali", category: "Qawwali", artist: "Rang Qawwal Ensemble", venue: "Heritage Courtyard", city: "Lahore", theme: "mehfil", days: 10, prices: [1, 3, 6], supply: [40, 10, 4], bought: [[0, 10], [0, 10], [0, 10], [0, 7], [1, 8], [2, 2]],
    about: "Harmonium, tabla and classic kalaam under the lanterns. Floor seating in the front rows." },
  { name: "Air Nexus 2027", category: "University", artist: "Drones, robotics and AI", venue: "Air University", city: "Islamabad", theme: "nexus", days: 35, prices: [0.5, 1.5], supply: [150, 30], bought: [[0, 10], [0, 6], [1, 4]],
    about: "Two halls of student projects, a drone race, a coding contest and talks from young engineers." },
  { name: "Comedy Night Live", category: "Comedy", artist: "Open mic and guests", venue: "Black Box Theatre", city: "Karachi", theme: "comedy", days: 12, prices: [1, 2], supply: [30, 6], bought: [[0, 10], [0, 9], [1, 5]],
    about: "Six comics, one microphone and no script. Suitable for ages 16 and above." },
  { name: "Inter-University Cricket Final", category: "Sports", artist: "Falcons v Strikers", venue: "Cricket Ground", city: "Rawalpindi", theme: "stadium", days: 18, prices: [0.5, 1, 2], supply: [120, 30, 10], bought: [[0, 10], [0, 5], [1, 3]],
    about: "Twenty overs under the floodlights for the student trophy." },
  { name: "Islamabad Food Street", category: "Food", artist: "Forty stalls and live music", venue: "Lakeside Park", city: "Islamabad", theme: "bazaar", days: 20, prices: [0.5, 1], supply: [200, 40], bought: [[0, 10], [0, 4], [1, 2]],
    about: "Street food from every province, a dessert lane and acoustic sets until midnight." },
  { name: "Air University Spring Gala", category: "University", artist: "Student societies", venue: "Main Campus Lawn", city: "Islamabad", theme: "campus", days: 48, prices: [1, 2], supply: [80, 20], bought: [[0, 9], [1, 3]],
    about: "Stalls, theatre, a talent show and the final concert of the semester." },
  { name: "ChainPass Music Festival", category: "Festival", artist: "Student bands", venue: "Hill View Park", city: "Islamabad", theme: "aurora", days: 30, prices: [1, 2, 5], supply: [50, 10, 4], bought: [[0, 10], [0, 10], [0, 10], [1, 6], [2, 1]],
    about: "Eight bands from eight campuses on one stage, from sunset to late." },
  { name: "Startup and AI Summit", category: "Business", artist: "Founders and engineers", venue: "Convention Hall", city: "Karachi", theme: "sunrise", days: 40, prices: [2, 5], supply: [90, 15], bought: [[0, 6], [1, 2]],
    about: "Short talks, a pitch contest and open tables where students meet founders." },
];
// The events on a mainnet, priced in CPC. With checkInAfter, check-in opens soon after the event is created, so buying a
// ticket and entering can both be shown on the same day. Resale closes when check-in opens, so those events have none.
const MAINNET_EVENTS = [
  { name: "ChainPass Music Festival", category: "Festival", artist: "Student bands", venue: "Hill View Park", city: "Islamabad", theme: "aurora", days: 14, checkInAfter: 20 * 60, prices: [100], supply: [10], bought: [],
    about: "Eight bands from eight campuses on one stage, from sunset to late." },
  { name: "Air University Concert Night", category: "University", artist: "Student bands", venue: "Main Campus Lawn", city: "Islamabad", theme: "campus", days: 45, checkInAfter: 20 * 60, prices: [100, 250, 500], supply: [100, 30, 10], bought: [],
    about: "The big stage on the main lawn: five student bands, a full light show and the whole campus singing along. Gates open at sunset." },
  { name: "Atif Aslam Tribute Night", category: "Concert", artist: "Sung by student artists", venue: "Open Air Theatre", city: "Lahore", theme: "stage", days: 30, prices: [150, 350, 700], supply: [120, 30, 10], bought: [],
    about: "Two hours of Atif Aslam's best-known songs, performed by student singers with a live band. This is a tribute by fans. Atif Aslam does not perform and is not involved." },
  { name: "Mehfil-e-Qawwali", category: "Qawwali", artist: "Rang Qawwal Ensemble", venue: "Heritage Courtyard", city: "Lahore", theme: "mehfil", days: 24, prices: [120, 300, 600], supply: [60, 15, 5], bought: [],
    about: "Harmonium, tabla and classic kalaam under the lanterns. Floor seating on carpets, with the front rows kept for Platinum." },
  { name: "Inter-University Cricket Final", category: "Sports", artist: "Falcons v Strikers", venue: "Cricket Ground", city: "Rawalpindi", theme: "stadium", days: 36, prices: [60, 150, 300], supply: [150, 40, 10], bought: [],
    about: "Twenty overs under the floodlights for the student trophy. VIP seats are behind the bowler's arm." },
  { name: "Drone and AI Expo 2027", category: "Business", artist: "Robotics, drones and AI", venue: "Convention Hall", city: "Karachi", theme: "nexus", days: 52, prices: [80, 200], supply: [120, 30], bought: [],
    about: "A night drone show, two halls of student robots, live AI demonstrations and short talks from young engineers." },
];
const NOTE = "This is a sample event for a student project. It is not a real event, and the people and places named are not involved.";

/** The request an organizer would send from the website, without a wallet. now and the result's times are in seconds. */
function requestFor({ days, checkInAfter, prices, supply, bought, about, ...details }, now) {
  // 7:30 in the evening in Pakistan
  const startsAt = Math.floor((now + days * DAY) / DAY) * DAY + 14.5 * 3600;
  const units = (n) => String(Math.round(n * 1e6));
  return {
    ...details, description: `${about}\n\n${NOTE}`, timeZone: "Asia/Karachi", startsAt, checkInAt: checkInAfter ? now + checkInAfter : startsAt - 2 * 3600, endsAt: startsAt + 4 * 3600,
    price: units(prices[0]), supply: supply[0], tiers: prices.slice(1).map((price, i) => ({ price: units(price), supply: supply[i + 1] })),
    canBeResold: !checkInAfter, minResalePrice: units(prices[0] / 2), maxResalePrice: units(prices[0] * 1.5), royaltyBps: 500, payout: "",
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

/** Signs in as an organizer, creating the account the first time */
async function signIn(call, account) {
  await call("/organizer/register", account).catch((error) => {
    if (error.status !== 409) throw error;
    return call("/organizer/login", account);
  });
}

module.exports = { EVENTS, MAINNET_EVENTS, createClient, requestFor, signIn };
