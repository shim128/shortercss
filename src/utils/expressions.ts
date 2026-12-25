// Each expression links to regex101, pre-filled with the pattern and the examples from its comment.

// The parts of a stylesheet that {@link mask} hides before selectors are replaced, because they can hold anything:
// comments, strings, and the character after a backslash in a name. The backslash itself stays visible, so that a name
// with an escape doesn't look whole. In a string, a backslash can escape a line break, and a CRLF is one line break.
// Matches ":", "\".a{\"" and "/* .b{ */" in ".md\:flex{content:\".a{\"} /* .b{ */"; finds nothing in ".card > .item{x:y}".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3C%3D%5C%5C%29%5B%5E%5Cw%5Cs%5D%7C%5C%2F%5C%2A%5B%5Cs%5CS%5D%2A%3F%5C%2A%5C%2F%7C%22%28%3F%3A%5C%5C%28%3F%3A%5Cr%5Cn%7C%5B%5Cs%5CS%5D%29%7C%5B%5E%22%5C%5C%5Cn%5D%29%2A%22%7C%27%28%3F%3A%5C%5C%28%3F%3A%5Cr%5Cn%7C%5B%5Cs%5CS%5D%29%7C%5B%5E%27%5C%5C%5Cn%5D%29%2A%27&flags=g&testString=.md%5C%3Aflex%7Bcontent%3A%22.a%7B%22%7D%20%2F%2A%20.b%7B%20%2A%2F%0A.card%20%3E%20.item%7Bx%3Ay%7D
export const cssHiddenParts: RegExp =
  /(?<=\\)[^\w\s]|\/\*[\s\S]*?\*\/|"(?:\\(?:\r\n|[\s\S])|[^"\\\n])*"|'(?:\\(?:\r\n|[\s\S])|[^'\\\n])*'/g;

// A name ends where nothing can continue it. An escape (`.md\:flex`) or a non-ASCII character makes it part of a
// longer name that these expressions can't match whole, so such names are left alone rather than renamed in part.
// Forbidding `[\w-]` too keeps backtracking from matching a shorter name.
const nameEnd = String.raw`(?![\w\\-]|[^\x00-\x7F])`;

// A class in a selector of reduced CSS. The name is group 1.
// Matches ".a" and ".b" in "#m > .a:hover, .b"; rejects ".md\:flex" and ".5em".
// https://regex101.com/?flavor=javascript&regex=%5C.%28-%3F%5B_a-zA-Z%5D%5B%5Cw-%5D%2A%29%28%3F%21%5B%5Cw%5C%5C-%5D%7C%5B%5E%5Cx00-%5Cx7F%5D%29&flags=g&testString=%23m%20%3E%20.a%3Ahover%2C%20.b%0A.md%5C%3Aflex%20.5em
export const classToken: RegExp = new RegExp(String.raw`\.(-?[_a-zA-Z][\w-]*)` + nameEnd, "g");

// A selector is followed by `{` before any `;` or `}`, so declaration values (`url(a.png)`, `.5em`, `#fff`)
// never match, and it isn't part of an at-rule prelude (`@media (min-width: 40.5em)`, `@layer a.b`).
function stylesheetSelector(sigil: string): RegExp {
  return new RegExp(
    String.raw`(?<!@[^{};]*)` + sigil + String.raw`(-?[_a-zA-Z][\w-]*)` + nameEnd + String.raw`(?=[^{};]*\{)`,
    "g",
  );
}

/**
 * A selector name that can be shortened, as a whole token of a class or id-reference list.
 *
 * Should match: `selector`, `-selector`, `_selector`, `selector0`.
 * Shouldn't match: `3selector`, `:selector`, `md:flex`, `ab-привет`.
 */
export const plainName: RegExp = /^-?[_a-zA-Z][\w-]*$/;

/**
 * A whitespace-separated token of a class or id-reference list. Quotes around it aren't part of it, so that it also
 * works on an attribute value with its quotes, but quotes inside it are.
 */
