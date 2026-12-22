// Sends the DEMO events to the online ChainPass, like an organizer would: npm run seed:online
// You choose the organizer's username and password. The admin then approves each event on the admin page.
const { EVENTS, createClient, requestFor } = require("./demo-events");
const { ask, askSecret, setting } = require("./settings");

(async () => {
  const server = (process.env.SERVER_URL || setting("PUBLIC_URL") || (await ask("Address of the online ChainPass (https://...): "))).trim().replace(/\/$/, "");
  const call = createClient(server);
  const { network, chainId } = await call("/status");
  if (chainId !== 11155111) throw new Error(`${server} is not a Sepolia server.`);
  console.log(`${server} on ${network}. A new organizer account is created if this name is free.`);
  const account = { username: (await ask("Organizer username: ")).trim(), password: await askSecret("Organizer password (at least 10 characters, not shown): ") };
  await call("/organizer/register", account).catch((error) => {
    if (error.status !== 409) throw error;
    return call("/organizer/login", account);
  });
  const payout = (await ask("Payout wallet address (a test wallet): ")).trim();
  const { requests } = await call("/organizer");
  for (const event of EVENTS) {
    if (requests.some((r) => r.details.name === event.name && r.status !== "rejected")) { console.log(`Already there: ${event.name}`); continue; }
    await call("/organizer/requests", requestFor(event, Math.floor(Date.now() / 1000), payout));
    console.log(`Sent: ${event.name}`);
  }
  console.log(`Now sign in at ${server}/admin, confirm the payout address and approve each event.`);
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
