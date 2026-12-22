// Sends the server's private settings from .env to the linked Vercel project: npm run hosting:push
// Values go straight from .env to Vercel's own program. They are never printed or written to another file.
const { spawnSync } = require("child_process");
const { setting } = require("./settings");

const NAMES = ["ADMIN_EMAIL", "ADMIN_PASSWORD_HASH", "OPERATOR_PRIVATE_KEY"];
const OPTIONAL = ["PUBLIC_URL", "SEPOLIA_RPC_URL", "PINATA_JWT"];
const missing = NAMES.filter((name) => !setting(name));
if (missing.length) {
  console.error(`Missing in .env: ${missing.join(", ")}. Run npm run admin:password and npm run wallets:create first.`);
  process.exit(1);
}
let failed = false;
for (const name of [...NAMES, ...OPTIONAL.filter(setting)]) {
  for (const target of ["production", "preview"]) {
    // The value is sent through the input, so it does not show up in a list of running programs
    const { status, stderr } = spawnSync(`npx vercel env add ${name} ${target} --force ${name === "PUBLIC_URL" ? "--no-sensitive" : "--sensitive"}`, { shell: true, input: setting(name), encoding: "utf8" });
    console.log(`${status === 0 ? "Saved " : "FAILED"} ${name} (${target})`);
    if (status !== 0) { failed = true; console.error(stderr.replaceAll(setting(name), "<hidden>").split("\n").filter((l) => /error/i.test(l)).join("\n")); }
  }
}
console.log(failed ? "Some settings were not saved." : "Done. They take effect with the next deployment.");
process.exitCode = failed ? 1 : 0;
