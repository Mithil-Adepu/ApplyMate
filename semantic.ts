import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";

async function load() {
  env.wasm.numThreads = 1;
  env.wasm.wasmPaths = new URL(".", location.href).href;
  const session = await InferenceSession.create("minilm.onnx", {
    executionProviders: ["wasm"],
  });
  const words = (await (await fetch("vocab.txt")).text()).split(/\r?\n/);
  const vocab = new Map(words.map((w, i) => [w, i]));
  // BERT uncased WordPiece with special tokens. Only question text is embedded.
  function tokenize(text: string) {
    const ids = [101];
    for (const word of text
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .match(/[\p{L}\p{N}]+|[^\s]/gu) || []) {
      let start = 0;
      const parts: number[] = [];
      while (start < word.length) {
        let end = word.length;
        while (
          end > start &&
          !vocab.has((start ? "##" : "") + word.slice(start, end))
        )
          end--;
        if (end === start) {
          parts.splice(0, parts.length, 100);
          break;
        }
        parts.push(vocab.get((start ? "##" : "") + word.slice(start, end))!);
        start = end;
      }
      ids.push(...parts);
      if (ids.length >= 63) break;
    }
    return [...ids.slice(0, 63), 102];
  }
  const cache = new Map<string, number[]>();
  async function embed(question: string) {
    if (cache.has(question)) return cache.get(question)!;
    const ids = tokenize(question.slice(0, 300));
    const tensor = (a: number[]) =>
      new Tensor("int64", BigInt64Array.from(a.map(BigInt)), [1, ids.length]);
    const out = await session.run({
      input_ids: tensor(ids),
      attention_mask: tensor(ids.map(() => 1)),
      token_type_ids: tensor(ids.map(() => 0)),
    });
    const data = out.last_hidden_state.data as Float32Array;
    const vector = new Array<number>(384).fill(0);
    data.forEach((n, i) => (vector[i % 384] += n));
    const length = Math.hypot(...vector) || 1;
    const normalized = vector.map((n) => n / length);
    if (cache.size >= 512) cache.clear();
    cache.set(question, normalized);
    return normalized;
  }
  return embed;
}
let encoder: ReturnType<typeof load> | undefined;
export async function nearest(
  question: string,
  examples: Record<string, string>,
) {
  const embed = await (encoder ??= load());
  const q = await embed(question);
  const ranks = [];
  for (const [source, value] of Object.entries(examples)) {
    if (!value) continue;
    const v = await embed(source);
    ranks.push({
      source,
      value,
      score: v.reduce((acc, x, i) => acc + x * q[i], 0),
    });
  }
  ranks.sort((a, b) => b.score - a.score);
  const [top] = ranks;
  const other = ranks.find((r) => r.value !== top.value);
  if (top && top.score >= 0.65 && (!other || top.score - other.score > 0.045))
    return top;
}
