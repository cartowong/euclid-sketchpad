import { build } from "esbuild";

const common = { entryPoints: ["src/index.ts"], bundle: true, target: "es2020", legalComments: "none" };

await build({
  ...common,
  format: "iife",
  globalName: "EuclidSketchpad",
  minify: true,
  outfile: "dist/euclid-sketchpad.min.js",
});
await build({ ...common, format: "esm", outfile: "dist/euclid-sketchpad.js" });
