// Regression tests, numbered: #1–#13 are the bugs found in the 2.1.2 review, later ones continue the count. Each
// was written as `test.fails` against the code before its fix first, then became a plain `test` with the fix.
import { describe, expect, test } from "vite-plus/test";
import ShorterCSS, { css, html, jsStrings, removeUnused } from "../src/index.ts";
import { fixture, fresh, mapping, renameWords } from "./helpers.ts";

describe("css", () => {
  test("#1 renames selectors in minified CSS", () => {
    const { cl, il } = fresh();
    expect(css(".alpha{color:red;}.beta{color:blue;}", cl, il)).toBe(".a{color:red;}.b{color:blue;}");
  });

  test("#2 leaves declaration values alone", () => {
    const { cl, il } = fresh();
    expect(css(".hero{background:url(img/bg.png)}", cl, il)).toBe(".a{background:url(img/bg.png)}");
    expect(css(".box{margin:0 .5em}", cl, il)).toBe(".b{margin:0 .5em}");
  });

  test("#2 maps url(#id) references to the id library", () => {
    const { cl, il } = fresh();
    const out = html('<svg><linearGradient id="grad"></linearGradient></svg>', cl, il);
    expect(css(".shape{fill:url(#grad);}", cl, il)).toBe(".a{fill:url(#a);}");
    expect(css('.mask{mask:url("#grad")}', cl, il)).toBe('.b{mask:url("#a")}');
    expect(out).toBe('<svg><linearGradient id="a"></linearGradient></svg>');
  });

  test.each([
    ["@media (min-width:40.5em){.alpha{x:y}}", "@media (min-width:40.5em){.a{x:y}}"],
    ["@layer base.components{.alpha{x:y}}", "@layer base.components{.a{x:y}}"],
    [".alpha{background:url(a.png);.beta{x:y}&.gamma{x:y}}", ".a{background:url(a.png);.b{x:y}&.c{x:y}}"],
    [":is(.alpha,.beta) > #main:not(.gamma){x:y}", ":is(.a,.b) > #a:not(.c){x:y}"],
    ['a[href$=".pdf"]{x:y} /* .comment { */ .alpha{x:y}', 'a[href$=".pdf"]{x:y} /* .comment { */ .a{x:y}'],
    ['.alpha{content:".fake{"}', '.a{content:".fake{"}'],
    ["#fff{x:y}.alpha{color:#fff}", "#a{x:y}.a{color:#fff}"],
  ])("#2 only renames selectors: %s", (input, output) => {
    const { cl, il } = fresh();
    expect(css(input, cl, il)).toBe(output);
  });
});

describe("html", () => {
  test("#3 does not re-process script content with the attribute pass", () => {
    const { cl, il } = fresh();
    expect(html('<div id="foo"></div><script>el.id = "foo";</script>', cl, il)).toBe(
      '<div id="a"></div><script>el.id = "a";</script>',
    );
  });

  test("#4 maps id references (aria-*, href fragments) with the id library", () => {
    const { cl, il } = fresh();
    css(".x{a:b}\n.y{a:b}", cl, il);
    expect(html('<h2 id="title"></h2><div aria-labelledby="title"></div>', cl, il)).toBe(
      '<h2 id="a"></h2><div aria-labelledby="a"></div>',
    );
    expect(html('<p id="hint"></p><input aria-describedby="hint"><a href="#hint">?</a>', cl, il)).toBe(
      '<p id="b"></p><input aria-describedby="b"><a href="#b">?</a>',
    );
  });

  // Listed by hand, as the README does: reading them from the processor would pass with an entry deleted.
  test.each([
    "for",
    "form",
    "list",
    "headers",
    "popovertarget",
    "commandfor",
    "aria-activedescendant",
    "aria-controls",
    "aria-describedby",
    "aria-details",
    "aria-errormessage",
    "aria-flowto",
    "aria-labelledby",
    "aria-owns",
  ])("#4 maps the id reference in %s", (attribute) => {
    const { cl, il } = fresh();
    expect(html(`<x ${attribute}="some-id">`, cl, il)).toBe(`<x ${attribute}="a">`);
  });

  test("#5 ignores attributes that only end in class/id/for", () => {
    const { cl, il } = fresh();
    expect(html('<div data-id="user-42" class="card"></div>', cl, il)).toBe('<div data-id="user-42" class="a"></div>');
  });

  test("#6 processes every script block, with or without attributes", () => {
    const { cl, il } = fresh();
    expect(
      html('<script>a.getElementById("one")</script><script type="module">a.getElementById("two")</script>', cl, il),
    ).toBe('<script>a.getElementById("a")</script><script type="module">a.getElementById("b")</script>');
  });

  test.each([
    ["<div class=card id=main></div>", "<div class=a id=a></div>"],
    ['<div title="a > b" class="card"></div>', '<div title="a > b" class="a"></div>'],
    [
      '<style media="screen">.card { x: y; }</style><p CLASS="card">',
      '<style media="screen">.a { x: y; }</style><p CLASS="a">',
    ],
    [
      '<a href="https://example.com/#intro">x</a><a href="#">top</a>',
      '<a href="https://example.com/#intro">x</a><a href="#">top</a>',
    ],
    ['<p>Set id="foo" in the markup</p>', '<p>Set id="foo" in the markup</p>'],
    [
      '<td headers="a-col b-row"></td><svg><use xlink:href="#icon"/></svg>',
      '<td headers="a b"></td><svg><use xlink:href="#c"/></svg>',
    ],
  ])("#5 only rewrites class names and id references in start tags: %s", (input, output) => {
    const { cl, il } = fresh();
    expect(html(input, cl, il)).toBe(output);
  });
});

