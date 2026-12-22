// The browser tests against a stand-in for Vercel: npm run test:browser:hosted
process.env.HOSTED = "1";
require("./run");
