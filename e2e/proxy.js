// Forwards to the test blockchain. GET /off cuts the connection, GET /on restores it.
const http = require("http");
const [port, target] = process.argv.slice(2);
let online = true;
http
  .createServer((req, res) => {
    if (req.method === "GET") {
      online = req.url !== "/off";
      return res.end();
    }
    if (!online) return req.socket.destroy();
    const forward = http.request(target, { method: "POST", headers: req.headers }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    forward.on("error", () => res.destroy());
    return req.pipe(forward);
  })
  .listen(port, "127.0.0.1");