describe("library", () => {
  test("#7 handles names that exist on Object.prototype", () => {
    const { cl, il } = fresh();
    expect(css(".constructor{a:b}\n.toString{a:b}\n.normal{a:b}", cl, il)).toBe(".a{a:b}\n.b{a:b}\n.c{a:b}");
  });

  test("#8 never generates a shortname that an ignore pattern keeps", () => {
    const { cl, il } = fresh({ classes: ["a*"] });
    expect(css(".foo{x:y}\n.ab{x:y}\n.bar{x:y}", cl, il)).toBe(".b{x:y}\n.ab{x:y}\n.c{x:y}");
    expect(cl.getFullNames()).toEqual(["foo", "bar"]);
  });

  test("#12 never emits ad-blocker-prone shortnames", () => {
    const { cl } = fresh();
    const enoughToReachThem = 1000;
    const names = Array.from({ length: enoughToReachThem }, (_, i) => cl.declare(`c${i}`));
    expect(names.filter((name) => ["ad", "ads", "adv"].includes(name))).toEqual([]);
  });
});

describe("remove-unused", () => {
  test("#9 removes only the unused selector from a selector list", () => {
    const { cl, il } = fresh();
    const out = css(".keep, .drop {margin:0}\n.drop2 {x:y}", cl, il);
    html('<div class="keep"></div>', cl, il);
    expect(removeUnused(out, cl, il)).toBe(".a {margin:0}");
  });

  test("#9 returns the file unchanged when every class is used", () => {
    const { cl, il } = fresh();
    const reduced = css("/* license */\n.keep {x:y}\n", cl, il);
    html('<div class="keep"></div>', cl, il);
    expect(removeUnused(reduced, cl, il)).toBe(reduced);
  });

  // `.drop` shortens to `b`, so `base.b` reads like a use of it: only the at-rule check keeps this rule.
  test("#9 leaves at-rules alone, whatever their prelude looks like", () => {
    const { cl, il } = fresh();
    const reduced = css(".keep{x:y}.drop{x:y}@layer base.b{}", cl, il);
    html('<div class="keep"></div>', cl, il);
    expect(removeUnused(reduced, cl, il)).toBe(".a{x:y}@layer base.b{}");
  });

  // Needs an unused class: with none, the processor returns early and never looks at the ids.
  test("#9 only removes classes, never ids", () => {
    const { cl, il } = fresh();
    const reduced = css("#lonely{x:y}.drop{x:y}.keep{x:y}", cl, il);
    html('<div class="keep"></div>', cl, il);
    expect(removeUnused(reduced, cl, il)).toBe("#a{x:y}.b{x:y}");
  });

  // `keep`, `keep2` and `used` are used in markup; `drop` isn't.
  test.each([
    [".keep,\n.drop,\n.keep2 {\n  x: y;\n}", ".keep,\n.keep2 {\n  x: y;\n}"],
    [".keep:not(.drop) {x:y} :is(.drop, .keep) {x:y}", ".keep:not(.drop) {x:y} :is(.drop, .keep) {x:y}"],
    ["/* license */\n.drop {x:y}\n.keep {x:y}", "/* license */\n.keep {x:y}"],
    [".used {\n  .drop {x:y}\n  &.keep {x:y}\n}", ".used {\n  &.keep {x:y}\n}"],
    ['.drop[title="{"] {x:y}', ""],
  ])("#9 keeps everything that can still match: %s", (input, output) => {
    const { cl, il } = fresh();
    const reduced = css(input, cl, il);
    html('<div class="keep keep2 used"></div>', cl, il);
    // compare in full names, so the expectations stay readable
    const names = new Map(cl.getFullNames().map((name) => [cl.declare(name), name]));
    // A shortname in a selector. Matches ".a" and ".b" in ".a:hover, .b {}"; rejects "#a" and ".5em".
    // https://regex101.com/?flavor=javascript&regex=%5C.%28%5Ba-z%5D%2B%29%5Cb&flags=g&testString=.a%3Ahover%2C%20.b%20%7B%7D%0A%23a%2C%20.5em
    const shortname = /\.([a-z]+)\b/g;
    expect(
      removeUnused(reduced, cl, il).replace(shortname, (_, short: string) => "." + (names.get(short) ?? short)),
    ).toBe(output);
  });
});

