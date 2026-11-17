import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import * as babel from "@babel/core";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const sources = ["src/tui.tsx", "src/quota.ts", "src/format.ts", "src/poll.ts"];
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

// tsc CLI: ненулевой код возврата при ошибках типов, в отличие от program.emit().
const tsc = resolve(root, "node_modules/typescript/bin/tsc");
const checked = spawnSync(process.execPath, [tsc, "-p", "tsconfig.build.json"], {
  cwd: root,
  stdio: "inherit",
});
if (checked.status !== 0) process.exit(checked.status ?? 1);
console.log("Types:", resolve(outDir, "tui.d.ts"));
