// Runs the server tests on a temporary, real PostgreSQL server instead of SQLite
const { spawn } = require("child_process");
spawn(process.execPath, ["--test", "server/server.test.js"], { stdio: "inherit", env: { ...process.env, TEST_POSTGRES: "1" } }).on("exit", (code) => process.exit(code ?? 1));