// 2.1.2 renamed all of these: it looked for attributes in the whole file, scripts and comments included.
describe("html that 2.1.2 handled", () => {
  test.each([
    ['<script type="text/template"><li class="card" id="main"></li></script>', "a template"],
    ['<script id="main" type="text/x-handlebars-template"><li class="card"></li></script>', "a template with an id"],
    ['<div id="main"class="card"></div>', "no space between attributes"],
    ["<div class='card'id=main></div>", "no space after single quotes"],
    ['<!-- a <script> --><p class="card"></p><script>el.id = "main"</script>', "a script tag in a comment"],
    ['<!-- a <style> --><p class="card" id="main"></p><style>p{x:y}</style>', "a style tag in a comment"],
    ['<!--[if IE 8]><p class="card"></p><script>el.id = "main"</script><![endif]-->', "a conditional comment"],
    ['<script><!--\nel.id = "main"; el.className = "card"\n//--></script>', "a commented-out script body"],
    ['<script title="a > b">el.id = "main"</script><p class="card" title="1 > 0"></p>', "a > in the tag of a script"],
  ])("#23 renames the names in %s (%s)", (input) => {
    const { cl, il } = fresh();
    expect(html(input, cl, il)).toBe(renameWords(input, { card: "a", main: "a" }));
  });

  test.each([
    '<script type="application/json">{"html": "<p class=\'card\'>", "js": "el.id = \'main\'"}</script>',
    '<script type="application/ld+json">{"description": "<p class=\'card\'>"}</script>',
    '<script type="importmap">{"imports": {"card": "/card.js"}}</script>',
  ])("#23 leaves data alone: %s", (input) => {
    const { cl, il } = fresh();
    expect(html(input, cl, il)).toBe(input);
  });

  test.each(["", ' type=""', ' type="module"', " type=text/javascript", ' TYPE="application/x-javascript"'])(
    "#23 reads <script%s> as JavaScript",
    (type) => {
      const { cl, il } = fresh();
      expect(html(`<script${type}>el.id = "main"</script>`, cl, il)).toBe(`<script${type}>el.id = "a"</script>`);
    },
  );
});

// 2.1.2 didn't rename links at all, so these kept working.
describe("link targets", () => {
  test("#25 html renames a named anchor together with the links to it", () => {
    const { cl, il } = fresh();
    expect(html('<a name="main"></a><a href="#main">Up</a>', cl, il)).toBe('<a name="a"></a><a href="#a">Up</a>');
  });

  test.each(['<input name="main">', '<meta name="main">', '<img usemap="#main"><map name="main"></map>'])(
    "#25 html leaves other names alone: %s",
    (input) => {
      const { cl, il } = fresh();
      expect(html(input, cl, il)).toBe(input);
    },
  );

  // Browsers scroll to the top of the page for `#top`, whether or not an element has that id.
  test("#25 top keeps its name as an id, wherever it's used", () => {
    const { cl, il } = fresh();
    expect(html('<a href="#top">Up</a><p id="top" class="top"></p>', cl, il)).toBe(
      '<a href="#top">Up</a><p id="top" class="a"></p>',
    );
    expect(css("#top{x:y}", cl, il)).toBe("#top{x:y}");
    expect(jsStrings('document.getElementById("top")', cl, il)).toBe('document.getElementById("top")');
  });

  test("#25 a config can still have top renamed", () => {
    const { cl, il } = fresh({ ids: ["!top"] });
    expect(html('<p id="top"></p>', cl, il)).toBe('<p id="a"></p>');
  });
});

