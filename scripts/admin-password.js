// Sets the email and password of the one ChainPass administrator: npm run admin:password
// Only a hash of the password is saved, in .env. The password itself is never stored or shown.
const { hashPassword } = require("../server/auth");
const { ask, askSecret, saveSettings } = require("./settings");

(async () => {
  let email = "";
  while (!/^[^\s@]+@[^\s@]+$/.test(email)) email = (await ask("Admin email: ")).trim().toLowerCase();
  // Asks again instead of stopping, so one mistake does not mean starting over
  for (;;) {
    const password = await askSecret("New password, at least 12 characters: ");
    if (password.length < 12 || password.length > 200) { console.log("That has to be 12 to 200 characters. Try again."); continue; }
    if ((await askSecret("The same password again: ")) !== password) { console.log("The two were different. Try again."); continue; }
    saveSettings({ ADMIN_EMAIL: email, ADMIN_PASSWORD_HASH: await hashPassword(password) });
    break;
  }
  console.log("Saved. The password itself is not stored, so remember it.");
  process.exit(0);
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
