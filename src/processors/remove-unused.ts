import type { Processor } from "../config.ts";
import {
  classToken,
  cssHiddenParts,
  firstComma,
  innermostArguments,
  leadingTrivia,
  leafRule,
} from "../utils/expressions.ts";
import { mask, type Masked } from "../utils/mask.ts";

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
