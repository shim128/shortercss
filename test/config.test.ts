import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vite-plus/test";
import ShorterCSS, { ConfigError, css, defineConfig, html, loadConfig } from "../src/index.ts";

const fixtures = fileURLToPath(new URL("./fixtures/", import.meta.url));

describe("loadConfig", () => {
  test("finds shortercss.config.* in cwd", () => {
    expect(loadConfig(undefined, fixtures).ignores).toEqual({ classes: ["keep-*"], ids: ["app"] });
  });

  test("loads ES module configs", () => {
    expect(loadConfig("config-esm/shortercss.config.js", fixtures).ignores).toEqual({ classes: ["from-esm"] });
  });

  test("loads TypeScript configs", () => {
    expect(loadConfig("config-ts/shortercss.config.ts", fixtures).ignores).toEqual({ classes: ["from-ts"] });
  });

  test("keeps 2.x leading-slash paths project-relative", () => {
    expect(loadConfig("/config-esm/shortercss.config.js", fixtures).ignores).toEqual({ classes: ["from-esm"] });
  });

  test("rejects modules that don't export a config", () => {
    expect(() => loadConfig("config-invalid/shortercss.config.js", fixtures)).toThrow(
      expect.objectContaining({
        name: "ConfigError",
        message: expect.stringContaining("shortercss.config.js: it must be an object with processors"),
      }),
    );
  });

  test("says where it looked when there is no config", () => {
    expect(() => loadConfig(undefined, fileURLToPath(new URL(".", import.meta.url)))).toThrow(
      expect.objectContaining({
        name: "ConfigError",
        message: expect.stringContaining("(looked for shortercss.config.js, "),
      }),
    );
  });
});

// Projects without TypeScript get no other warning. If `ignores: ["js-*"]` were accepted, it would protect nothing, and
// the names that are meant to stay would be renamed.
describe("config of the wrong shape", () => {
  const processors = { css, html };

  test.each([
    [null, "it must be an object with processors"],
    [{}, "it must be an object with processors"],
    [{ processors: { css: "css" } }, "processors must be functions"],
    [{ processors, bindings: ["css"] }, "bindings must be an object of arrays of file extensions"],
    [{ processors, bindings: { css: "css" } }, "bindings must be an object of arrays of file extensions"],
    [{ processors, ignores: ["js-*"] }, "ignores must be an object with classes and ids"],
    [{ processors, ignores: { class: ["js-*"] } }, "ignores must be an object with classes and ids"],
    [
      { processors, ignores: { classes: "js-*" } },
      "ignores.classes and ignores.ids must be arrays of names, globs or regular expressions",
    ],
    [
      { processors, ignores: { ids: [1] } },
      "ignores.classes and ignores.ids must be arrays of names, globs or regular expressions",
    ],
  ])("the constructor rejects %j", (config, problem) => {
    const create = (): ShorterCSS => Reflect.construct(ShorterCSS, [config]);
    expect(create).toThrow(ConfigError);
    expect(create).toThrow(`Invalid shortercss config: ${problem}`);
  });

  test("an undefined part counts as missing", () => {
    const config = { processors, bindings: undefined, ignores: { classes: undefined, ids: ["app"] } };
    const instance: ShorterCSS = Reflect.construct(ShorterCSS, [config]);
    expect(instance.ignores).toEqual({ classes: [], ids: ["app"] });
    expect(instance.bindings).toEqual({ css: ["css"], html: ["html"] });
  });

  test("other parts are left to task runners", () => {
    const config = { processors, ignores: { classes: ["js-*"] }, src: "." };
    const instance: ShorterCSS = Reflect.construct(ShorterCSS, [config]);
    expect(instance.classLibrary.use("js-hook")).toBe("js-hook");
  });
});

describe("defineConfig", () => {
  test("returns the config unchanged", () => {
    const config = { processors: { css, html }, bindings: { html: ["html", "htm"] } };
    expect(defineConfig(config)).toBe(config);
  });

  // The @ts-expect-error is the real assertion: `pnpm typecheck` fails if the type accepts `scss`.
  test("rejects bindings for unconfigured processors at compile time only", () => {
    const config = defineConfig({
      processors: { css },
      // @ts-expect-error -- `scss` is not a configured processor
      bindings: { css: ["css"], scss: ["scss"] },
    });
    expect(Object.keys(config.bindings ?? {})).toEqual(["css", "scss"]);
  });
});
