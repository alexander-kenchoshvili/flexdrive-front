import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const source = readFileSync(new URL("../../app/utils/homeCopy.ts", import.meta.url), "utf8");
const runtime = {};
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
new Function("exports", outputText)(runtime);

export const { homeInterface, homeCountLabel } = runtime;
