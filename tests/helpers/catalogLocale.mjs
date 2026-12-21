import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const ts = createRequire(import.meta.url)("typescript");
const load = (name) => {
  const source = readFileSync(new URL(`../../app/utils/${name}.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source.replaceAll("import.meta.dev", "false"), { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const runtime = {};
  new Function("exports", outputText)(runtime);
  return runtime;
};

export const catalogLocaleModules = Object.fromEntries(
  ["catalogLocale", "catalogCopy", "catalogDetailsCopy", "russianHeroPreview", "commerceLocale", "commerceCopy", "accountLocale", "accountCopy", "supportLocale", "supportCopy", "paymentCopy", "vehicleLocale", "blogLocale", "homeCopy", "uiLocale", "seoIndexing"].map((name) => [`~/utils/${name}`, load(name)]),
);
