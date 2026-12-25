// Every expression comes with examples and a link that opens them in regex101. test/expressions.test.ts keeps the links up
// to date with the expressions.

import { placeholder } from "./mask.ts";

// ---- Names and template code

const name = String.raw`-?[_a-zA-Z][\w-]*`;

// A name ends where nothing can continue it. An escape (`.md\:flex`), a non-ASCII character or template code
// (`.item-{{ n }}`) makes it part of a longer name that these expressions can't match whole, so such names are left alone
// rather than renamed in part. Forbidding `[\w-]` too keeps backtracking from matching a shorter name.
const nameEnd = String.raw`(?![\w\\-]|[^\x00-\x7F]|\{\{(?!%)|\{%|<[?%])`;

// A name that can be shortened, as a whole token of a list of classes or ids.
// Matches "card", "-card" and "_card2"; rejects "2card", "md:flex" and "ab-привет".
// https://regex101.com/?flavor=javascript&regex=%5E-%3F%5B_a-zA-Z%5D%5B%5Cw-%5D%2A%24&flags=&testString=card%0A-card%0A_card2%0A2card%0Amd%3Aflex%0Aab-%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82
export const plainName: RegExp = /^-?[_a-zA-Z][\w-]*$/;

// Code of the common template languages. Matches "{% if x %}", "{{ x }}", "{$x}", "<%= x %>" and "<?php x ?>"; rejects
// "{ x: 1 }" and "<p>".
// https://regex101.com/?flavor=javascript&regex=%5C%7B%25%5B%5Cs%5CS%5D%2A%3F%25%5C%7D%7C%5C%7B%5C%7B%5B%5Cs%5CS%5D%2A%3F%5C%7D%7B2%2C%7D%7C%5C%7B%5C%2F%3F%5Ba-z%24%5D%5B%5E%7B%7D%5D%2A%5C%7D%7C%3C%25%5B%5Cs%5CS%5D%2A%3F%25%3E%7C%3C%5C%3F%5B%5Cs%5CS%5D%2A%3F%5C%3F%3E&flags=g&testString=%7B%25%20if%20x%20%25%7D%0A%7B%7B%20x%20%7D%7D%0A%7B%24x%7D%0A%3C%25%3D%20x%20%25%3E%0A%3C%3Fphp%20x%20%3F%3E%0A%7B%20x%3A%201%20%7D%0A%3Cp%3E
export const templateCode: RegExp = new RegExp(
  [
    String.raw`\{%[\s\S]*?%\}`, // Jinja, Twig, Liquid
    String.raw`\{\{[\s\S]*?\}{2,}`, // the same, and Handlebars, Mustache, Go
    String.raw`\{\/?[a-z$][^{}]*\}`, // Smarty
    String.raw`<%[\s\S]*?%>`, // EJS, ERB, JSP
    String.raw`<\?[\s\S]*?\?>`, // PHP
  ].join("|"),
  "g",
);

// Template code that prints nothing itself, so that a name next to it is whole: `{% if x %}open{% endif %}`. Other code
// continues the name: `item-{{ n }}`. Matches "{% if x %}", "{{#if x}}", "{/if}", "<% } %>" and "<?php endif ?>"; rejects
// "{{ x }}", "{$x}", "<%= x %>" and "<?php echo x ?>".
// https://regex101.com/?flavor=javascript&regex=%5C%7B%25%5B%5Cs%5CS%5D%2A%3F%25%5C%7D%7C%5C%7B%5C%7B%5B-~%5Cs%5D%2A%28%3F%3A%5B%23%2F%5E%21%5D%7C%28%3F%3Aelse%7Cend%7Cif%7Crange%7Cwith%29%5Cb%29%5B%5Cs%5CS%5D%2A%3F%5C%7D%7B2%2C%7D%7C%5C%7B%5C%2F%3F%28%3F%3Aif%7Celseif%7Celse%7Cforeach%7Cfor%7Csection%7Cwhile%29%5Cb%5B%5E%7B%7D%5D%2A%5C%7D%7C%3C%25%28%3F%21%5B%3D-%5D%29%5B%5Cs%5CS%5D%2A%3F%25%3E%7C%3C%5C%3F%28%3F%21%3D%7Cphp%5Cs%2B%28%3F%3Aecho%7Cprint%29%5Cb%29%5B%5Cs%5CS%5D%2A%3F%5C%3F%3E&flags=&testString=%7B%25%20if%20x%20%25%7D%0A%7B%7B%23if%20x%7D%7D%0A%7B%2Fif%7D%0A%3C%25%20%7D%20%25%3E%0A%3C%3Fphp%20endif%20%3F%3E%0A%7B%7B%20x%20%7D%7D%0A%7B%24x%7D%0A%3C%25%3D%20x%20%25%3E%0A%3C%3Fphp%20echo%20x%20%3F%3E
export const controlCode: RegExp = new RegExp(
  [
    String.raw`\{%[\s\S]*?%\}`,
    String.raw`\{\{[-~\s]*(?:[#/^!]|(?:else|end|if|range|with)\b)[\s\S]*?\}{2,}`,
    String.raw`\{\/?(?:if|elseif|else|foreach|for|section|while)\b[^{}]*\}`,
    String.raw`<%(?![=-])[\s\S]*?%>`,
    String.raw`<\?(?!=|php\s+(?:echo|print)\b)[\s\S]*?\?>`,
  ].join("|"),
);

