import type { Processor } from "../config.ts";
import { classSelector, cssHiddenParts, idSelector } from "../utils/expressions.ts";
import { urlReferences } from "../utils/map-names.ts";
import { mask } from "../utils/mask.ts";

/**
 * Replaces class and id selectors with shortnames. Names are declared in the libraries without counting
 * a use, so that other file types can be reduced with them and unused ones can be removed. `url(#id)`
 * references count as uses of the id.
 */
const css: Processor = (file, classLibrary, idLibrary) => {
  const { text, unmask } = mask(file, cssHiddenParts);
  const reduced = text
    .replace(classSelector, (_, name: string) => "." + classLibrary.declare(name))
    .replace(idSelector, (_, name: string) => "#" + idLibrary.declare(name));
  return urlReferences(unmask(reduced), classLibrary, idLibrary);
};

export default css;
