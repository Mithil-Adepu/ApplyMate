import { randomBytes, createHash } from "node:crypto";
import {
  mkdirSync,
  existsSync,
  writeFileSync,
  readFileSync,
  unlinkSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
const dry = process.argv.includes("--dry-run");
const dashboard = process.argv.includes("--dashboard-key");
const args = process.argv
  .slice(2)
  .filter((s) => !["--dry-run", "--dashboard-key"].includes(s));
if (
  !args.length ||
  args.length > 100 ||
  args.some((a) => !/^[a-z0-9_-]{1,32}$/i.test(a)) ||
  new Set(args).size !== args.length
)
  throw Error(
    "Provide unique aliases for everyone who should retain access, e.g. npm run deploy -- me alex",
  );
const key = process.env.GEMINI_API_KEY?.trim();
if (!dry && !dashboard && !key)
  throw Error("Add GEMINI_API_KEY to the local .env file before deploying.");
const defaults = JSON.parse(readFileSync("wrangler.json", "utf8")).vars;
const model = process.env.GEMINI_MODEL || defaults.GEMINI_MODEL;
if (!/^gemini-[a-z0-9.-]+$/.test(model)) throw Error("Invalid model");
if (!dry && !dashboard) {
  const check = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" + model,
    {
      headers: { "x-goog-api-key": key },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    },
  );
  if (
    !check.ok ||
    !(await check.json()).supportedGenerationMethods?.includes(
      "generateContent",
    )
  )
    throw Error(
      "Check Gemini key and GEMINI_MODEL availability in AI Studio. No deployment made.",
    );
}
const dir = ".private";
const saved = dir + "/invites.json";
mkdirSync(dir, { recursive: true, mode: 0o700 });
const existing = existsSync(saved)
  ? JSON.parse(readFileSync(saved, "utf8"))
  : {};
const tokens = Object.fromEntries(
  args.map((alias) => [
    alias,
    Object.hasOwn(existing, alias)
      ? existing[alias].split(":")[1]
      : randomBytes(32).toString("hex"),
  ]),
);
const MEMBERS = Object.values(tokens)
  .map((t) => createHash("sha256").update(t).digest("hex"))
  .join(",");
const secrets = dir + "/secrets-" + randomBytes(12).toString("hex") + ".json";
const env = { ...process.env, WRANGLER_HIDE_BANNER: "true", NO_COLOR: "1" };
delete env.GEMINI_API_KEY;
try {
  writeFileSync(
    secrets,
    JSON.stringify(
      dashboard
        ? { MEMBERS }
        : { GEMINI_API_KEY: dry ? "placeholder" : key, MEMBERS },
    ),
    { mode: 0o600, flag: "wx" },
  );
  const result = spawnSync(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "deploy",
      "--var",
      "GEMINI_MODEL:" + model,
      "--secrets-file",
      secrets,
      ...(dry ? ["--dry-run"] : []),
    ],
    { encoding: "utf8", env },
  );
  if (result.status !== 0) {
    console.error(result.stderr.replaceAll(key || "placeholder", "[hidden]"));
    throw Error("Deployment failed. Check Cloudflare login.");
  }
  if (dry)
    console.log("Dry run passed. No Worker published or invitations stored.");
  else {
    const host = result.stdout.match(
      /https:\/\/([a-z0-9-]+\.[a-z0-9-]+\.workers\.dev)/,
    )?.[1];
    if (!host)
      throw Error(
        "No workers.dev hostname reported. Enable workers.dev and deploy again.",
      );
    const invites = Object.fromEntries(
      args.map((a) => [a, host + ":" + tokens[a]]),
    );
    writeFileSync(saved, JSON.stringify(invites, null, 2), { mode: 0o600 });
    console.log(
      "Deployed to " +
        host +
        ". Individual private invitations saved to " +
        saved,
    );
  }
} finally {
  if (existsSync(secrets)) unlinkSync(secrets);
}