// A token of a list of classes or ids. Template code that prints something belongs to the name it touches.
// Matches "card", "{% if x %}", "open", "{% endif %}" and "item-{{ n }}" in "card {% if x %}open{% endif %} item-{{ n }}";
// finds nothing in " ".
// https://regex101.com/?flavor=javascript&regex=%5C%7B%25%5B%5Cs%5CS%5D%2A%3F%25%5C%7D%7C%5C%7B%5C%7B%5B-~%5Cs%5D%2A%28%3F%3A%5B%23%2F%5E%21%5D%7C%28%3F%3Aelse%7Cend%7Cif%7Crange%7Cwith%29%5Cb%29%5B%5Cs%5CS%5D%2A%3F%5C%7D%7B2%2C%7D%7C%5C%7B%5C%2F%3F%28%3F%3Aif%7Celseif%7Celse%7Cforeach%7Cfor%7Csection%7Cwhile%29%5Cb%5B%5E%7B%7D%5D%2A%5C%7D%7C%3C%25%28%3F%21%5B%3D-%5D%29%5B%5Cs%5CS%5D%2A%3F%25%3E%7C%3C%5C%3F%28%3F%21%3D%7Cphp%5Cs%2B%28%3F%3Aecho%7Cprint%29%5Cb%29%5B%5Cs%5CS%5D%2A%3F%5C%3F%3E%7C%28%3F%3A%28%3F%21%5C%7B%25%5B%5Cs%5CS%5D%2A%3F%25%5C%7D%7C%5C%7B%5C%7B%5B-~%5Cs%5D%2A%28%3F%3A%5B%23%2F%5E%21%5D%7C%28%3F%3Aelse%7Cend%7Cif%7Crange%7Cwith%29%5Cb%29%5B%5Cs%5CS%5D%2A%3F%5C%7D%7B2%2C%7D%7C%5C%7B%5C%2F%3F%28%3F%3Aif%7Celseif%7Celse%7Cforeach%7Cfor%7Csection%7Cwhile%29%5Cb%5B%5E%7B%7D%5D%2A%5C%7D%7C%3C%25%28%3F%21%5B%3D-%5D%29%5B%5Cs%5CS%5D%2A%3F%25%3E%7C%3C%5C%3F%28%3F%21%3D%7Cphp%5Cs%2B%28%3F%3Aecho%7Cprint%29%5Cb%29%5B%5Cs%5CS%5D%2A%3F%5C%3F%3E%29%28%3F%3A%5C%7B%25%5B%5Cs%5CS%5D%2A%3F%25%5C%7D%7C%5C%7B%5C%7B%5B%5Cs%5CS%5D%2A%3F%5C%7D%7B2%2C%7D%7C%5C%7B%5C%2F%3F%5Ba-z%24%5D%5B%5E%7B%7D%5D%2A%5C%7D%7C%3C%25%5B%5Cs%5CS%5D%2A%3F%25%3E%7C%3C%5C%3F%5B%5Cs%5CS%5D%2A%3F%5C%3F%3E%7C%5CS%29%29%2B&flags=g&testString=card%20%7B%25%20if%20x%20%25%7Dopen%7B%25%20endif%20%25%7D%20item-%7B%7B%20n%20%7D%7D%0A%20
export const listToken: RegExp = new RegExp(
  String.raw`${controlCode.source}|(?:(?!${controlCode.source})(?:${templateCode.source}|\S))+`,
  "g",
);

// ---- Selectors, in stylesheets, scripts and attributes

