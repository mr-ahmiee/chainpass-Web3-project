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

// Input that comes from another program instead of a person, for tests
const lines = [];
const waiting = [];
let piped = null;
function nextPiped() {
  if (!piped) {
    piped = readline.createInterface({ input: process.stdin });
    piped.on("line", (line) => (waiting.length ? waiting.shift()(line) : lines.push(line)));
  }
  return lines.length ? Promise.resolve(lines.shift()) : new Promise((resolve) => waiting.push(resolve));
}

/** Reads one line key by key. A secret shows a star for each character. */
function nextTyped(secret) {
  const { stdin, stdout } = process;
  return new Promise((resolve) => {
    const text = [];
    const show = (part) => stdout.write(secret ? "*".repeat(part.length) : part.join(""));
    const onData = (chunk) => {
      for (const key of chunk.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")) {
        if (key === "\r" || key === "\n") {
          stdin.off("data", onData);
          stdin.setRawMode(false);
          stdin.pause();
          stdout.write("\n");
          return resolve(text.join(""));
        }
        if (key === "\u0003") { stdout.write("\n"); process.exit(1); }
        if (key === "\u007f" || key === "\b") {
          if (text.length) { text.pop(); stdout.write("\b \b"); }
        } else if (key >= " ") { text.push(key); show([key]); }
      }
      return undefined;
    };
    stdin.setEncoding("utf8");
    stdin.setRawMode(true);
    stdin.on("data", onData);
    // Keeps the program open until the answer is complete
    stdin.resume();
  });
}
function ask(question, secret = false) {
  process.stdout.write(question);
  return process.stdin.isTTY ? nextTyped(secret) : nextPiped();
}

module.exports = { FILE, ask, askSecret: (question) => ask(question, true), saveSettings, setting };
