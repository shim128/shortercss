import type { Processor } from "../config.ts";
import {
  dataType,
  fragmentLink,
  hiddenMarkup,
  javascriptType,
  scriptType,
  startTag,
  tagAttribute,
} from "../utils/expressions.ts";
import { classNames, idNames } from "../utils/map-names.ts";
import { mask } from "../utils/mask.ts";
import css from "./css.ts";
import jsStrings from "./js-strings.ts";

const unchanged: Processor = (value) => value;

/** A link to an element of the same document, `#id`. */
const link: Processor = (value, _classLibrary, idLibrary) =>
  value.replace(fragmentLink, (_, id: string) => "#" + idLibrary.use(id));

interface NameAttributes {
  readonly attributes: readonly string[];
  /** Rewrites the value. */
  readonly rewrite: Processor;
}

const nameAttributes: readonly NameAttributes[] = [
  { attributes: ["class"], rewrite: classNames },
  { attributes: ["id", "for", "form", "list", "headers", "popovertarget", "commandfor"], rewrite: idNames },
  { attributes: ["aria-activedescendant", "aria-controls", "aria-describedby", "aria-details"], rewrite: idNames },
  { attributes: ["aria-errormessage", "aria-flowto", "aria-labelledby", "aria-owns"], rewrite: idNames },
  { attributes: ["href", "xlink:href"], rewrite: link },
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

/**
 * Runs every inline script and style through the jsStrings and css processors, then replaces class names
 * and id references in the attributes of the remaining markup.
 */
const html: Processor = (file, classLibrary, idLibrary) => {
  const rewriteAttributes = (tag: string): string =>
    tag.replace(
      tagAttribute,
      (_, name: string, assign: string, quote: string | undefined, quoted: string | undefined, bare: string) => {
        const rewrite = rewriters.get(name.toLowerCase()) ?? unchanged;
        return name + assign + (quote ?? "") + rewrite(quoted ?? bare, classLibrary, idLibrary) + (quote ?? "");
      },
    );

  // Masked so that the attribute pass can't match inside them, e.g. `el.id = "foo"` in a script.
  const { text, unmask } = mask(file, hiddenMarkup, ([body, tag, element, comment]) =>
    tag !== undefined && element !== undefined
      ? bodyProcessor(tag, element)(body, classLibrary, idLibrary)
      : // A conditional comment holds markup for old browsers.
        `<!--${html(comment ?? "", classLibrary, idLibrary)}-->`,
  );
  return unmask(text.replace(startTag, rewriteAttributes));
};

export default html;
