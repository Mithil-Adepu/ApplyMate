import { build } from "esbuild";
import { copyFileSync } from "node:fs";
await build({
  entryPoints: ["panel.ts", "profile.ts", "writer.ts"],
  outdir: "extension",
  bundle: true,
  format: "esm",
  minify: true,
});
for (const file of ["pdf.min.mjs", "pdf.worker.min.mjs"])
  copyFileSync("node_modules/pdfjs-dist/build/" + file, "extension/" + file);
for (const suffix of ["mjs", "wasm"]) {
  const file = "ort-wasm-simd-threaded." + suffix;
  copyFileSync(
    "node_modules/onnxruntime-web/dist/" + file,
    "extension/" + file,
  );
}
