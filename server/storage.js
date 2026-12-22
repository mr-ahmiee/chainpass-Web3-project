const fs = require("fs");
const path = require("path");
const { sha256 } = require("./artwork");

const TYPES = { "image/png": "png", "image/jpeg": "jpg" };

/**
 * Keeps every picture once on this server's disk, named by its hash. With an IPFS provider, pictures are also
 * uploaded there and get a public ipfs:// address that does not depend on this server.
 */
function createStorage({ db, folder, ipfs }) {
  const file = (name) => path.join(folder, name);
  const pinning = new Map();
  const failed = new Map();

  return {
    /** Saves a picture under a key and returns its record */
    save(key, data, type) {
      const name = `${sha256(data)}.${TYPES[type]}`;
      fs.mkdirSync(folder, { recursive: true });
      if (!fs.existsSync(file(name))) {
        // A half-written file must never be served, so it gets its name only once complete
        const temporary = file(`${name}.${process.pid}.${Math.random().toString(36).slice(2)}`);
        fs.writeFileSync(temporary, data);
        fs.renameSync(temporary, file(name));
      }
      db.run("INSERT INTO pictures (key, file, type) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET file = excluded.file, type = excluded.type, cid = NULL WHERE file <> excluded.file", key, name, type);
      return { file: name, type, data };
    },

    /** Null if the picture was never saved, or its file was deleted */
    load(key) {
      const row = db.get("SELECT file, type, cid FROM pictures WHERE key = ?", key);
      try {
        return row ? { ...row, data: fs.readFileSync(file(row.file)) } : null;
      } catch (_) {
        return null;
      }
    },

    /** ipfs:// address of a saved picture, uploading it the first time. Null without a provider or when it cannot be reached. */
    async publish(key) {
      const picture = ipfs && this.load(key);
      if (!picture) return null;
      if (picture.cid) return `ipfs://${picture.cid}`;
      // After a failure, wait a minute so an outage does not slow down every request
      if (Date.now() - (failed.get(key) || 0) < 60000) return null;
      if (!pinning.has(key)) {
        pinning.set(key, ipfs.upload(picture.data, picture.file, picture.type)
          .then((cid) => {
            db.run("UPDATE pictures SET cid = ? WHERE key = ? AND file = ?", cid, key, picture.file);
            failed.delete(key);
            return `ipfs://${cid}`;
          })
          .catch((error) => {
            failed.set(key, Date.now());
            console.error(`IPFS upload failed: ${error.message}`);
            return null;
          })
          .finally(() => pinning.delete(key)));
      }
      return pinning.get(key);
    },
  };
}

const CID = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{50,100})$/;

/** Pinata public IPFS. The token stays on the server. */
function createPinata({ jwt, url = "https://uploads.pinata.cloud/v3/files", attempts = 3, pause = 1000 }) {
  const send = async (data, name, type) => {
    const form = new FormData();
    form.append("network", "public");
    form.append("name", name);
    form.append("file", new Blob([data], { type }), name);
    const response = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${jwt}` }, body: form, signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw Object.assign(new Error(`provider answered ${response.status}`), { final: [400, 401, 403].includes(response.status) });
    const cid = (await response.json())?.data?.cid;
    if (!CID.test(cid || "")) throw new Error("provider sent no valid address");
    return cid;
  };
  return {
    async upload(data, name, type) {
      for (let attempt = 1; ; attempt++) {
        try {
          return await send(data, name, type);
        } catch (error) {
          // A refused key does not start working on the next try
          if (error.final || attempt >= attempts) throw error;
          await new Promise((resolve) => setTimeout(resolve, pause * 2 ** (attempt - 1)));
        }
      }
    },
  };
}

module.exports = { createPinata, createStorage };
