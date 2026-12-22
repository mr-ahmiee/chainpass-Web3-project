// Entry point on Vercel. Every /api request arrives here; see the rewrites in vercel.json.
// On your own computer, use npm run server instead.
const { attachDatabasePool } = require("@vercel/functions");
const { createHandler } = require("../server/app");
const { loadConfig } = require("../server/config");

let app = null;
let problem = null;
try {
  app = createHandler(loadConfig({ ...process.env, VERCEL: "1" }));
  // Closes idle database connections before Vercel pauses this copy of the server
  attachDatabasePool(app.db.pool);
} catch (error) {
  // Shown in Vercel's log. The message names a missing setting, never its value.
  problem = error;
  console.error(`ChainPass is not set up: ${error.message}`);
}

module.exports = (req, res) => {
  if (app) return app.handler(req, res);
  res.writeHead(503, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  return res.end(JSON.stringify({ error: `ChainPass is not set up yet. ${problem.message}` }));
};