// The parts of a stylesheet that are hidden before selectors are replaced, because they can hold anything.
// Matches ":", "'.a{'" and "/* .b{ */" in ".md\:flex{content:'.a{'} /* .b{ */"; finds nothing in ".card > .item{x:y}".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3C%3D%5C%5C%29%5B%5E%5Cw%5Cs%5D%7C%5C%2F%5C%2A%5B%5Cs%5CS%5D%2A%3F%5C%2A%5C%2F%7C%22%28%3F%3A%5C%5C%28%3F%3A%5Cr%5Cn%7C%5B%5Cs%5CS%5D%29%7C%5B%5E%22%5C%5C%5Cn%5D%29%2A%22%7C%27%28%3F%3A%5C%5C%28%3F%3A%5Cr%5Cn%7C%5B%5Cs%5CS%5D%29%7C%5B%5E%27%5C%5C%5Cn%5D%29%2A%27&flags=g&testString=.md%5C%3Aflex%7Bcontent%3A%27.a%7B%27%7D%20%2F%2A%20.b%7B%20%2A%2F%0A.card%20%3E%20.item%7Bx%3Ay%7D
export const cssHiddenParts: RegExp = new RegExp(
  [
    // An escaped character of a name. The backslash stays visible, so that the name doesn't look whole.
    String.raw`(?<=\\)[^\w\s]`,
    // A comment.
    String.raw`\/\*[\s\S]*?\*\/`,
    // A string. A backslash in it can escape a line break, and a CRLF is one line break.
    String.raw`"(?:\\(?:\r\n|[\s\S])|[^"\\\n])*"`,
    String.raw`'(?:\\(?:\r\n|[\s\S])|[^'\\\n])*'`,
  ].join("|"),
  "g",
);

// A selector is followed by `{` before any `;` or `}`, so declaration values (`url(a.png)`, `.5em`, `#fff`)
// never match, and it isn't part of an at-rule prelude (`@media (min-width: 40.5em)`, `@layer a.b`).
const inSelector = (selector: string): string => String.raw`(?<!@[^{};]*)${selector}(?=[^{};]*\{)`;

// A class that a stylesheet, minified or not, defines a rule for. The name is group 1.
// Matches ".card" and ".open" in ".card > p:is(.open) {"; rejects ".png" and ".5em" in "p{margin:.5em url(a.png)}" and
// ".base" in "@layer ui.base {".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3C%21%40%5B%5E%7B%7D%3B%5D%2A%29%5C.%28-%3F%5B_a-zA-Z%5D%5B%5Cw-%5D%2A%29%28%3F%21%5B%5Cw%5C%5C-%5D%7C%5B%5E%5Cx00-%5Cx7F%5D%7C%5C%7B%5C%7B%28%3F%21%25%29%7C%5C%7B%25%7C%3C%5B%3F%25%5D%29%28%3F%3D%5B%5E%7B%7D%3B%5D%2A%5C%7B%29&flags=g&testString=.card%20%3E%20p%3Ais%28.open%29%20%7B%0Ap%7Bmargin%3A.5em%20url%28a.png%29%7D%0A%40layer%20ui.base%20%7B
export const classSelector: RegExp = new RegExp(inSelector(String.raw`\.(${name})${nameEnd}`), "g");

// The same for an id. Matches "#main" in "#main > p {"; rejects "#fff" in "p{color:#fff}".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3C%21%40%5B%5E%7B%7D%3B%5D%2A%29%23%28-%3F%5B_a-zA-Z%5D%5B%5Cw-%5D%2A%29%28%3F%21%5B%5Cw%5C%5C-%5D%7C%5B%5E%5Cx00-%5Cx7F%5D%7C%5C%7B%5C%7B%28%3F%21%25%29%7C%5C%7B%25%7C%3C%5B%3F%25%5D%29%28%3F%3D%5B%5E%7B%7D%3B%5D%2A%5C%7B%29&flags=g&testString=%23main%20%3E%20p%20%7B%0Ap%7Bcolor%3A%23fff%7D
export const idSelector: RegExp = new RegExp(inSelector(`#(${name})${nameEnd}`), "g");

// A reference to an id in CSS, where an attribute can have the quotes escaped. `url(#` is group 1, the id group 2.
// Matches "url(#main)" and "url(&quot;#main&quot;)"; rejects "url(page.svg#main)".
// https://regex101.com/?flavor=javascript&regex=%28url%5C%28%5Cs%2A%28%3F%3A%5B%22%27%5D%7C%26quot%3B%7C%26%2339%3B%29%3F%23%29%28-%3F%5B_a-zA-Z%5D%5B%5Cw-%5D%2A%29%28%3F%21%5B%5Cw%5C%5C-%5D%7C%5B%5E%5Cx00-%5Cx7F%5D%7C%5C%7B%5C%7B%28%3F%21%25%29%7C%5C%7B%25%7C%3C%5B%3F%25%5D%29&flags=g&testString=url%28%23main%29%0Aurl%28%26quot%3B%23main%26quot%3B%29%0Aurl%28page.svg%23main%29
export const urlIdReference: RegExp = new RegExp(String.raw`(url\(\s*(?:["']|&quot;|&#39;)?#)(${name})${nameEnd}`, "g");