// The names in these attributes were left as they are, while the elements and rules that they refer to were renamed.
describe("references in other attributes", () => {
  // `card` shortens to a, `open` to b, and the ids `main` to a and `menu` to b.
  test.each([
    ['<rect fill="url(#main)" clip-path=\'url("#menu")\'/>', '<rect fill="url(#a)" clip-path=\'url("#b")\'/>'],
    ["<g style=\"color: red; filter: url('#main')\"></g>", "<g style=\"color: red; filter: url('#a')\"></g>"],
    ['<g style="filter: url(&quot;#main&quot;)"></g>', '<g style="filter: url(&quot;#a&quot;)"></g>'],
    [
      "<b onclick=\"document.getElementById('menu').classList.toggle('open')\">",
      "<b onclick=\"document.getElementById('b').classList.toggle('b')\">",
    ],
    ["<b onClick='this.className = \"card\"'>", "<b onClick='this.className = \"a\"'>"],
    ["<b onclick=\"$('#menu').addClass('open')\">", "<b onclick=\"$('#b').addClass('b')\">"],
    ['<p itemscope itemref="main menu"></p>', '<p itemscope itemref="a b"></p>'],
    ['<button interestfor="menu"></button>', '<button interestfor="b"></button>'],
  ])("#26 html renames them in %s", (input, output) => {
    const { cl, il } = fresh();
    css(".card{x:y}.open{x:y}#main{x:y}#menu{x:y}", cl, il);
    expect(html(input, cl, il)).toBe(output);
  });

  test.each([
    '<p title="url(card.png) #main"></p>',
    '<p style="background: url(card.png#main)"></p>',
    '<p one="card">',
  ])("#26 html leaves %s alone", (input) => {
    const { cl, il } = fresh();
    css(".card{x:y}.open{x:y}#main{x:y}#menu{x:y}", cl, il);
    expect(html(input, cl, il)).toBe(input);
  });
});

