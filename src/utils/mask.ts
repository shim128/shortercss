// What a hidden part is replaced by: a number for the mask and one for the part, between NULs, which CSS and HTML don't
// contain. Matches "\x001:0\x00"; rejects "1:0".
// https://regex101.com/?flavor=javascript&regex=%5Cx00%5Cd%2B%3A%5Cd%2B%5Cx00&flags=&testString=1%3A0
export const placeholder: RegExp = new RegExp(String.raw`\x00\d+:\d+\x00`);

export interface Masked {
  /** The source with every hidden part replaced by a placeholder. */
  readonly text: string;
  /** Puts the hidden parts back, each through `rewrite` if it's given. */
  readonly unmask: (text: string, rewrite?: (part: string) => string) => string;
}

/** Rewrites a hidden part, given the groups of the pattern as well. */
type Transform = (part: string, ...groups: readonly (string | undefined)[]) => string;

let maskId = 0;

/**
 * Hides the parts of `source` that the global `pattern` matches behind placeholders, so that later replacements can't
 * touch them, e.g. strings and comments in CSS or script bodies in HTML. `transform` may rewrite each part before it is
 * put back.
 */
export function mask(source: string, pattern: RegExp, transform: Transform = (part) => part): Masked {
  // Unique per call, so that masks can be nested.
  const id = maskId++;
  const parts: string[] = [];
  const text = source.replace(
    pattern,
    (part, ...groups) => `\x00${id}:${parts.push(transform(part, ...groups)) - 1}\x00`,
  );
  // The placeholders of this mask, with the number of the part as group 1. Matches "\x001:0\x00" for mask 1, but not for 2.
  // https://regex101.com/?flavor=javascript&regex=%5Cx001%3A%28%5Cd%2B%29%5Cx00&flags=g&testString=1%3A0
  const own = new RegExp(String.raw`\x00${id}:(\d+)\x00`, "g");
  return {
    text,
    unmask: (masked, rewrite = (part) => part) =>
      masked.replace(own, (_, index: string) => rewrite(parts[Number(index)] ?? "")),
  };
}
