const dns = require("dns");
const https = require("https");
const net = require("net");

const MAX_BYTES = 3 * 1024 * 1024;

// Addresses inside this server's own network must never be reachable through a link
const PRIVATE = new net.BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24],
  ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
]) PRIVATE.addSubnet(address, bits, "ipv4");
// Only today's public IPv6 range is allowed, without the parts that wrap an IPv4 address
const PUBLIC6 = new net.BlockList();
PUBLIC6.addSubnet("2000::", 3, "ipv6");
const WRAPPED = new net.BlockList();
for (const [address, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) WRAPPED.addSubnet(address, bits, "ipv6");
const isPublic = (address) =>
  net.isIPv4(address) ? !PRIVATE.check(address, "ipv4") : PUBLIC6.check(address, "ipv6") && !WRAPPED.check(address, "ipv6");

// Checked when the connection is made, so a name cannot point somewhere else afterwards
function publicLookup(hostname, options, done) {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return done(error);
    if (!addresses.length || !addresses.every((a) => isPublic(a.address))) return done(new Error("private address"));
    return options.all ? done(null, addresses) : done(null, addresses[0].address, addresses[0].family);
  });
}

/** Downloads a picture the organizer linked to. Rejects with { problem } that is safe to show. */
function fetchImage(link, { redirects = 3, request = https.get } = {}) {
  const refuse = (problem) => Object.assign(new Error(problem), { problem });
  let url;
  try {
    url = new URL(link);
  } catch (_) {
    return Promise.reject(refuse("Enter a full image address that starts with https://."));
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:" || (url.port && url.port !== "443") || url.username || (net.isIP(host) && !isPublic(host)))
    return Promise.reject(refuse("Enter a full image address that starts with https://."));

  return new Promise((resolve, reject) => {
    const failed = refuse("The image could not be downloaded from that address. Save it to your device and upload it instead.");
    const call = request(url, { lookup: publicLookup, headers: { Accept: "image/*", "User-Agent": "Mozilla/5.0 (compatible; image fetcher)" }, signal: AbortSignal.timeout(12000) }, (response) => {
      const { statusCode, headers } = response;
      if (statusCode >= 300 && statusCode < 400 && headers.location && redirects > 0) {
        response.destroy();
        let next = null;
        try { next = new URL(headers.location, url).href; } catch (_) { return reject(failed); }
        return fetchImage(next, { redirects: redirects - 1, request }).then(resolve, reject);
      }
      const type = (headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      const stop = (error) => { response.destroy(); reject(error); };
      if (statusCode !== 200) return stop(failed);
      if (!/^image\/(jpeg|png|webp|avif)$/.test(type)) return stop(refuse("That address is a web page, not an image. Open the image itself and copy its address, or upload the file."));
      const chunks = [];
      let size = 0;
      response.on("data", (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) return stop(refuse("That image is larger than 3 MB. Use a smaller one."));
        return chunks.push(chunk);
      });
      response.on("end", () => resolve({ type, data: Buffer.concat(chunks) }));
      return response.on("error", () => reject(failed));
    });
    call.on("error", () => reject(failed));
  });
}

module.exports = { fetchImage, isPublic };