// Markup that a server or a library fills in. 2.1.2 left an attribute with template code in it alone.
describe("template code in html", () => {
  // `card` shortens to a, `open` to b and the id `main` to a.
  test.each([
    ['<p class="card {% if active %}open{% endif %}">', '<p class="a {% if active %}b{% endif %}">'],
    ['<p class="card {{#if active}}open{{else}}card{{/if}}">', '<p class="a {{#if active}}b{{else}}a{{/if}}">'],
    ['<p class="card {{ if .Active }}open{{ end }}">', '<p class="a {{ if .Active }}b{{ end }}">'],
    ["<p class=\"card {if $a eq 'x'}open{/if}\">", "<p class=\"a {if $a eq 'x'}b{/if}\">"],
    ['<p class="card <% if (active) { %>open<% } %>">', '<p class="a <% if (active) { %>b<% } %>">'],
    ['<p class="card <?php if ($a > 1): ?>open<?php endif ?>">', '<p class="a <?php if ($a > 1): ?>b<?php endif ?>">'],
  ])("#24 renames the names between tags: %s", (input, output) => {
    const { cl, il } = fresh();
    css(".card{x:y}.open{x:y}#main{x:y}", cl, il);
    expect(html(input, cl, il)).toBe(output);
  });

  test.each([
    ['<p class="card {{ open }}">', '<p class="a {{ open }}">'],
    ['<p class="card open-{{ size }} {{ size }}-open">', '<p class="a open-{{ size }} {{ size }}-open">'],
    ['<p class="card <?= $open ?> open-<?php echo $n ?>">', '<p class="a <?= $open ?> open-<?php echo $n ?>">'],
    ["<p class=\"card <%= active ? 'open' : '' %>\">", "<p class=\"a <%= active ? 'open' : '' %>\">"],
    ['<p class="card {$open} open-{$size}">', '<p class="a {$open} open-{$size}">'],
    ['<p id="{{ main }}" class={{ open }}>', '<p id="{{ main }}" class={{ open }}>'],
    ['<p class="card {{ "open" }} open">', '<p class="a {{ "open" }} b">'],
  ])("#24 leaves the code and what it touches alone: %s", (input, output) => {
    const { cl, il } = fresh();
    css(".card{x:y}.open{x:y}#main{x:y}", cl, il);
    expect(html(input, cl, il)).toBe(output);
  });

  test.each([
    ['<p {% if a > b %}hidden{% endif %} class="card">', '<p {% if a > b %}hidden{% endif %} class="a">'],
    ['<p title="{{ a > "b" }}" class="card">', '<p title="{{ a > "b" }}" class="a">'],
    ["<li <?php if ($n > 1) echo 'class=\"open\"' ?> id=main>", "<li <?php if ($n > 1) echo 'class=\"b\"' ?> id=a>"],
    ["<li<?php if ($x) echo ' class=\"open\"' ?>>", "<li<?php if ($x) echo ' class=\"b\"' ?>>"],
    ['<li {% if x %}class="open"{% endif %}>', '<li {% if x %}class="b"{% endif %}>'],
    ["<?php echo '<p class=\"card\">' ?>", "<?php echo '<p class=\"a\">' ?>"],
    ['{{ form.email(class="card", id=main) }}', '{{ form.email(class="a", id=main) }}'],
    ["<?php $q = \"WHERE class = 'card'\" ?>", "<?php $q = \"WHERE class = 'card'\" ?>"],
    ['<a {% url "x" id=main %} class="card">', '<a {% url "x" id=main %} class="a">'],
  ])("#24 reads a tag with code in it: %s", (input, output) => {
    const { cl, il } = fresh();
    css(".card{x:y}.open{x:y}#main{x:y}", cl, il);
    expect(html(input, cl, il)).toBe(output);
  });

  test.each([
    ['el.className = "card {{ open }}"', 'el.className = "a {{ open }}"'],
    ['document.getElementById("{{ main }}")', 'document.getElementById("{{ main }}")'],
    ['$("#{{ form.open }} .card")', '$("#{{ form.open }} .a")'],
    ['$("#main-{{ n }} .card, .open-{$n}")', '$("#main-{{ n }} .a, .open-{$n}")'],
  ])("#24 leaves template code in scripts alone: %s", (input, output) => {
    const { cl, il } = fresh();
    css(".card{x:y}.open{x:y}#main{x:y}", cl, il);
    expect(html(`<script>${input}</script>`, cl, il)).toBe(`<script>${output}</script>`);
  });

  test("#24 leaves a name alone that template code continues in an inline stylesheet", () => {
    const { cl, il } = fresh();
    expect(html("<style>.card-{{ n }} {x:y} .card{x:y}</style>", cl, il)).toBe(
      "<style>.card-{{ n }} {x:y} .a{x:y}</style>",
    );
  });
});

// `keep` shortens to `a` and `drop`, which isn't used, to `b`.
describe("remove-unused with functional pseudo-classes", () => {
  test.each([
    [".drop:not(.keep){x:y}", ""],
    [".drop:nth-child(2) .keep{x:y}", ""],
    [".keep .drop:is(.keep, :not(.keep)){x:y}", ""],
    [".keep:is(.keep, .drop), .drop:not(.keep, .drop){x:y}", ".a:is(.a, .b){x:y}"],
    [".keep:not(.drop){x:y}:is(.drop, .keep){x:y}", ".a:not(.b){x:y}:is(.b, .a){x:y}"],
  ])("#19 removes a selector that needs an unused class: %s", (rules, output) => {
    const { cl, il } = fresh();
    const reduced = css(`.keep{x:y}.drop{x:y}${rules}`, cl, il);
    cl.use("keep");
    expect(removeUnused(reduced, cl, il)).toBe(`.a{x:y}${output}`);
  });
});

