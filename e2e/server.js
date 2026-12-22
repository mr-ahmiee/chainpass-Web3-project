// Static server that applies vercel.json headers and SPA rewrite
const http = require("http"),
  fs = require("fs"),
  path = require("path");
const root = path.resolve(process.argv[2]),
  port = +process.argv[3];
const v = JSON.parse(fs.readFileSync(process.argv[4]));
const T = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".woff2": "font/woff2",
};
http
  .createServer((q, r) => {
    let p = decodeURIComponent(q.url.split("?")[0]);
    let f = path.join(root, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      if (new RegExp("^" + v.rewrites[0].source + "$").test(p) || p === "/") f = path.join(root, "index.html");
      else {
        r.writeHead(404);
        return r.end();
      }
    }
    for (const h of v.headers[0].headers)
      r.setHeader(
        h.key,
        h.key === "Content-Security-Policy"
          ? h.value.replace("connect-src 'self' https:", "connect-src 'self' https: http://127.0.0.1:8546")
          : h.value,
      );
    r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream");
    fs.createReadStream(f).pipe(r);
  })
  .listen(port);
