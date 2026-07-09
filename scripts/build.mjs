import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import * as babel from "@babel/core";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const srcFile = resolve(root, "src/tui.tsx");
const outFile = resolve(root, "dist/tui.js");
const outTypes = resolve(root, "dist/tui.d.ts");

await mkdir(resolve(root, "dist"), { recursive: true });

const source = await readFile(srcFile, "utf8");

const result = await babel.transformAsync(source, {
  filename: "src/tui.tsx",
  configFile: false,
  babelrc: false,
  presets: [
    ["babel-preset-solid", { moduleName: "@opentui/solid", generate: "universal" }],
    ["@babel/preset-typescript"],
  ],
});

if (!result?.code) {
  console.error("Babel transform produced no code");
  process.exit(1);
}

await writeFile(outFile, result.code);

try {
  const tsc = await import("typescript");
  const program = tsc.default.createProgram({
    rootNames: [srcFile],
    options: {
      target: tsc.default.ScriptTarget.ES2022,
      module: tsc.default.ModuleKind.ESNext,
      jsx: tsc.default.JsxEmit.Preserve,
      jsxImportSource: "@opentui/solid",
      outDir: resolve(root, "dist"),
      declaration: true,
      emitDeclarationOnly: true,
      esModuleInterop: true,
      skipLibCheck: true,
      strict: true,
      rootDir: resolve(root, "src"),
    },
  });
  program.emit();
  console.log("Built:", outFile);
  console.log("Types:", outTypes);
} catch (e) {
  console.warn("DTS emit skipped:", e.message);
  console.log("Built:", outFile);
}