// A class or id in a selector of its own: the sigil is group 1, the name group 2. An attribute selector and template code
// match as a whole, without groups, so that they can be skipped.
// Matches "#main", ".card" and "[href$='.pdf']" in "#main > .card[href$='.pdf']"; rejects the escaped names
// ".md\\:flex" and ".foo\\.bar", and ".item-{$n}", which isn't whole.
// https://regex101.com/?flavor=javascript&regex=%5C%7B%25%5B%5Cs%5CS%5D%2A%3F%25%5C%7D%7C%5C%7B%5C%7B%5B%5Cs%5CS%5D%2A%3F%5C%7D%7B2%2C%7D%7C%5C%7B%5C%2F%3F%5Ba-z%24%5D%5B%5E%7B%7D%5D%2A%5C%7D%7C%3C%25%5B%5Cs%5CS%5D%2A%3F%25%3E%7C%3C%5C%3F%5B%5Cs%5CS%5D%2A%3F%5C%3F%3E%7C%5C%5B%5B%5E%5C%5D%5D%2A%5C%5D%7C%28%3F%3C%21%5C%5C%29%28%5B.%23%5D%29%28-%3F%5B_a-zA-Z%5D%5B%5Cw-%5D%2A%29%28%3F%21%5B%5Cw%5C%5C-%5D%7C%5B%5E%5Cx00-%5Cx7F%5D%7C%5C%7B%5C%7B%28%3F%21%25%29%7C%5C%7B%25%7C%3C%5B%3F%25%5D%29%28%3F%21%5C%7B%29&flags=g&testString=%23main%20%3E%20.card%5Bhref%24%3D%27.pdf%27%5D%0A.md%5C%5C%3Aflex%20.foo%5C%5C.bar%20.item-%7B%24n%7D
export const prefixedSelector: RegExp = new RegExp(
  String.raw`${templateCode.source}|\[[^\]]*\]|(?<!\\)([.#])(${name})${nameEnd}(?!\{)`,
  "g",
);

