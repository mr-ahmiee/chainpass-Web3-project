// Stands in for Vercel in the browser tests: website files, the headers and rewrites from vercel.json, a real PostgreSQL
// database, and two separate copies of api/index.js that take turns answering, as happens online.
const { fork } = require("child_process");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");

if (process.argv[2] === "copy") {
  http.createServer(require("../api/index.js")).listen(Number(process.argv[3]), "127.0.0.1", () => process.send("ready"));
  process.on("disconnect", () => process.exit());
} else {
  const { headers, rewrites } = require("../vercel.json");
  const PORT = Number(process.env.PORT);
  const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon" };
  (async () => {
    const { default: Embedded } = await import("embedded-postgres");
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "chainpass-pg-"));
    const postgres = new Embedded({ databaseDir: folder, user: "test", password: "test", port: 5440, persistent: false, onLog() {}, onError() {} });
    await postgres.initialise();
    await postgres.start();
    await postgres.createDatabase("chainpass");
    const ports = [PORT + 10, PORT + 11];
    await Promise.all(ports.map((port) => new Promise((resolve) => {
      const env = { ...process.env, VERCEL: "1", DATABASE_URL: "postgres://test:test@127.0.0.1:5440/chainpass" };
      fork(__filename, ["copy", String(port)], { env }).on("message", resolve);
    })));
    let turn = 0;
    http.createServer((req, res) => {
      const { pathname } = new URL(req.url, "http://localhost");
      if (new RegExp(`^${rewrites[0].source}$`).test(pathname)) {
        const to = { host: "127.0.0.1", port: ports[turn++ % 2], path: req.url, method: req.method, headers: { ...req.headers, "x-real-ip": req.socket.remoteAddress } };
        return req.pipe(http.request(to, (answer) => { res.writeHead(answer.statusCode, answer.rawHeaders); answer.pipe(res); }).on("error", () => res.destroy()));
      }
      // The tests use a blockchain on this computer, which the online policy rightly does not allow
      for (const { key, value } of headers[0].headers) res.setHeader(key, value.replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:8546"));
      let file = path.join(process.env.WEBSITE_DIR, pathname);
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(process.env.WEBSITE_DIR, new RegExp(`^${rewrites[1].source}$`).test(pathname) ? "index.html" : "missing");
      if (!fs.existsSync(file)) return res.writeHead(404).end();
      res.setHeader("Content-Type", TYPES[path.extname(file)] || "application/octet-stream");
      return fs.createReadStream(file).pipe(res);
    }).listen(PORT);
    // The test runner closes this program's input when it is finished
    process.stdin.resume().on("end", () => postgres.stop().finally(() => process.exit()));
  })();
}
