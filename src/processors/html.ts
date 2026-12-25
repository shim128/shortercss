import type { Processor } from "../config.ts";
import {
  dataType,
  fragmentLink,
  hiddenMarkup,
  javascriptType,
  scriptType,
  startTag,
  tagAttribute,
  templateCode,
} from "../utils/expressions.ts";
import { classNames, idNames, likelySelector, urlReferences } from "../utils/map-names.ts";
import { mask } from "../utils/mask.ts";
import css from "./css.ts";
import jsStrings from "./js-strings.ts";

const unchanged: Processor = (value) => value;

/** A link to an element of the same document, `#id`. */
const link: Processor = (value, _classLibrary, idLibrary) =>
  value.replace(fragmentLink, (_, id: string) => "#" + idLibrary.use(id));

interface NameAttributes {
  /** Their names, after the name of the element if they only hold names there. */
  readonly attributes: readonly string[];
  /** Rewrites the value. */
  readonly rewrite: Processor;
}

const nameAttributes: readonly NameAttributes[] = [
  { attributes: ["class"], rewrite: classNames },
  { attributes: ["id", "for", "form", "list", "headers", "itemref"], rewrite: idNames },
  { attributes: ["popovertarget", "commandfor", "interestfor"], rewrite: idNames },
  { attributes: ["aria-activedescendant", "aria-controls", "aria-describedby", "aria-details"], rewrite: idNames },
  { attributes: ["aria-errormessage", "aria-flowto", "aria-labelledby", "aria-owns"], rewrite: idNames },
  // The older way to mark the target of a link.
  { attributes: ["a name"], rewrite: idNames },
  { attributes: ["href", "xlink:href"], rewrite: link },
  // Bootstrap 3 and 4, then 5. Other libraries use the same names for values of their own.
  { attributes: ["data-target", "data-parent", "data-container"], rewrite: likelySelector },
  { attributes: ["data-bs-target", "data-bs-parent", "data-bs-container"], rewrite: likelySelector },
  { attributes: ["data-custom-class", "data-bs-custom-class"], rewrite: classNames },
];

const rewriters: ReadonlyMap<string, Processor> = new Map(
  nameAttributes.flatMap(({ attributes, rewrite }) => attributes.map((name) => [name, rewrite] as const)),
);

const scriptProcessors: readonly (readonly [type: RegExp, processor: Processor])[] = [
  [javascriptType, jsStrings],
  [dataType, unchanged],
];

/** The processor for what stands between the tags of a `<script>` or `<style>` element. */
function bodyProcessor(tag: string, element: string): Processor {
  if (element.toLowerCase() === "style") return css;
  const type = scriptType.exec(tag)?.[1] ?? "";
  // Browsers ignore a script of any other type, so it's there for a library to read: a template.
  return scriptProcessors.find(([pattern]) => pattern.test(type))?.[1] ?? html;
}

/** Picks the processor for the value of an attribute, by its name in lower case and the quote around it, if any. */
type PickProcessor = (name: string, quote: string) => Processor;

const inTag =
  (element: string): PickProcessor =>
  (name) =>
    rewriters.get(`${element.toLowerCase()} ${name}`) ??
    rewriters.get(name) ??
    // An event handler, or perhaps a style: `fill="url(#gradient)"`.
    (name.startsWith("on") ? jsStrings : urlReferences);

/** In the template code of a tag, a value without quotes is a variable: `{% if x %}`, `<?php echo 'class="open"' ?>`. */
const inTagCode =
  (element: string): PickProcessor =>
  (name, quote) =>
    quote ? inTag(element)(name, quote) : unchanged;

/** In other template code, only `class` is sure to end up as an attribute: `{{ form.email(class="card") }}`. */
const inCode: PickProcessor = (name, quote) => (quote && name === "class" ? classNames : unchanged);

/**
 * Runs every inline script and style through the jsStrings and css processors, then replaces class names
 * and id references in the attributes of the remaining markup.
 */
const html: Processor = (file, classLibrary, idLibrary) => {
  // Masked so that the expressions for tags can't match inside them, e.g. `el.id = "foo"` in a script.
  const hidden = mask(file, hiddenMarkup, (_, tag, element, body = "", comment = "") =>
    tag !== undefined && element !== undefined
      ? html(tag, classLibrary, idLibrary) + bodyProcessor(tag, element)(body, classLibrary, idLibrary)
      : // A conditional comment holds markup for old browsers.
        `<!--${html(comment, classLibrary, idLibrary)}-->`,
  );
  // Masked so that a quote or a `>` in it doesn't end a value or a tag.
  const code = mask(hidden.text, templateCode);

  const rewriteAttributes = (text: string, pick: PickProcessor): string =>
    text.replace(tagAttribute, (_, name: string, assign: string, quote = "", quoted?: string, bare = "") => {
      const value = code.unmask(quoted ?? bare);
      return name + assign + quote + pick(name.toLowerCase(), quote)(value, classLibrary, idLibrary) + quote;
    });
  const rewriteTags = (text: string): string =>
    text.replace(startTag, (tag, element: string) =>
      code.unmask(rewriteAttributes(tag, inTag(element)), (part) => rewriteAttributes(part, inTagCode(element))),
    );
  // PHP between tags is a program, in which `class = 'x'` can be a query, but the tags in its strings are markup.
  const rewriteCode = (part: string): string =>
    part.startsWith("<?") || part.search(startTag) >= 0 ? rewriteTags(part) : rewriteAttributes(part, inCode);

  return hidden.unmask(code.unmask(rewriteTags(code.text), rewriteCode));
};

export default html;
