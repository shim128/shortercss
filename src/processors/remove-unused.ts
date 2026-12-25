import type { Processor } from "../config.ts";
import { classToken, cssHiddenParts } from "../utils/expressions.ts";
import { mask, placeholder, type Masked } from "../utils/mask.ts";

// A rule without nested rules: the prelude is group 1, the declarations group 2.
// Matches ".a, .b{x:y}" → (".a, .b", "x:y") in "@media print{.a, .b{x:y}}"; finds nothing in "@import url(a.css);".
// https://regex101.com/?flavor=javascript&regex=%28%5B%5E%7B%7D%3B%5D%2B%29%5C%7B%28%5B%5E%7B%7D%5D%2A%29%5C%7D&flags=g&testString=%40media%20print%7B.a%2C%20.b%7Bx%3Ay%7D%7D%0A%40import%20url%28a.css%29%3B
const leafRule = /([^{};]+)\{([^{}]*)\}/g;

// Whitespace and hidden comments before a prelude's first selector. Matches " " in " .a"; matches nothing of ".a".
// https://regex101.com/?flavor=javascript&regex=%5E%28%3F%3A%5Cs%7C%5Cx00%5Cd%2B%3A%5Cd%2B%5Cx00%29%2A&flags=&testString=%20.a%0A.a
const leadingTrivia = new RegExp(String.raw`^(?:\s|${placeholder.source})*`);

// The arguments of a functional pseudo-class that has no other one inside.
// Matches "(.c)" in ".a:not(.b, :is(.c))"; finds nothing in ".a:hover".
// https://regex101.com/?flavor=javascript&regex=%5C%28%5B%5E%28%29%5D%2A%5C%29&flags=g&testString=.a%3Anot%28.b%2C%20%3Ais%28.c%29%29%0A.a%3Ahover
const innermostArguments = /\([^()]*\)/g;

// The first comma of a selector list with the whitespace after it. Matches ", " in ".a, .b"; finds nothing in ".a .b".
// https://regex101.com/?flavor=javascript&regex=%2C%5Cs%2A&flags=&testString=.a%2C%20.b%0A.a%20.b
const firstComma = /,\s*/;

/**
 * Hides the arguments of functional pseudo-classes. The classes that stay visible are the ones a selector can't match
 * without, unlike `.b` in `:not(.b)` or `:is(.a, .b)`, and the commas that stay visible separate selectors.
 */
function maskArguments(selectorList: string): Masked {
  const inner = mask(selectorList, innermostArguments);
  if (inner.text === selectorList) return inner;
  const outer = maskArguments(inner.text);
  return { text: outer.text, unmask: (text) => inner.unmask(outer.unmask(text)) };
}

/**
 * Removes selectors that need a class which was declared but never used, and rules left without selectors. Run it on
 * CSS that the css processor already reduced, after every other file.
 */
const removeUnused: Processor = (file, classLibrary) => {
  const unused = new Set(classLibrary.getUnused());
  if (!unused.size) return file;
  const isDead = (selector: string): boolean =>
    Array.from(selector.matchAll(classToken), ([, name = ""]) => name).some((name) => unused.has(name));

  const { text, unmask } = mask(file, cssHiddenParts);
  const pruned = text.replace(leafRule, (rule, prelude: string, declarations: string) => {
    const leading = leadingTrivia.exec(prelude)?.[0] ?? "";
    const selectorList = maskArguments(prelude.slice(leading.length));
    if (selectorList.text.startsWith("@")) return rule;

    const selectors = selectorList.text.split(",");
    const kept = selectors.filter((selector) => !isDead(selector));
    if (kept.length === selectors.length) return rule;
    // Keep comments before a removed rule, but not the whitespace that separated it from the previous one.
    if (!kept.length) return leading.trimEnd();

    const separator = firstComma.exec(selectorList.text)?.[0] ?? ",";
    const trailing = selectorList.text.slice(selectorList.text.trimEnd().length);
    const list = selectorList.unmask(kept.map((selector) => selector.trim()).join(separator));
    return leading + list + trailing + "{" + declarations + "}";
  });
  return unmask(pruned);
};

export default removeUnused;
