import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import * as babel from "@babel/core";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const sources = ["src/tui.tsx", "src/quota.ts"];
const outDir = resolve(root, "dist");

await mkdir(outDir, { recursive: true });

for (const source of sources) {
  const srcFile = resolve(root, source);
  const outFile = resolve(outDir, source.replace(/^src\//, "").replace(/\.tsx?$/, ".js"));

  const result = await babel.transformAsync(await readFile(srcFile, "utf8"), {
    filename: srcFile,
    configFile: false,
    babelrc: false,
    presets: [
      ["babel-preset-solid", { moduleName: "@opentui/solid", generate: "universal" }],
      ["@babel/preset-typescript"],
    ],
  });

  if (!result?.code) {
    console.error("Babel transform produced no code for", source);
    process.exit(1);
  }

  await writeFile(outFile, result.code);
  console.log("Built:", outFile);
}

try {
  const tsc = await import("typescript");
  const program = tsc.default.createProgram({
    rootNames: sources.map((source) => resolve(root, source)),
    options: {
      target: tsc.default.ScriptTarget.ES2022,
      module: tsc.default.ModuleKind.ESNext,
      jsx: tsc.default.JsxEmit.Preserve,
      jsxImportSource: "@opentui/solid",
      outDir,
      declaration: true,
      emitDeclarationOnly: true,
      esModuleInterop: true,
      skipLibCheck: true,
      strict: true,
      rootDir: resolve(root, "src"),
    },
  });
  program.emit();
  console.log("Types:", resolve(outDir, "tui.d.ts"));
} catch (e) {
  console.warn("DTS emit skipped:", e.message);
}
