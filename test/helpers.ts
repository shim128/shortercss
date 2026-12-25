import { readFileSync } from "node:fs";
import ShorterCSS, {
  css,
  html,
  jsStrings,
  removeUnused,
  type Ignores,
  type Library,
  type LibraryInstance,
} from "../src/index.ts";

export function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
}

/** A fresh instance with empty processors, so each test starts with empty libraries. */
export function fresh(ignores: Partial<Ignores> = {}): { instance: ShorterCSS; cl: Library; il: Library } {
  const instance = new ShorterCSS({ processors: {}, bindings: {}, ignores: { classes: [], ids: [], ...ignores } });
  return { instance, cl: instance.classLibrary, il: instance.idLibrary };
}

/** Full name → shortname, read without counting a use. */
export function mapping(library: LibraryInstance): Record<string, string> {
  return Object.fromEntries(library.getFullNames().map((name) => [name, library.declare(name)]));
}

/** The text with every whole word that has a new name replaced, e.g. "nav" in ".nav > .item" but not in "navigate". */
export function renameWords(text: string, names: Record<string, string>): string {
  return Object.entries(names).reduce((renamed, [name, shortname]) => {
    // The name as a word of its own. For "nav", matches "nav" in ".nav > .item"; finds nothing in "navigate" and "main-nav".
    // https://regex101.com/?flavor=javascript&regex=%28%3F%3C%21%5B%5Cw-%5D%29nav%28%3F%21%5B%5Cw-%5D%29&flags=g&testString=.nav%20%3E%20.item%0Anavigate%0Amain-nav
    const word = new RegExp(String.raw`(?<![\w-])${name}(?![\w-])`, "g");
    return renamed.replaceAll(word, shortname);
  }, text);
}

interface Site {
  cl: Library;
  il: Library;
  cssOut: string;
  htmlOut: string;
  jsOut: string;
  prunedCss: string;
}

/** Runs the site fixture in gulp-shortercss order: css → html → js → remove-unused. `prepare` rewrites each file first. */
export function runSite(prepare: (source: string) => string = (source) => source): Site {
  const { cl, il } = fresh();
  const cssOut = css(prepare(fixture("site.css")), cl, il);
  const htmlOut = html(prepare(fixture("page.html")), cl, il);
  const jsOut = jsStrings(prepare(fixture("app.js")), cl, il);
  return { cl, il, cssOut, htmlOut, jsOut, prunedCss: removeUnused(cssOut, cl, il) };
}