describe("js-strings", () => {
  test("#10 maps every selector in querySelector arguments", () => {
    const { cl, il } = fresh();
    expect(jsStrings('document.querySelector(".nav > .item")', cl, il)).toBe('document.querySelector(".a > .b")');
    expect(jsStrings('document.querySelectorAll("#an-id > .class-name")', cl, il)).toBe(
      'document.querySelectorAll("#a > .c")',
    );
  });

  test("#10 maps every argument of classList methods", () => {
    const { cl, il } = fresh();
    expect(jsStrings('el.classList.add("one", "two")', cl, il)).toBe('el.classList.add("a", "b")');
  });

  test("#13 splits space-separated class lists", () => {
    const { cl, il } = fresh();
    expect(jsStrings('el.className = "card active"', cl, il)).toBe('el.className = "a b"');
    expect(jsStrings('document.getElementsByClassName("card active")', cl, il)).toBe(
      'document.getElementsByClassName("a b")',
    );
  });

  test.each([
    ["label.htmlFor = \"email\"; input.id = 'email'", "label.htmlFor = \"a\"; input.id = 'a'"],
    ['el.dataset.id = "user-42"; if (el.id === "main") {}', 'el.dataset.id = "user-42"; if (el.id === "main") {}'],
    ['el.closest(".card"); el.matches("#main .item")', 'el.closest(".a"); el.matches("#a .b")'],
    ["document.querySelector('[data-file=\".pdf\"] .item')", "document.querySelector('[data-file=\".pdf\"] .a')"],
    [
      'el.classList.toggle("open", force); el.classList.replace("open", "closed")',
      'el.classList.toggle("a", force); el.classList.replace("a", "b")',
    ],
    ['el.className += " active"', 'el.className += " a"'],
    ["el.className = `card ${state}`", "el.className = `card ${state}`"],
  ])("#10 maps selector strings: %s", (input, output) => {
    const { cl, il } = fresh();
    expect(jsStrings(input, cl, il)).toBe(output);
  });
});

describe("js-strings in real code", () => {
  // vite-build.js is what Vite 8 builds: every string is a template literal.
  test("#20 maps the strings of a Vite build", () => {
    const { cl, il } = fresh();
    const built = fixture("vite-build.js");
    const reduced = jsStrings(built, cl, il);
    expect(new Set(cl.getFullNames())).toEqual(new Set(["nav", "item", "open", "active", "card"]));
    expect(new Set(il.getFullNames())).toEqual(new Set(["main", "menu"]));
    const markup = "<li class='card'>";
    const [before, after] = built.split(markup).map((part) => renameWords(part, { ...mapping(cl), ...mapping(il) }));
    expect(reduced).toBe(`${before}${markup}${after}`);
  });

  // `one` shortens to a and `two` to b, as classes and as ids.
  test.each([
    [
      'el.classList.toggle("one", !el.classList.contains("one"))',
      'el.classList.toggle("a", !el.classList.contains("a"))',
    ],
    ['el.classList?.add("one"); el?.classList?.add?.("two")', 'el.classList?.add("a"); el?.classList?.add?.("b")'],
    ['el\n  .classList\n  .add("one")', 'el\n  .classList\n  .add("a")'],
    ['document.getElementById?.("one")', 'document.getElementById?.("a")'],
    ['document.getElementById(open ? "one" : "two")', 'document.getElementById(open ? "a" : "b")'],
    ['el.classList.add(...["one", "two"])', 'el.classList.add(...["a", "b"])'],
    ['el.classList.add("w-[calc(100%-1rem)]", "one")', 'el.classList.add("w-[calc(100%-1rem)]", "a")'],
    ['el.classList.add("one", /* don\'t */ "two")', 'el.classList.add("a", /* don\'t */ "b")'],
    ['on("click", () => el.classList.add("one"))', 'on("click", () => el.classList.add("a"))'],
    ["el.id = `one`; el.className = `one two`", "el.id = `a`; el.className = `a b`"],
  ])("#21 maps every name among the arguments: %s", (input, output) => {
    const { cl, il } = fresh();
    css(".one{x:y}.two{x:y}#one{x:y}#two{x:y}", cl, il);
    expect(jsStrings(input, cl, il)).toBe(output);
  });

  test.each([
    ['el.classList.toggle("one", mode === "two")', 'el.classList.toggle("a", mode === "two")'],
    ['el.classList.add(mode == "two" ? "one" : "two")', 'el.classList.add(mode == "two" ? "a" : "b")'],
    ['el.classList.add("two" !== mode ? "one" : "")', 'el.classList.add("two" !== mode ? "a" : "")'],
    ['el.classList.add(pick("two"), "one")', 'el.classList.add(pick("two"), "a")'],
    ['el.classList.add(styles["two"], "one")', 'el.classList.add(styles["two"], "a")'],
    ['el.classList.add(base + "-two", "one")', 'el.classList.add(base + "-two", "a")'],
    ['el.classList.add(`two-${size}`, "one")', 'el.classList.add(`two-${size}`, "a")'],
    ['el.classList.add(`${on ? `two` : ""}`, "one")', 'el.classList.add(`${on ? `two` : ""}`, "a")'],
    ['el.classList.add(name.replace(/"/g, ""), "one")', 'el.classList.add(name.replace(/"/g, ""), "a")'],
    ['el.classList.add((el.id = "two"), "one")', 'el.classList.add((el.id = "b"), "a")'],
    ['if (el.classList.contains("one")) say("two")', 'if (el.classList.contains("a")) say("two")'],
    ['el.classList.add(\nsay("two"); el.classList.add("one")', 'el.classList.add(\nsay("two"); el.classList.add("a")'],
  ])("#21 leaves the other strings among them alone: %s", (input, output) => {
    const { cl, il } = fresh();
    css(".one{x:y}.two{x:y}#one{x:y}#two{x:y}", cl, il);
    expect(jsStrings(input, cl, il)).toBe(output);
  });
});