export const listToken: RegExp = /[^\s"'](?:\S*[^\s"'])?/g;

/**
 * Class and id selectors defined in a stylesheet, minified or not, nested or not. The name is group 1.
 *
 * Should match: `.selector {`, `#selector{`, `a > .selector:hover,`, `:is(.selector) {`, `&.selector {`.
 * Shouldn't match: `color: #e6e6e6;`, `margin: 0 .5em}`, `url(img/bg.png)}`, `@media (min-width: 40.5em) {`.
 */
export const classSelector: RegExp = stylesheetSelector(String.raw`\.`);
export const idSelector: RegExp = stylesheetSelector("#");

/** An id reference in `url(#id)`, e.g. an SVG gradient or filter: `url(#` is group 1, the id group 2. */
export const urlIdReference: RegExp = new RegExp(String.raw`(url\(\s*["']?#)(-?[_a-zA-Z][\w-]*)` + nameEnd, "g");

/** The body of every `<script>` and `<style>` element, whatever its attributes. */
export const scriptBody: RegExp = /(?<=<script\b[^>]*>)[\s\S]*?(?=<\/script\s*>)/gi;
export const styleBody: RegExp = /(?<=<style\b[^>]*>)[\s\S]*?(?=<\/style\s*>)/gi;

/** An HTML start tag with attributes. Quoted attribute values may contain `>`. */
export const startTag: RegExp = /<[a-zA-Z][^\s/>]*\s(?:[^>"']|"[^"]*"|'[^']*')*>/g;

/**
 * An attribute inside a start tag, with or without spaces around `=`: the name is group 1, ` = ` group 2,
 * and the value, quoted or not, group 3.
 *
 * Should match: `class="selector selector"`, `id='selector'`, `for=selector`.
 * Shouldn't match: `disabled`, the `id` in `data-id="selector"`.
 */
export const tagAttribute: RegExp = /(?<=\s)([^\s"'<>/=]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'=<>`]+)/g;

/** A same-document link, `#id` with or without quotes: `"#` is group 1, the id group 2. */
export const fragmentLink: RegExp = /^(["']?#)(-?[_a-zA-Z][\w-]*)(?=["']?$)/;

// The JS expressions match up to the opening quote as `head` and the string contents as `value`.

/** An id passed to `.getElementById(` or assigned to `.id` or `.htmlFor`. */
export const idString: RegExp =
  /(?<head>(?<!dataset)\.(?:getElementById\s*\(|(?:id|htmlFor)\s*=)\s*(?<quote>["']))(?<value>(?:\\.|(?!\k<quote>)[^\\\n])*)(?=\k<quote>)/g;

/** Space-separated classes passed to `.getElementsByClassName(` or assigned to `.className` (`=` or `+=`). */
export const classString: RegExp =
  /(?<head>\.(?:getElementsByClassName\s*\(|className\s*\+?=)\s*(?<quote>["']))(?<value>(?:\\.|(?!\k<quote>)[^\\\n])*)(?=\k<quote>)/g;

/** The arguments of `.classList.add/remove/toggle/contains/replace(`, as `args`. */
export const classListCall: RegExp =
  /(?<head>\.classList\.(?:add|remove|toggle|contains|replace)\s*\()(?<args>[^()]*)/g;

/** A single- or double-quoted string literal: the quote is group 1, the contents group 2. */
export const stringLiteral: RegExp = /(["'])((?:\\.|(?!\1)[^\\\n])*)\1/g;

/** A selector string passed to `.querySelector(`, `.querySelectorAll(`, `.closest(` or `.matches(`. */
export const selectorString: RegExp =
  /(?<head>\.(?:querySelector(?:All)?|closest|matches)\s*\(\s*(?<quote>["']))(?<value>(?:\\.|(?!\k<quote>)[^\\\n])*)(?=\k<quote>)/g;

// A class or id in a selector string: the sigil is group 1, the name group 2. An attribute selector matches as a whole,
// without groups, so that it can be skipped.
// Matches "#main", ".card" and "[href$=\".pdf\"]"; rejects the escaped names ".md\\:flex" and ".foo\\.bar".
// https://regex101.com/?flavor=javascript&regex=%5C%5B%5B%5E%5C%5D%5D%2A%5C%5D%7C%28%3F%3C%21%5C%5C%29%28%5B.%23%5D%29%28-%3F%5B_a-zA-Z%5D%5B%5Cw-%5D%2A%29%28%3F%21%5B%5Cw%5C%5C-%5D%7C%5B%5E%5Cx00-%5Cx7F%5D%29&flags=g&testString=%23main%20%3E%20.card%5Bhref%24%3D%22.pdf%22%5D%0A.md%5C%5C%3Aflex%20.foo%5C%5C.bar
export const prefixedSelector: RegExp = new RegExp(
  String.raw`\[[^\]]*\]|(?<!\\)([.#])(-?[_a-zA-Z][\w-]*)` + nameEnd,
  "g",
);
