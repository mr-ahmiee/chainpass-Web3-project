// Shared by the setup scripts: reads and writes .env and asks questions in the terminal
const fs = require("fs");
const path = require("path");
const readline = require("readline");

const FILE = process.env.SETTINGS_FILE || path.join(__dirname, "..", ".env");
const read = () => (fs.existsSync(FILE) ? fs.readFileSync(FILE, "utf8") : fs.readFileSync(path.join(__dirname, "..", ".env.example"), "utf8"));
const setting = (name) => new RegExp(`^${name}=(\\S+)`, "m").exec(read())?.[1] || null;

function saveSettings(values) {
  let text = read();
  for (const [name, value] of Object.entries(values)) {
    const line = new RegExp(`^${name}=.*$`, "m");
    // A function, because $ has a special meaning in a replacement text
    text = line.test(text) ? text.replace(line, () => `${name}=${value}`) : `${text.trimEnd()}\n${name}=${value}\n`;
  }
  fs.writeFileSync(FILE, text, { mode: 0o600 });
}

const lines = [];
const waiting = [];
let terminal = null;
let hidden = false;
function nextLine() {
  if (!terminal) {
    // What is typed at a password question is not printed
    const output = new (require("stream").Writable)({ write: (chunk, _, done) => { if (!hidden) process.stdout.write(chunk); done(); } });
    terminal = readline.createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });
    terminal.on("line", (line) => (waiting.length ? waiting.shift()(line) : lines.push(line)));
    terminal.on("SIGINT", () => process.exit(1));
  }
  return lines.length ? Promise.resolve(lines.shift()) : new Promise((resolve) => waiting.push(resolve));
}
async function ask(question, secret = false) {
  process.stdout.write(question);
  hidden = secret;
  const answer = await nextLine();
  hidden = false;
  if (secret) process.stdout.write("\n");
  // Lets the program end when there are no more questions
  process.stdin.unref?.();
  return answer;
}

module.exports = { FILE, ask, askSecret: (question) => ask(question, true), saveSettings, setting };