// Server templates write ids such as id="one-<?= $n ?>", which html leaves alone, so jsStrings must leave "one-" + n alone.
describe("js-strings joined to something computed", () => {
  test.each([
    ['document.getElementById("one-" + n)', 'document.getElementById("one-" + n)'],
    ['document.querySelector("#one-" + n)', 'document.querySelector("#one-" + n)'],
    ['document.querySelector(".one-" + n + ".two")', 'document.querySelector(".one-" + n + ".b")'],
    ['document.querySelector("#" + id + " .one")', 'document.querySelector("#" + id + " .a")'],
    ['document.querySelector("#" + id + "-two .one")', 'document.querySelector("#" + id + "-two .a")'],
    ['el.classList.add("one-" + size, "two")', 'el.classList.add("one-" + size, "b")'],
    ['el.classList.add(base + " one")', 'el.classList.add(base + " a")'],
    ['el.id = "one-" + n', 'el.id = "one-" + n'],
    ['el.className = "one two_" + size', 'el.className = "a two_" + size'],
    ['el.className = "one two-".concat(size)', 'el.className = "a two-".concat(size)'],
    ['el.classList.add("one-".concat(size), "two")', 'el.classList.add("one-".concat(size), "b")'],
    ['el.className = "one" + (open ? " two" : "")', 'el.className = "a" + (open ? " two" : "")'],
  ])("#22 only maps whole names: %s", (input, output) => {
    const { cl, il } = fresh();
    css(".one{x:y}.two{x:y}#one{x:y}#two{x:y}", cl, il);
    expect(jsStrings(input, cl, il)).toBe(output);
  });
});

describe("config", () => {
  test("#11 resolves a config path relative to the project root", () => {
    const instance = new ShorterCSS("test/fixtures/shortercss.config.cjs");
    expect(instance.ignores).toEqual({ classes: ["keep-*"], ids: ["app"] });
  });
});