// Markup or a path, which can't be a selector. In an attribute selector, both can stand.
// Matches "<" of "<li class='card'>" and "/" of "/api/cards.json"; finds nothing in ".card" and "a[href='/home']".
// https://regex101.com/?flavor=javascript&regex=%5E%5B%5E%5B%5D%2A%5B%3C%2F%5D&flags=&testString=%3Cli%20class%3D%27card%27%3E%0A%2Fapi%2Fcards.json%0A.card%0Aa%5Bhref%3D%27%2Fhome%27%5D
export const notSelector: RegExp = /^[^[]*[</]/;

// Words with dots between them: a selector, or just as well a key or a file name.
// Matches "li.card" and "errors.missing"; rejects ".card" and "ul .card".
// https://regex101.com/?flavor=javascript&regex=%5E%5B%5Cw-%5D%2B%28%3F%3A%5C.%5B%5Cw-%5D%2B%29%2B%24&flags=&testString=li.card%0Aerrors.missing%0A.card%0Aul%20.card
export const dottedWords: RegExp = /^[\w-]+(?:\.[\w-]+)+$/;

// ---- Reduced stylesheets, with the hidden parts replaced by placeholders

// A rule without nested rules: the prelude is group 1, the declarations group 2.
// Matches ".a, .b{x:y}" → (".a, .b", "x:y") in "@media print{.a, .b{x:y}}"; finds nothing in "@import url(a.css);".
// https://regex101.com/?flavor=javascript&regex=%28%5B%5E%7B%7D%3B%5D%2B%29%5C%7B%28%5B%5E%7B%7D%5D%2A%29%5C%7D&flags=g&testString=%40media%20print%7B.a%2C%20.b%7Bx%3Ay%7D%7D%0A%40import%20url%28a.css%29%3B
export const leafRule: RegExp = /([^{};]+)\{([^{}]*)\}/g;

// Whitespace and hidden comments before a prelude's first selector. Matches " " of " .a"; matches nothing of ".a".
// https://regex101.com/?flavor=javascript&regex=%5E%28%3F%3A%5Cs%7C%5Cx00%5Cd%2B%3A%5Cd%2B%5Cx00%29%2A&flags=&testString=%20.a%0A.a
export const leadingTrivia: RegExp = new RegExp(String.raw`^(?:\s|${placeholder.source})*`);

// The arguments of a functional pseudo-class that has no other one inside.
// Matches "(.c)" in ".a:not(.b, :is(.c))"; finds nothing in ".a:hover".
// https://regex101.com/?flavor=javascript&regex=%5C%28%5B%5E%28%29%5D%2A%5C%29&flags=g&testString=.a%3Anot%28.b%2C%20%3Ais%28.c%29%29%0A.a%3Ahover
export const innermostArguments: RegExp = /\([^()]*\)/g;

// The first comma of a selector list with the whitespace after it. Matches ", " in ".a, .b"; finds nothing in ".a .b".
// https://regex101.com/?flavor=javascript&regex=%2C%5Cs%2A&flags=&testString=.a%2C%20.b%0A.a%20.b
export const firstComma: RegExp = /,\s*/;

// A class in a selector. The name is group 1.
// Matches ".a" and ".b" in "#m > .a:hover, .b"; rejects ".md\:flex" and ".5em".
// https://regex101.com/?flavor=javascript&regex=%5C.%28-%3F%5B_a-zA-Z%5D%5B%5Cw-%5D%2A%29%28%3F%21%5B%5Cw%5C%5C-%5D%7C%5B%5E%5Cx00-%5Cx7F%5D%7C%5C%7B%5C%7B%28%3F%21%25%29%7C%5C%7B%25%7C%3C%5B%3F%25%5D%29&flags=g&testString=%23m%20%3E%20.a%3Ahover%2C%20.b%0A.md%5C%3Aflex%20.5em
export const classToken: RegExp = new RegExp(String.raw`\.(${name})${nameEnd}`, "g");

// ---- Markup

// The parts of a document that aren't markup: a `<script>` or `<style>` element without its end tag, with the start tag,
// the name and the body as groups 1 to 3, and a comment, with its text as group 4. A tag that a comment mentions starts
// no element. Matches "<script async>f()" and "<!-- a <script> -->"; finds nothing in "<p>f()</p>".
// https://regex101.com/?flavor=javascript&regex=%28%3C%28script%7Cstyle%29%5Cb%28%3F%3A%5B%5E%3E%22%27%5D%7C%22%5B%5E%22%5D%2A%22%7C%27%5B%5E%27%5D%2A%27%29%2A%3E%29%28%5B%5Cs%5CS%5D%2A%3F%29%28%3F%3D%3C%5C%2F%5C2%5Cs%2A%3E%29%7C%3C%21--%28%5B%5Cs%5CS%5D%2A%3F%29--%3E&flags=gi&testString=%3Cscript%20async%3Ef%28%29%3C%2Fscript%3E%0A%3C%21--%20a%20%3Cscript%3E%20--%3E%0A%3Cp%3Ef%28%29%3C%2Fp%3E
export const hiddenMarkup: RegExp =
  /(<(script|style)\b(?:[^>"']|"[^"]*"|'[^']*')*>)([\s\S]*?)(?=<\/\2\s*>)|<!--([\s\S]*?)-->/gi;

// The type in the start tag of a script, as group 1. Matches "type='module'" → "module"; finds nothing in "<script async>".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3C%3D%5B%5Cs%22%27%5D%29type%5Cs%2A%3D%5Cs%2A%5B%22%27%5D%3F%28%5B%5E%5Cs%22%27%3E%5D%2A%29&flags=i&testString=%3Cscript%20type%3D%27module%27%3E%0A%3Cscript%20async%3E
export const scriptType: RegExp = /(?<=[\s"'])type\s*=\s*["']?([^\s"'>]*)/i;

// The types of script that hold JavaScript. Matches "", "module", "text/javascript" and "text/babel"; rejects
// "text/template" and "application/json".
// https://regex101.com/?flavor=javascript&regex=%5E%28%3F%3Amodule%7C%28%3F%3Atext%7Capplication%29%5C%2F%28%3F%3Ax-%29%3F%28%3F%3Ajava%7Cecma%7Cj%7Clive%29script%5B%5Cd.%5D%2A%7Ctext%5C%2F%28%3F%3Ababel%7Cjsx%29%29%3F%24&flags=i&testString=%0Amodule%0Atext%2Fjavascript%0Atext%2Fbabel%0Atext%2Ftemplate%0Aapplication%2Fjson
export const javascriptType: RegExp = new RegExp(
  `^(?:${[
    "module",
    // The MIME types that browsers run.
    String.raw`(?:text|application)\/(?:x-)?(?:java|ecma|j|live)script[\d.]*`,
    // The ones that a script on the page compiles.
    String.raw`text\/(?:babel|jsx)`,
  ].join("|")})?$`,
  "i",
);

// The types of script that hold data. Matches "application/ld+json" and "importmap"; rejects "text/template".
// https://regex101.com/?flavor=javascript&regex=json%24%7C%5E%28%3F%3Aimportmap%7Cspeculationrules%29%24&flags=i&testString=application%2Fld%2Bjson%0Aimportmap%0Atext%2Ftemplate
export const dataType: RegExp = /json$|^(?:importmap|speculationrules)$/i;

// A start tag, with its name as group 1. A quoted value can contain `>`. Matches "<p title='a > b'>" and "<br>"; rejects
// "</p>" and "a < b".
// https://regex101.com/?flavor=javascript&regex=%3C%28%5Ba-zA-Z%5D%5B%5Cw%3A-%5D%2A%29%28%3F%3A%5B%5E%3E%22%27%5D%7C%22%5B%5E%22%5D%2A%22%7C%27%5B%5E%27%5D%2A%27%29%2A%3E&flags=g&testString=%3Cp%20title%3D%27a%20%3E%20b%27%3Etext%3C%2Fp%3E%0A%3Cbr%3E%0Aa%20%3C%20b
export const startTag: RegExp = /<([a-zA-Z][\w:-]*)(?:[^>"']|"[^"]*"|'[^']*')*>/g;

// An attribute in a start tag: its name, the `=` with the spaces around it, and either the quote and the value between
// the quotes, or the value without quotes. It can directly follow a quote or hidden template code, which ends in NUL, and
// in template code, where it can be an argument, also a parenthesis or a comma.
// Matches "class='card open'" → ("class", "=", "'", "card open") and "for=main" → ("for", "=", , , "main"); rejects
// "disabled" and the "id" of "data-id='7'".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3C%3D%5B%5Cs%22%27%28%2C%5Cx00%5D%29%28%5B%5E%5Cs%22%27%3C%3E%2F%3D%28%2C%5Cx00%5D%2B%29%28%5Cs%2A%3D%5Cs%2A%29%28%3F%3A%28%5B%22%27%5D%29%28%28%3F%3A%28%3F%21%5C3%29%5B%5Cs%5CS%5D%29%2A%29%5C3%7C%28%5B%5E%5Cs%22%27%3D%3C%3E%5C%60%5D%2B%29%29&flags=g&testString=%3Cinput%20class%3D%27card%20open%27%20for%3Dmain%20disabled%20data-id%3D%277%27%3E
export const tagAttribute: RegExp = new RegExp(
  String.raw`(?<=[\s"'(,\x00])([^\s"'<>/=(,\x00]+)(\s*=\s*)(?:(["'])((?:(?!\3)[\s\S])*)\3|([^\s"'=<>\`]+))`,
  "g",
);

// A link to an element of the same document. The id is group 1. Matches "#main"; rejects "#" and "page.html#main".
// https://regex101.com/?flavor=javascript&regex=%5E%23%28-%3F%5B_a-zA-Z%5D%5B%5Cw-%5D%2A%29%24&flags=&testString=%23main%0A%23%0Apage.html%23main
export const fragmentLink: RegExp = /^#(-?[_a-zA-Z][\w-]*)$/;

// ---- JavaScript

// A string, or a template literal in which nothing is computed. The first and the last character are its quotes.
// Matches "'card'" and "`card active`"; rejects "`card ${size}`".
// https://regex101.com/?flavor=javascript&regex=%22%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5B%5E%22%5C%5C%5Cn%5D%29%2A%22%7C%27%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5B%5E%27%5C%5C%5Cn%5D%29%2A%27%7C%60%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%28%3F%21%5C%24%5C%7B%29%5B%5E%5C%5C%60%5D%29%2A%60&flags=&testString=%27card%27%0A%60card%20active%60%0A%60card%20%24%7Bsize%7D%60
export const stringLiteral: RegExp = /"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|`(?:\\[\s\S]|(?!\$\{)[^\\`])*`/;

// Whether something is added after a string, as the group "after". Transpilers write a template literal with `.concat(`.
const after = String.raw`(?=(?<after>\s*(?:\+|\.concat\())?)`;

// The start of a string that something computed is added before: a name there isn't whole until the next one starts.
// Matches "-title" of "-title .card"; matches nothing of " .card".
// https://regex101.com/?flavor=javascript&regex=%5E%5B%5E%5Cs.%23%5D%2A&flags=&testString=-title%20.card%0A%20.card
export const joinedStart: RegExp = /^[^\s.#]*/;

// The end of a string that something computed is added after, if the name there is clearly a prefix.
// Matches "#item-" of ".card #item-"; finds nothing in ".card" and ".card ".
// https://regex101.com/?flavor=javascript&regex=%5B.%23%5D%3F%5B%5Cw-%5D%2A%5B-_%5D%24&flags=&testString=.card%20%23item-%0A.card%0A.card%20
export const joinedEnd: RegExp = /[.#]?[\w-]*[-_]$/;

// A string assigned to `.id` or `.htmlFor`, as group 2. Group 1 is what comes before it, and group 3 a `+` or `.concat(`
// after it. Matches "el.id = 'main'"; rejects "el.dataset.id = 'main'" and "el.id === 'main'".
// https://regex101.com/?flavor=javascript&regex=%28%28%3F%3C%21dataset%29%5C.%28%3F%3Aid%7ChtmlFor%29%5Cs%2A%3D%5Cs%2A%29%28%22%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5B%5E%22%5C%5C%5Cn%5D%29%2A%22%7C%27%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5B%5E%27%5C%5C%5Cn%5D%29%2A%27%7C%60%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%28%3F%21%5C%24%5C%7B%29%5B%5E%5C%5C%60%5D%29%2A%60%29%28%3F%3D%28%3F%3Cafter%3E%5Cs%2A%28%3F%3A%5C%2B%7C%5C.concat%5C%28%29%29%3F%29&flags=g&testString=el.id%20%3D%20%27main%27%0Ael.dataset.id%20%3D%20%27main%27%0Ael.id%20%3D%3D%3D%20%27main%27
export const idAssignment: RegExp = new RegExp(
  String.raw`((?<!dataset)\.(?:id|htmlFor)\s*=\s*)(${stringLiteral.source})${after}`,
  "g",
);

// The same for a string assigned to `.className`, or added to it.
// Matches "el.className += ' card'"; rejects "el.className === 'card'".
// https://regex101.com/?flavor=javascript&regex=%28%5C.className%5Cs%2A%5C%2B%3F%3D%5Cs%2A%29%28%22%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5B%5E%22%5C%5C%5Cn%5D%29%2A%22%7C%27%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5B%5E%27%5C%5C%5Cn%5D%29%2A%27%7C%60%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%28%3F%21%5C%24%5C%7B%29%5B%5E%5C%5C%60%5D%29%2A%60%29%28%3F%3D%28%3F%3Cafter%3E%5Cs%2A%28%3F%3A%5C%2B%7C%5C.concat%5C%28%29%29%3F%29&flags=g&testString=el.className%20%2B%3D%20%27%20card%27%0Ael.className%20%3D%3D%3D%20%27card%27
export const classAssignment: RegExp = new RegExp(
  String.raw`(\.className\s*\+?=\s*)(${stringLiteral.source})${after}`,
  "g",
);

// The start of a call, up to its opening parenthesis: a method with what it is called on, or a function.
// Matches ".classList?.add(" → (".classList?.", "add") and "$(" → ("", "$"); rejects "el.className = 'card'".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3Cowner%3E%5C.%5Cs%2A%28%3F%3AclassList%5Cs%2A%5C%3F%3F%5C.%5Cs%2A%29%3F%7C%28%3F%3C%21%5B%5Cw%24.%5D%29%29%28%3F%3Cmethod%3E%5B%5Cw%24%5D%2B%29%5Cs%2A%28%3F%3A%5C%3F%5C.%5Cs%2A%29%3F%5C%28&flags=g&testString=el.classList%3F.add%28%27card%27%29%0A%24%28%27.card%27%29%0Ael.className%20%3D%20%27card%27
export const call: RegExp = /(?<owner>\.\s*(?:classList\s*\??\.\s*)?|(?<![\w$.]))(?<method>[\w$]+)\s*(?:\?\.\s*)?\(/g;

// A comment. Matches "/* don't */"; finds nothing in "'a' + 'b'".
// https://regex101.com/?flavor=javascript&regex=%5C%2F%5C%2A%5B%5Cs%5CS%5D%2A%3F%5C%2A%5C%2F%7C%5C%2F%5C%2F%5B%5E%5Cn%5D%2A&flags=&testString=%2F%2A%20don%27t%20%2A%2F%0A%27a%27%20%2B%20%27b%27
export const comment: RegExp = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/;

// A regular expression, which can contain quotes. Only looked for where a division can't stand.
// Matches "/'/" in "x.replace(/'/g, '')"; rejects "a / b / c".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3C%3D%5B%28%2C%3D%3A%5B%21%26%7C%3F%2B%3E%5D%5Cs%2A%29%5C%2F%28%3F%21%5B%2A%2F%5D%29%28%3F%3A%5C%5C.%7C%5C%5B%28%3F%3A%5C%5C.%7C%5B%5E%5C%5D%5C%5C%5Cn%5D%29%2A%5C%5D%7C%5B%5E%2F%5C%5C%5B%5Cn%5D%29%2B%5C%2F&flags=&testString=x.replace%28%2F%27%2Fg%2C%20%27%27%29%0Aa%20%2F%20b%20%2F%20c
export const regexLiteral: RegExp = /(?<=[(,=:[!&|?+>]\s*)\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\//;

// A template literal with computed parts, which can contain strings and braces of their own.
// Matches "`card ${on ? `open` : ''}`"; rejects "'card'".
// https://regex101.com/?flavor=javascript&regex=%60%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5C%24%5C%7B%28%3F%3A%5B%5E%7B%7D%60%5D%7C%5C%7B%5B%5E%7B%7D%5D%2A%5C%7D%7C%60%5B%5E%60%5D%2A%60%29%2A%5C%7D%7C%28%3F%21%5C%24%5C%7B%29%5B%5E%5C%5C%60%5D%29%2A%60&flags=&testString=%60card%20%24%7Bon%20%3F%20%60open%60%20%3A%20%27%27%7D%60%0A%27card%27
export const templateLiteral: RegExp = /`(?:\\[\s\S]|\$\{(?:[^{}`]|\{[^{}]*\}|`[^`]*`)*\}|(?!\$\{)[^\\`])*`/;

// What matters among the arguments of a call. A string that can hold names is "name", with "before" and "after" if
// something is added to it there. One that is compared or assigned can't hold names, and matches without a group, like
// comments, so that it is stepped over as a whole. "lookup" opens an index or another call, and "mark" is any other
// bracket or separator.
// Matches "'card'" as "name" and "[" as "lookup" in ".add('card', mode === 'dark' ? styles['day'] : '')", but "'dark'"
// without a group; finds nothing in "a + b".
// https://regex101.com/?flavor=javascript&regex=%5C%2F%5C%2A%5B%5Cs%5CS%5D%2A%3F%5C%2A%5C%2F%7C%5C%2F%5C%2F%5B%5E%5Cn%5D%2A%7C%28%3F%3C%3D%5B%28%2C%3D%3A%5B%21%26%7C%3F%2B%3E%5D%5Cs%2A%29%5C%2F%28%3F%21%5B%2A%2F%5D%29%28%3F%3A%5C%5C.%7C%5C%5B%28%3F%3A%5C%5C.%7C%5B%5E%5C%5D%5C%5C%5Cn%5D%29%2A%5C%5D%7C%5B%5E%2F%5C%5C%5B%5Cn%5D%29%2B%5C%2F%7C%28%3F%3Cbefore%3E%5C%2B%5Cs%2A%29%3F%28%3F%3C%21%3D%5Cs%2A%29%28%3F%3Cname%3E%22%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5B%5E%22%5C%5C%5Cn%5D%29%2A%22%7C%27%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5B%5E%27%5C%5C%5Cn%5D%29%2A%27%7C%60%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%28%3F%21%5C%24%5C%7B%29%5B%5E%5C%5C%60%5D%29%2A%60%29%28%3F%21%5Cs%2A%5B%3D%21%5D%3D%29%28%3F%3D%28%3F%3Cafter%3E%5Cs%2A%28%3F%3A%5C%2B%7C%5C.concat%5C%28%29%29%3F%29%7C%22%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5B%5E%22%5C%5C%5Cn%5D%29%2A%22%7C%27%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5B%5E%27%5C%5C%5Cn%5D%29%2A%27%7C%60%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%28%3F%21%5C%24%5C%7B%29%5B%5E%5C%5C%60%5D%29%2A%60%7C%60%28%3F%3A%5C%5C%5B%5Cs%5CS%5D%7C%5C%24%5C%7B%28%3F%3A%5B%5E%7B%7D%60%5D%7C%5C%7B%5B%5E%7B%7D%5D%2A%5C%7D%7C%60%5B%5E%60%5D%2A%60%29%2A%5C%7D%7C%28%3F%21%5C%24%5C%7B%29%5B%5E%5C%5C%60%5D%29%2A%60%7C%28%3F%3Cowner%3E%5C.%5Cs%2A%28%3F%3AclassList%5Cs%2A%5C%3F%3F%5C.%5Cs%2A%29%3F%7C%28%3F%3C%21%5B%5Cw%24.%5D%29%29%28%3F%3Cmethod%3E%5B%5Cw%24%5D%2B%29%5Cs%2A%28%3F%3A%5C%3F%5C.%5Cs%2A%29%3F%5C%28%7C%28%3F%3Clookup%3E%28%3F%3C%3D%5B%5Cw%24%29%5C%5D%5D%29%5B%28%5B%5D%29%7C%28%3F%3Cmark%3E%5B%28%29%5B%5C%5D%7B%7D%2C%3B%5D%29&flags=g&testString=.add%28%27card%27%2C%20mode%20%3D%3D%3D%20%27dark%27%20%3F%20styles%5B%27day%27%5D%20%3A%20%27%27%29%0Aa%20%2B%20b
export const argumentToken: RegExp = new RegExp(
  [
    comment.source,
    regexLiteral.source,
    String.raw`(?<before>\+\s*)?(?<!=\s*)(?<name>${stringLiteral.source})(?!\s*[=!]=)${after}`,
    stringLiteral.source,
    templateLiteral.source,
    call.source,
    String.raw`(?<lookup>(?<=[\w$)\]])[([])`,
    String.raw`(?<mark>[()[\]{},;])`,
  ].join("|"),
  "g",
);
