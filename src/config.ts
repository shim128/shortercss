import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute, resolve } from "node:path";
import { isRegExp } from "node:util/types";
import type { IgnorePattern } from "./utils/ignore-matcher.ts";
import type { LibraryInstance } from "./utils/library.ts";

/** Rewrites the contents of a file, or a part of them, mapping selector names through the class and id libraries. */
export type Processor = (contents: string, classLibrary: LibraryInstance, idLibrary: LibraryInstance) => string;

/** @deprecated Renamed to {@link Processor}. */
export type ProcessorFunction = Processor;

/** Selector names to keep as they are. */
export interface Ignores {
  readonly classes: readonly IgnorePattern[];
  readonly ids: readonly IgnorePattern[];
}

export interface Config<P extends Record<string, Processor> = Record<string, Processor>> {
  /** Processors by name. */
  readonly processors: P;
  /** File extensions each processor handles. Defaults to `{ css: ["css"], html: ["html"] }`. */
  readonly bindings?: { readonly [K in keyof NoInfer<P>]?: readonly string[] };
  readonly ignores?: Partial<Ignores>;
}

/** A config that can't be found or has the wrong shape. */
export class ConfigError extends Error {
  override readonly name = "ConfigError";
}

/** Returns the config unchanged; it exists to type-check it, e.g. that `bindings` only name configured processors. */
export function defineConfig<P extends Record<string, Processor>>(config: Config<P>): Config<P> {
  return config;
}

// Synchronous so that the ShorterCSS constructor can stay synchronous. Loads CommonJS, ES modules
// (require(esm)) and TypeScript files (type stripping).
const load = createRequire(import.meta.url);

const defaultFiles = ["shortercss.config.js", "shortercss.config.mjs", "shortercss.config.cjs", "shortercss.config.ts"];

// The slashes at the start of a path. Matches "/" of "/config.js"; finds nothing in "src/config.js".
// https://regex101.com/?flavor=javascript&regex=%5E%5B%2F%5C%5C%5D%2B&flags=&testString=%2Fconfig.js%0Asrc%2Fconfig.js
const leadingSlashes = /^[/\\]+/;

function resolveConfigPath(file: string | undefined, cwd: string): string {
  if (file === undefined) {
    const found = defaultFiles.map((name) => resolve(cwd, name)).find((path) => existsSync(path));
    if (found === undefined)
      throw new ConfigError(`No shortercss config found in ${cwd} (looked for ${defaultFiles.join(", ")})`);
    return found;
  }
  // 2.x appended the path to the project root, so "/config.js" meant <root>/config.js.
  if (isAbsolute(file) && !existsSync(file)) return resolve(cwd, file.replace(leadingSlashes, ""));
  return resolve(cwd, file);
}

type Check = (value: unknown) => boolean;

const isString: Check = (value) => typeof value === "string";
const isFunction: Check = (value) => typeof value === "function";
const isPattern: Check = (value) => isString(value) || isRegExp(value);
const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const objectOf =
  (check: Check): Check =>
  (value) =>
    isObject(value) && Object.values(value).every(check);
const arrayOf =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(check);
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || check(value);

const ignoreKeys: readonly string[] = ["classes", "ids"] satisfies (keyof Ignores)[];

const requirements: readonly { readonly part: keyof Config; readonly check: Check; readonly problem: string }[] = [
  { part: "processors", check: objectOf(isFunction), problem: "processors must be functions" },
  {
    part: "bindings",
    check: optional(objectOf(arrayOf(isString))),
    problem: "bindings must be an object of arrays of file extensions",
  },
  {
    part: "ignores",
    check: optional((value) => isObject(value) && Object.keys(value).every((key) => ignoreKeys.includes(key))),
    problem: "ignores must be an object with classes and ids",
  },
  {
    part: "ignores",
    check: optional(objectOf(optional(arrayOf(isPattern)))),
    problem: "ignores.classes and ignores.ids must be arrays of names, globs or regular expressions",
  },
];

function findProblem(config: unknown): string | undefined {
  if (!isObject(config) || !isObject(config["processors"])) return "it must be an object with processors";
  return requirements.find(({ part, check }) => !check(config[part]))?.problem;
}

const isConfig = (config: unknown): config is Config => findProblem(config) === undefined;

/**
 * Returns the config if it has the right shape. Projects without TypeScript get no other warning that, for example,
 * `ignores: ["js-*"]` protects nothing.
 */
export function checkConfig(config: unknown, path?: string): Config {
  if (isConfig(config)) return config;
  throw new ConfigError(`Invalid shortercss config${path ? ` in ${path}` : ""}: ${findProblem(config)}`);
}

/**
 * Loads a config file. Relative paths resolve from `cwd`. Without a path, the first existing
 * shortercss.config.{js,mjs,cjs,ts} in `cwd` is used.
 */
export function loadConfig(file?: string, cwd: string = process.cwd()): Config {
  const path = resolveConfigPath(file, cwd);
  const exported: unknown = load(path);
  // ES modules (and transpiled CommonJS) export the config as `default`.
  const config: unknown =
    typeof exported === "object" && exported !== null && "default" in exported ? exported.default : exported;
  return checkConfig(config, path);
}
