// ChainPass server: npm run server
const { loadConfig } = require("./config");
const { createApp } = require("./app");

const config = loadConfig();
createApp(config).listen(config.port, () => {
  console.log(`ChainPass server on http://localhost:${config.port}`);
  console.log(`${config.network}, contract ${config.contract}`);
});
