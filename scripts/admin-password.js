// Sets the email and password of the one ChainPass administrator: npm run admin:password
// Only a hash of the password is saved, in .env. The password itself is never stored or shown.
const { hashPassword } = require("../server/auth");
const { ask, askSecret, saveSettings } = require("./settings");

(async () => {
  const email = (await ask("Admin email: ")).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error("Enter an email address. It is only used to sign in.");
  const password = await askSecret("New password (at least 12 characters, not shown while you type): ");
  if (password.length < 12 || password.length > 200) throw new Error("Use 12 to 200 characters.");
  if ((await askSecret("The same password again: ")) !== password) throw new Error("The passwords are different. Nothing was changed.");
  saveSettings({ ADMIN_EMAIL: email, ADMIN_PASSWORD_HASH: await hashPassword(password) });
  console.log("Saved in .env. Restart the server. Older admin sessions no longer work.");
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
