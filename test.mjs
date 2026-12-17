import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

import assert from "node:assert/strict";
const dir = "extension";
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html");
  if (req.url !== "/") {
    const name = req.url.slice(1);
    if (name === "panel.html")
      res.setHeader(
        "Content-Security-Policy",
        "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'",
      );
    if (name === "favicon.ico" || !/^[a-z0-9.-]+$/.test(name)) {
      res.end();
      return;
    }
    res.setHeader(
      "Content-Type",
      name.endsWith("wasm")
        ? "application/wasm"
        : name.endsWith("js")
          ? "text/javascript"
          : name.endsWith("css")
            ? "text/css"
            : name.endsWith("png")
              ? "image/png"
              : "text/html",
    );
    res.end(readFileSync(dir + "/" + name));
    return;
  }
  res.end(`<form onsubmit="window.sent=true;return false">
<label>First Name *<input id="first"></label>
<label>Last Name<input value="Keep" id="last"></label>
<div data-automation-id="formField-country"><label>Country</label><button type="button" aria-haspopup="listbox" aria-controls="opts" onclick="opts.hidden=false">Select One</button></div>
<div hidden id="opts"><div role="option" onclick="window.picked=true;opts.hidden=true">India</div></div>
<label>State<select><option value="">Choose</option><option value="KA">Karnataka</option></select></label>
<label>Resume<input type=file></label>
<div data-automation-id="formField-startDate"><input aria-label="Month" data-automation-id="dateSectionMonth-input"><input aria-label="Year" data-automation-id="dateSectionYear-input"></div><label>I agree<input type=checkbox></label>
<fieldset><legend>Open to relocation?</legend><label>Yes<input type=radio name=r></label><label>No<input type=radio name=r></label></fieldset>
<textarea aria-label="Why this role?"></textarea>
<button>Submit</button></form>`);
});
await new Promise((resolve) => server.listen(0, resolve));
let ctx;
try {
  ctx = await chromium.launchPersistentContext("", {
    executablePath: "/usr/bin/chromium",
    headless: true,
  });
  ctx.setDefaultTimeout(18000);
  const root = "http://localhost:" + server.address().port + "/";
  const ui = await ctx.newPage();
  const page = await ctx.newPage();
  await ui.exposeFunction("inject", (source, args) =>
    page.evaluate("(" + source + ")(..." + JSON.stringify(args) + ")"),
  );
  await ui.addInitScript(() => {
    const read = () => JSON.parse(localStorage.getItem("store") || "{}");
    window.chrome.storage = {
      local: {
        get: async () => read(),
        set: async (v) =>
          localStorage.setItem("store", JSON.stringify({ ...read(), ...v })),
      },
      onChanged: { addListener() {} },
    };
    window.chrome.tabs = { query: async () => [{ id: 1, url: location.href }] };
    window.chrome.scripting = {
      executeScript: async ({ func, args }) => [
        {
          result: await window.inject(func.toString(), args),
          documentId: "test",
        },
      ],
    };
  });
  ui.on("pageerror", console.error);
  ui.on("console", (msg) => console.log(msg.text()));
  await ui.goto(root + "profile.html");
  for (const [key, value] of Object.entries({
    first: "Asha",
    last: "Mehta",
    state: "Karnataka",
    country: "India",
    start: "2024-05",
  }))
    await ui.locator("[name=" + key + "]").fill(value);
  await ui.click("#add");
  await ui.fill("[name=question]", "Open to relocation?");
  await ui.fill("[name=answer]", "Yes");
  await ui.click("button.primary");
  await ui.getByText("Saved on this device").waitFor();
  await ui.reload();
  assert.equal(await ui.inputValue("[name=first]"), "Asha");
  const pdf = await page
    .setContent("<p>asha@example.com</p>")
    .then(() => page.pdf());
  await ui.setInputFiles("#pdf", {
    name: "resume.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  await ui.waitForFunction(
    () => document.querySelector("[name=email]").value === "asha@example.com",
  );
  await ui.click("button.primary");
  await ui.goto(root + "panel.html");
  await page.goto("http://localhost:" + server.address().port);
  await page.bringToFront();
  const click = (sel) =>
    ui.evaluate((sel) => document.querySelector(sel).click(), sel);
  await click("#fill");
  await ui.waitForFunction(() => !document.querySelector("#fill").disabled);
  console.log(await ui.innerText("main"));
  assert.equal(await page.inputValue("#first"), "Asha");
  assert.equal(await page.inputValue("[aria-label=Month]"), "05");
  assert.equal(await page.inputValue("[aria-label=Year]"), "2024");
  assert.equal(await page.inputValue("#last"), "Keep");
  assert.equal(await page.inputValue("select"), "KA");
  assert.equal(await page.evaluate(() => window.picked), true);
  assert.equal(await page.isChecked("[type=checkbox]"), false);
  assert.equal(await page.isChecked("[type=radio] >> nth=0"), true);
  await ui.evaluate(() => {
    document.querySelector("textarea").value = "Great fit";
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent === "Use once")
      .click();
  });
  await page.waitForFunction(
    () => document.querySelector("textarea").value === "Great fit",
  );
  page.once("dialog", (d) => d.accept());
  await click("#attach");
  await page.waitForFunction(
    () => document.querySelector("[type=file]").files.length === 1,
  );
  assert.equal(await page.evaluate(() => window.sent), undefined);
  await page.evaluate(
    () =>
      (document.body.innerHTML =
        '<input aria-label="First name"><input type="password">'),
  );
  await click("#fill");
  await ui.getByText(/Complete sign-in/).waitFor();
  assert.equal(await page.inputValue("input:first-child"), "");
  await page.evaluate(() => document.querySelector("[type=password]").remove());
  await click("#fill");
  await page.waitForFunction(
    () => document.querySelector("input").value === "Asha",
  );
  await click("#track");
  await ui.getByText(/Already tracked/).waitFor();
  await ui.evaluate(async () => {
    const data = await chrome.storage.local.get();
    await chrome.storage.local.set({
      profile: {
        ...data.profile,
        company: "First employer",
        jobs: JSON.stringify([{ company: "Previous employer" }]),
        projects: "Built a parser",
        ai: "ollama",
      },
      answers: {
        ...data.answers,
        "What is your favourite programming language?": "TypeScript",
        Skills: "Java, Python",
      },
    });
  });
  await page.setContent(
    `<div data-automation-id="workExperience-1"><label>Company<input></label></div><div data-automation-id="workExperience-2"><label>Company<input></label></div><fieldset><legend>Skills</legend><label>Java<input type=checkbox></label><label>Go<input type=checkbox></label></fieldset><textarea aria-label="Which programming language is your favorite?"></textarea><textarea aria-label="Why are you a good fit for this role?"></textarea><div class="job-description">Develop compilers</div>`,
  );
  let request;
  await ui.route("http://127.0.0.1:11434/api/chat", async (route) => {
    request = route.request().postDataJSON();
    await route.fulfill({
      json: { message: { content: "I built a parser." } },
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await click("#fill");
  await ui.waitForFunction(() => !document.querySelector("#fill").disabled);
  await ui.getByText(/Similar question/).waitFor();
  await ui.getByText(/AI draft/).waitFor();
  assert.equal(
    await ui.locator("#results textarea").first().inputValue(),
    "TypeScript",
  );
  assert.equal(
    await ui.locator("#results textarea").last().inputValue(),
    "I built a parser.",
  );
  assert.match(request.messages[1].content, /Develop compilers/);
  assert.doesNotMatch(request.messages[1].content, /asha@example/);
  assert.deepEqual(
    await page
      .locator("div input")
      .evaluateAll((inputs) => inputs.map((i) => i.value)),
    ["First employer", "Previous employer"],
  );
  assert.equal(await page.locator("[type=checkbox]").first().isChecked(), true);
  assert.equal(await page.locator("[type=checkbox]").last().isChecked(), false);
  assert.equal(await page.locator("textarea").first().inputValue(), "");
  await click("#applyAll");
  await page.waitForFunction(
    () =>
      document.querySelectorAll("textarea")[1].value === "I built a parser.",
  );
  assert.equal(
    await page.locator("textarea").first().inputValue(),
    "TypeScript",
  );
  await page.setContent(
    "<h1>Create account</h1><label>Email<input type=email></label><input type=password autocomplete=new-password><button>Create account</button>",
  );
  await click("#fill");
  await page.waitForFunction(
    () => document.querySelector("[type=email]").value === "asha@example.com",
  );
  assert.equal(await page.inputValue("[type=password]"), "");
  await page.setContent(
    '<input autocomplete=one-time-code><input aria-label="First name">',
  );
  await page.waitForTimeout(1600);
  assert.equal(await page.inputValue("[autocomplete=one-time-code]"), "");
  assert.equal(await page.inputValue('[aria-label="First name"]'), "");
  await page.setContent('<input aria-label="First name">');
  await page.waitForFunction(
    () => document.querySelector("input").value === "Asha",
  );
  console.log("Passed");
} finally {
  await ctx?.close();
  server.close();
}
