import type { Processor } from "../config.ts";
import { listToken, plainName, prefixedSelector } from "./expressions.ts";
import type { LibraryInstance } from "./library.ts";

/** Maps every token of a space-separated list that is a plain name; other tokens stay as they are. */
export function mapNames(list: string, library: LibraryInstance): string {
  return list.replace(listToken, (token) => (plainName.test(token) ? library.use(token) : token));
}

// The kinds of value that hold names, whether they stand in a string or in an attribute.

/** A space-separated list of classes. */
export const classNames: Processor = (value, classLibrary) => mapNames(value, classLibrary);

/** A space-separated list of ids. */
export const idNames: Processor = (value, _classLibrary, idLibrary) => mapNames(value, idLibrary);

/** A selector, e.g. `#main > .item`. */
export const selector: Processor = (value, classLibrary, idLibrary) =>
  value.replace(prefixedSelector, (token, sigil: string | undefined, name: string | undefined) =>
    sigil === undefined || name === undefined ? token : sigil + (sigil === "#" ? idLibrary : classLibrary).use(name),
  );