// A name the expressions can't match whole was renamed in part: `.md\:flex` became `.a\:flex` while
// class="md:flex" became "a:b", so the element lost its styles.
describe("escaped and non-ASCII names", () => {
  test("#14 css leaves selectors with escapes or non-ASCII characters alone", () => {
    const { cl, il } = fresh();
    expect(
      css(
        ".md\\:flex{x:y}.flex{x:y}.w-1\\/2{x:y}.ab-привет{x:y}.привет{x:y}#nav\\:top{x:y}.shape{fill:url(#grad\\:1)}",
        cl,
        il,
      ),
    ).toBe(".md\\:flex{x:y}.a{x:y}.w-1\\/2{x:y}.ab-привет{x:y}.привет{x:y}#nav\\:top{x:y}.b{fill:url(#grad\\:1)}");
  });

  test("#14 html maps only class and id tokens that are plain names", () => {
    const { cl, il } = fresh();
    css(".flex{x:y}", cl, il);
    expect(html('<div class="md:flex flex w-1/2 ab-привет 2col" id="user:42"><label for="user:42">', cl, il)).toBe(
      '<div class="md:flex a w-1/2 ab-привет 2col" id="user:42"><label for="user:42">',
    );
  });

  test("#14 jsStrings maps only plain names", () => {
    const { cl, il } = fresh();
    css(".flex{x:y}", cl, il);
    expect(jsStrings('el.className = "md:flex flex"; el.classList.add("ab-привет", "flex")', cl, il)).toBe(
      'el.className = "md:flex a"; el.classList.add("ab-привет", "a")',
    );
    expect(jsStrings('document.querySelector(".md\\\\:flex .flex")', cl, il)).toBe(
      'document.querySelector(".md\\\\:flex .a")',
    );
  });

  // A quote ended a token, so `it's` was two names: `class="it's"` became `class="a'b"`.
  test("#16 html treats a quote inside a name as part of it", () => {
    const { cl, il } = fresh();
    css(".card{x:y}", cl, il);
    expect(html(`<p class="it's card" id='say"hi'>`, cl, il)).toBe(`<p class="it's a" id='say"hi'>`);
  });

  test("#16 jsStrings treats an escaped quote inside a name as part of it", () => {
    const { cl, il } = fresh();
    css(".card{x:y}", cl, il);
    expect(jsStrings(`el.id = 'it\\'s'`, cl, il)).toBe(`el.id = 'it\\'s'`);
    expect(jsStrings(`el.className = "a\\"b card"`, cl, il)).toBe(`el.className = "a\\"b a"`);
    expect(jsStrings(`el.classList.add("x\\"y", "card")`, cl, il)).toBe(`el.classList.add("x\\"y", "a")`);
  });
});

// A backslash escapes a whole CRLF, but only its CR was consumed, so the string wasn't masked: its contents were
// renamed, and every shortname after them shifted.
describe("line endings", () => {
  test("#15 keeps a string continued over a CRLF line break masked", () => {
    const { cl, il } = fresh();
    expect(css('.alpha::before{content:"x\\\r\n.fake{y"}.beta{x:y}', cl, il)).toBe(
      '.a::before{content:"x\\\r\n.fake{y"}.b{x:y}',
    );
    expect(css(".gamma::before{content:'x\\\r\n#fake{y'}", cl, il)).toBe(".c::before{content:'x\\\r\n#fake{y'}");
  });
});

// The character after a backslash is part of a name. Read as CSS, an escaped quote opens a string that hides the rules
// after it, and an escaped dot, hash, semicolon or at-sign starts or ends a selector.
describe("escaped characters", () => {
  test.each([
    [
      String.raw`.before\:content-\[\'\'\]:before{content:''}.card{x:y}.open{content:'x'}`,
      String.raw`.before\:content-\[\'\'\]:before{content:''}.a{x:y}.b{content:'x'}`,
    ],
    [String.raw`.content-\[\"\"\]{content:""}.card{x:y}`, String.raw`.content-\[\"\"\]{content:""}.a{x:y}`],
    [String.raw`.card .content-\[\'\;\'\]{x:y}`, String.raw`.a .content-\[\'\;\'\]{x:y}`],
    [String.raw`.foo\.bar{x:y}.card{x:y}`, String.raw`.foo\.bar{x:y}.a{x:y}`],
    [String.raw`.foo\#bar{x:y}#main{x:y}`, String.raw`.foo\#bar{x:y}#a{x:y}`],
    [String.raw`.\@container .card{x:y}`, String.raw`.\@container .a{x:y}`],
  ])("#17 css reads them as part of a name: %s", (input, output) => {
    const { cl, il } = fresh();
    expect(css(input, cl, il)).toBe(output);
  });

  // `.drop` shortens to `b`. A name that css leaves alone isn't that class just because it starts with a "b".
  test.each([String.raw`.b\:flex{x:y}`, ".bп{x:y}", String.raw`.foo\.b{x:y}`, String.raw`.b\[1\,2\]{x:y}`])(
    "#18 removeUnused keeps %s when the shortname b is unused",
    (rule) => {
      const { cl, il } = fresh();
      const reduced = css(`.keep{x:y}.drop{x:y}${rule}`, cl, il);
      cl.use("keep");
      expect(removeUnused(reduced, cl, il)).toBe(`.a{x:y}${rule}`);
    },
  );

  test("#17 jsStrings leaves a name with an escaped dot alone", () => {
    const { cl, il } = fresh();
    expect(jsStrings(String.raw`document.querySelector(".foo\\.bar .card")`, cl, il)).toBe(
      String.raw`document.querySelector(".foo\\.bar .a")`,
    );
  });
});
