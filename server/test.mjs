import { build } from "esbuild";
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const token = "a".repeat(64);
const hash = createHash("sha256").update(token).digest("hex");
const script = (
  await build({
    entryPoints: ["server/index.ts"],
    external: ["cloudflare:workers"],
    bundle: true,
    format: "esm",
    write: false,
  })
).outputFiles[0].text;
let calls = 0;
const worker = new Miniflare({
  workers: [
    {
      name: "test",
      modules: [{ type: "ESModule", path: "index.js", contents: script }],
      compatibilityDate: "2026-01-01",
      durableObjects: { QUOTAS: { className: "Quota", useSQLite: true } },
      bindings: {
        GEMINI_API_KEY: "test-server-only",
        GEMINI_MODEL: "test",
        MEMBERS: hash,
        PER_USER_DAY: "2",
        GROUP_DAY: "5",
        PER_USER_MINUTE: "2",
      },
      outboundService: async (request) => {
        calls++;
        assert.equal(request.headers.get("x-goog-api-key"), "test-server-only");
        assert.equal(
          new URL(request.url).hostname,
          "generativelanguage.googleapis.com",
        );
        const body = await request.text();
        assert.doesNotMatch(body, /private|example.com|test-server-only/);
        const answers = [
          { id: 0, answer: "I use TypeScript." },
          { id: 1, answer: "I have 90 years of experience." },
        ];
        return Response.json({
          candidates: [
            { content: { parts: [{ text: JSON.stringify(answers) }] } },
          ],
        });
      },
    },
  ],
});
const payload = {
  facts: { email: "private", skills: "TypeScript", bio: "me@example.com" },
  job: "developer",
  questions: [
    { id: 0, label: "What tools have you used?", limit: 100 },
    { id: 1, label: "Tell us about your experience", limit: 200 },
  ],
};
const post = (path, data, code = token) =>
  worker.dispatchFetch("https://worker.test/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      authorization: "Bearer " + code,
    },
    body: JSON.stringify(data),
  });
try {
  assert.equal((await post("draft", payload, "invalid")).status, 401);
  assert.equal((await post("session", {})).status, 200);
  assert.equal(
    (
      await post("draft", {
        ...payload,
        questions: [{ id: 1, label: "Enter your passport number", limit: 30 }],
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await post("draft", {
        ...payload,
        questions: Array(9).fill(payload.questions[0]),
      })
    ).status,
    400,
  );
  const result = await post("draft", payload);
  assert.deepEqual(await result.json(), {
    answers: [{ id: 0, answer: "I use TypeScript." }],
  });
  const concurrent = await Promise.all([
    post("draft", payload),
    post("draft", payload),
  ]);
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 429]);
  assert.equal(calls, 2);
  console.log(
    "Worker auth, redaction, batching, validation and concurrent quota tests passed",
  );
} finally {
  await worker.dispose();
}
