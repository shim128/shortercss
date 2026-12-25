import type { Processor } from "../config.ts";
import {
  dottedWords,
  listToken,
  notSelector,
  plainName,
  prefixedSelector,
  templateCode,
  urlIdReference,
} from "./expressions.ts";
import type { LibraryInstance } from "./library.ts";

/** Maps every token of a space-separated list that is a plain name; other tokens stay as they are. */
function mapNames(list: string, library: LibraryInstance): string {
  return list.replace(listToken, (token) => (plainName.test(token) ? library.use(token) : token));
}

// The kinds of value that hold names, whether they stand in a string or in an attribute.

/** A space-separated list of classes. */
export const classNames: Processor = (value, classLibrary) => mapNames(value, classLibrary);

/** A space-separated list of ids. */
export const idNames: Processor = (value, _classLibrary, idLibrary) => mapNames(value, idLibrary);

/** CSS with `url(#id)` references, e.g. `fill: url(#gradient)`. */
export const urlReferences: Processor = (value, _classLibrary, idLibrary) =>
  value.replace(urlIdReference, (_, url: string, name: string) => url + idLibrary.use(name));

/** A selector, e.g. `#main > .item`. */
export const selector: Processor = (value, classLibrary, idLibrary) =>
  value.replace(prefixedSelector, (token, sigil: string | undefined, name: string | undefined) =>
    sigil === undefined || name === undefined ? token : sigil + (sigil === "#" ? idLibrary : classLibrary).use(name),
  );

/**
 * A string that is probably a selector: jQuery shares `$` and names such as `find` with other code. Words with dots, like
 * `li.card` or `errors.missing`, only have those classes renamed that stylesheets or markup have already brought up.
 */
export const likelySelector: Processor = (value, classLibrary, idLibrary) => {
  if (notSelector.test(value.replaceAll(templateCode, ""))) return value;
  if (!dottedWords.test(value)) return selector(value, classLibrary, idLibrary);
  const [first, ...others] = value.split(".");
  return [first, ...others.map((name) => (classLibrary.has(name) ? classLibrary.use(name) : name))].join(".");
};
