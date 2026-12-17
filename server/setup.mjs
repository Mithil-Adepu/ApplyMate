import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const dry = process.argv.includes("--dry-run");
const privateFile = ".private/invites.json";
const previous = existsSync(privateFile)
  ? JSON.parse(readFileSync(privateFile, "utf8"))
  : {};
const aliases = new Set(Object.keys(previous));
aliases.add("me");
function run(program, args) {
  const env = { ...process.env, WRANGLER_HIDE_BANNER: "true" };
  delete env.GEMINI_API_KEY;
  const proc = spawnSync(program, args, { stdio: "inherit", env });
  if (proc.status !== 0) throw Error("Setup stopped. Check the message above.");
}
async function ask(prompt, hidden = false) {
  const input = process.stdin;
  if (!input.isTTY) throw Error("Run setup in an interactive terminal.");
  const output = hidden
    ? new Writable({
        write(_chunk, _encoding, done) {
          done();
        },
      })
    : process.stdout;
  process.stdout.write(prompt);
  const rl = createInterface({ input, output, terminal: true, historySize: 0 });
  try {
    return (await rl.question("")).trim();
  } finally {
    rl.close();
    if (hidden) process.stdout.write("\n");
  }
}
if (Number(process.versions.node.split(".")[0]) < 22)
  throw Error("Install Node.js 24 first.");
if (!existsSync("node_modules/wrangler/bin/wrangler.js")) {
  if (process.platform === "win32")
    run("cmd.exe", ["/d", "/c", "npm ci --no-fund --no-audit"]);
  else run("npm", ["ci", "--no-fund", "--no-audit"]);
}
if (!dry) {
  console.log(
    "This publishes applymate-ai to Cloudflare. Use a free-tier Gemini project and Cloudflare account. If a different service already uses this name, cancel with Ctrl+C.",
  );
  const extra = await ask(
    "Friend aliases, separated by spaces (Enter for just your existing group and you): ",
  );
  for (const alias of extra.split(/\s+/).filter(Boolean)) {
    if (!/^[a-z0-9_-]{1,32}$/i.test(alias))
      throw Error("Use only letters, numbers, underscores and hyphens.");
    aliases.add(alias);
  }
  if (!process.env.CLOUDFLARE_API_TOKEN)
    run(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "login"]);
  if (!process.env.GEMINI_API_KEY)
    process.env.GEMINI_API_KEY = await ask(
      "Paste Gemini key here and press Enter (hidden): ",
      true,
    );
  if (!process.env.GEMINI_API_KEY) throw Error("No Gemini key supplied.");
}
process.argv = [
  process.execPath,
  "server/deploy.mjs",
  ...aliases,
  ...(dry ? ["--dry-run"] : []),
];
await import("./deploy.mjs");
if (!dry) {
  const [host, code] = JSON.parse(readFileSync(privateFile, "utf8")).me.split(
    ":",
  );
  const response = await fetch("https://" + host + "/session", {
    method: "POST",
    redirect: "error",
    headers: { Authorization: "Bearer " + code },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok || !(await response.json()).ok)
    throw Error(
      "Worker published but the login check failed. Check workers.dev availability before connecting.",
    );
  console.log(
    "Worker login verified. Use your me invite in My profile → Shared Gemini. Keep the .private folder for future updates.",
  );
}
