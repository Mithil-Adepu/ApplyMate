// Run local generative inference away from the extension UI.
import { Tokenizer } from "@huggingface/tokenizers";
import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";

async function loadWriter() {
  env.wasm.numThreads = 1;
  env.wasm.wasmPaths = new URL(".", location.href).href;
  const json = async (name: string) => (await fetch(name)).json();
  const tokenizer = new Tokenizer(
    await json("tokenizer.json"),
    await json("tokenizer-config.json"),
  );
  const model = new Uint8Array(137147867);
  let offset = 0;
  for (const part of ["aa", "ab", "ac"]) {
    const bytes = new Uint8Array(
      await (await fetch("writer-" + part)).arrayBuffer(),
    );
    model.set(bytes, offset);
    offset += bytes.length;
  }
  if (offset !== model.length) throw Error("Incomplete model");
  const session = await InferenceSession.create(model, {
    executionProviders: ["wasm"],
  });
  return { session, tokenizer };
}
let ready: ReturnType<typeof loadWriter>;
async function generate(prompt: string) {
  const { session, tokenizer } = await (ready ??= loadWriter());
  let ids = tokenizer.encode(prompt, { add_special_tokens: false }).ids;
  if (ids.length > 1024) throw Error("Prompt too long");
  const feeds: Record<string, Tensor> = {};
  for (const name of session.inputNames)
    if (name.startsWith("past_key_values."))
      feeds[name] = new Tensor("float32", new Float32Array(0), [1, 3, 0, 64]);
  const tensor = (values: number[]) =>
    new Tensor("int64", BigInt64Array.from(values.map(BigInt)), [
      1,
      values.length,
    ]);
  const generated: number[] = [];
  let past = 0;
  for (let step = 0; step < 96; step++) {
    feeds.input_ids = tensor(ids);
    feeds.attention_mask = tensor(new Array(past + ids.length).fill(1));
    if (session.inputNames.includes("position_ids"))
      feeds.position_ids = tensor(ids.map((_, i) => past + i));
    past += ids.length;
    const prediction = await session.run(feeds);
    const logits = prediction.logits.data as Float32Array;
    const scores = logits.subarray(logits.length - 49152);
    let best = 0;
    for (let i = 1; i < scores.length; i++)
      if (scores[i] > scores[best]) best = i;
    if (best === 2 || best === 1 || best === 0) break;
    generated.push(best);
    if (
      generated.length > 10 &&
      generated.slice(-5).join() === generated.slice(-10, -5).join()
    )
      break;
    if (generated.length > 6 && /[.!?]$/.test(tokenizer.decode(generated)))
      break;
    ids = [best];
    for (const [key, t] of Object.entries(prediction))
      if (key.startsWith("present."))
        feeds[key.replace("present.", "past_key_values.")] = t;
  }
  const answer = tokenizer
    .decode(generated, { skip_special_tokens: true })
    .trim();
  return generated.length === 96
    ? answer.slice(0, answer.lastIndexOf(".") + 1)
    : answer;
}
self.onmessage = async (e) => {
  try {
    self.postMessage({ answer: await generate(e.data) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
