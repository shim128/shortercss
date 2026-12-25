# ShorterCSS - An Open Source Solution for shortening/obfuscating CSS selectors

This project continues the idea of [gulp-selectors](https://github.com/cazzer/gulp-selectors/), and revives
[Matb85/shortercss](https://github.com/Matb85/shortercss).

> Minify those pesky selector names down to nothing. Minified selectors are applied consistently across every
> CSS, HTML and JavaScript file you run through the same instance.

| Input                                               | Output                                 |
| --------------------------------------------------- | -------------------------------------- |
| `.class-name { ... }`                               | `.a { ... }`                           |
| `.another-class { ... }`                            | `.b { ... }`                           |
| `#an-id { ... }`                                    | `#a { ... }`                           |
| `<div class="class-name"> ... </div>`               | `<div class="a"> ... </div>`           |
| `document.getElementById("an-id")`                  | `document.getElementById("a")`         |
| `document.querySelectorAll("#an-id > .class-name")` | `document.querySelectorAll("#a > .a")` |

_You're like: `.some-super-descriptive-selector-name {...}`, and it's like: `.a {...}`_

## Install

Requires Node.js 26.15 or later. The package isn't published to npm (the `shortercss`
name belongs to the original author); install a release tarball instead:

```sh
pnpm add -D https://github.com/shim128/shortercss/releases/download/v3.0.0/shortercss-3.0.0.tgz
```

## Usage

```js
import ShorterCSS, { css, html, jsStrings, removeUnused } from "shortercss";

const { classLibrary, idLibrary } = new ShorterCSS({ processors: { css, html, jsStrings } });

css(".some__class { color: red; }", classLibrary, idLibrary); // ".a { color: red; }"
html('<h1 class="some__class"></h1>', classLibrary, idLibrary); // '<h1 class="a"></h1>'
```

Use one instance for every file of a build. Run stylesheets first, then markup and scripts, and
`removeUnused` last, on the reduced stylesheets.

The package is an ES module. CommonJS works too, through Node's `require(esm)`: `require("shortercss")`
returns the class, as in 2.x, and the processors are available as subpaths:

```js
const ShorterCSS = require("shortercss");
const css = require("shortercss/processors/css").default;
```

### Config

Pass a config object to the constructor, a path to a config file, or nothing to load
`shortercss.config.{js,mjs,cjs,ts}` from the current working directory:

```ts
// shortercss.config.ts
import { css, defineConfig, html, jsStrings } from "shortercss";

export default defineConfig({
  // the processors to use - html, css and jsStrings are built in, or write your own
  processors: { css, html, jsStrings },
  // file extensions per processor, for task runners; defaults to { css: ["css"], html: ["html"] }
  bindings: { html: ["html", "twig"], jsStrings: ["js"] },
  // names to keep as they are: exact names, globs or regular expressions; "!" re-includes a name
  ignores: {
    classes: ["js-*", /^is-/, "!js-renamed"],
    ids: ["app"],
  },
});
```

```js
const fromCwd = new ShorterCSS();
const fromPath = new ShorterCSS("config/shortercss.config.js"); // relative to the working directory
```

`defineConfig` only type-checks the config; for example, it rejects `bindings` for processors you didn't
configure. `loadConfig(path?, cwd?)` loads a config file without creating an instance. Both `loadConfig` and the
constructor throw a `ConfigError` if there is no config or it has the wrong shape.

### Processors

A processor is a function that maps the selector names in one file through the libraries:

```ts
type Processor = (contents: string, classLibrary: LibraryInstance, idLibrary: LibraryInstance) => string;
```

| Processor      | Rewrites                                                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `css`          | class and id selectors, minified or not, nested or not, and `url(#id)` references                                            |
| `html`         | classes and ids in attributes, inline scripts and stylesheets                                                                |
| `jsStrings`    | strings with classes, ids or selectors in DOM and jQuery calls                                                               |
| `removeUnused` | removes selectors that need a class which stylesheets declare but no markup or script uses, and rules left without selectors |

`html` rewrites:

- classes in `class`
- ids in `id`, `for`, `form`, `list`, `headers`, `itemref`, `popovertarget`, `commandfor`, `interestfor`, the `aria-*`
  attributes that refer to ids, links to `#id`, and the `name` of an `<a>`
- `url(#id)` in `style`, `fill` and any other attribute
- event handlers such as `onclick`, and scripts, with `jsStrings`
- `<style>` elements, with `css`
- templates in scripts, such as `<script type="text/template">`. JSON and other data stays as it is.

`jsStrings` rewrites strings in any quotes, also template literals without `${…}`, that are:

- passed to `getElementById`, `getElementsByClassName`, `querySelector`, `querySelectorAll`, `closest`, `matches` or a
  method of `classList`
- assigned to `id`, `htmlFor` or `className`
- passed to jQuery: `$()`, `find()`, `closest()`, `is()`, `not()`, `filter()` and the other traversal methods, `on()`,
  `off()` and `one()` with a selector, `appendTo()` and the like, `addClass()`, `removeClass()`, `toggleClass()` and
  `hasClass()`

Words with dots, such as `$("li.card")`, could also be a key or a file name. They only change if the class is already
known, which is one more reason to run stylesheets and markup first.

Processors keep a file's line endings: CRLF input gives CRLF output.

Inside a processor, get shortnames from the libraries (`Library`, exported from the package):

```ts
interface LibraryInstance {
  declare(name: string): string; // shortname for a selector defined in a stylesheet
  use(name: string): string; // shortname for a selector used in markup or scripts (counts a use)
  has(name: string): boolean;
  getAll(): string[]; // all shortnames
  getUnused(): string[]; // shortnames declared but never used
  getFullNames(): string[];
  getSize(): number;
  stats(): { size: number; unused: number };
  /** @deprecated use declare() (dontCount = true) or use() */
  get(name: string, dontCount?: boolean): string;
}
```

Shortnames are never generated when an ignore pattern matches them, and never `ad`, `ads` or `adv`, which ad
blockers hide. The id `top` keeps its name, because browsers scroll to the top of the page for `#top`; add `"!top"` to
`ignores.ids` to have it renamed.

### Template code

`html` leaves the code of server and client templates alone: `{{ … }}`, `{% … %}`, `<% … %>`, `<?php … ?>` and Smarty's
`{$x}`. The names around it are renamed:

```html
<li class="item {% if active %}open{% endif %} item-{{ id }}">
<li class="a {% if active %}b{% endif %} item-{{ id }}">
```

`item-{{ id }}` stays, because it isn't a whole name, and so do names inside the code, as in
`{{ active ? "open" : "" }}`. Add both to `ignores`, as `item-*` and `open`.

Attributes that the code writes are renamed as well, both in a tag, `<li<?php if ($active) echo ' class="open"' ?>>`, and
as a `class` argument, `{{ form.email(class="field") }}`.

### Bootstrap

`html` also rewrites the selectors in `data-target`, `data-parent` and `data-container`, and their `data-bs-*` forms.
Bootstrap's own scripts look up many classes by name, though, and Bootstrap 3 and 4 style their grid with
`[class*="col-"]`. Keep those names; most of Bootstrap's classes are still shortened. This list covers Bootstrap 3, 4 and 5:

```js
ignores: {
  classes: [
    // states
    "active", "collaps*", "disabled", "fade", "focus", "hid*", "in", "is-fixed", "open", "show*", "slide", "width",
    "{top,bottom,left,right,next,prev}",
    // components
    "{affix,bs-,carousel,drop,fixed-,list-group,modal,nav,offcanvas,popover,tooltip}*",
    "{alert,arrow,btn,close,item,panel,pointer-event,position-static,sticky-top,toast}",
    // the grid of Bootstrap 3 and 4
    "col-*",
  ],
},
```

### Limitations

The built-in processors are regex-based and don't parse JavaScript or HTML. They don't rename the names in these places, so
add them to `ignores`:

- names built at runtime: `"btn-" + size` or `` `btn-${size}` ``
- HTML in JavaScript strings: `el.innerHTML = '<p class="card">'` or `$('<p class="card">')`
- comparisons: `el.id === "main"`
- `setAttribute()`, and jQuery's `attr()` and `prop()`
- framework bindings: `:class`, `x-bind:class`, or `className` in JSX
- attribute selectors: `[class~="card"]` or `[id="main"]`
- selectors in the prelude of `@scope` and in `@supports selector()`

Some more things to know:

- `jsStrings` can't tell an element from another object, so `user.id = "main"` is renamed too.
- A link to `#about` is taken for a link to the element with that id. If it's a route of a single-page app, add it to
  `ignores.ids`.
- Names with escapes, such as Tailwind's `md:flex`, and non-ASCII names are left as they are everywhere, so they keep
  working but aren't shortened.
- `removeUnused` keeps a rule that contains nested rules, even if its class is unused.
- Pug isn't supported; compile it to HTML first.

## Migrating from 2.x

- Node.js 26.15 or later, and the package is an ES module. `require("shortercss")` still returns the class.
- Only `shortercss`, `shortercss/processors/*` and the 2.x `shortercss/dist/processors/*.js` paths can be
  imported. Import `Library` and the processors from the package root.
- Config paths resolve from the current working directory instead of the project root found by
  `app-root-path`; the 2.x form with a leading slash (`"/config/shortercss.config.js"`) still works. Config
  files must export an object with `processors`.
- `Library#get(name, dontCount)` is deprecated in favor of `declare(name)` and `use(name)`. `_library` and
  `_ignores` are private, `size` is read-only, and `getSize()` counts entries.
- Output changes, mostly bug fixes: minified CSS is renamed; declaration values (`url(…)`, `.5em`) are left alone;
  id references, more DOM calls and jQuery calls are mapped; class lists are split; inline scripts are no longer mapped
  twice; `removeUnused` no longer removes declarations shared with used selectors; the shortname sequence skips ignored
  and reserved names.
- Attributes in Pug files are no longer renamed. Compile Pug to HTML first.

## Use ShorterCSS with a task runner/bundler

- [gulp-shortercss](https://github.com/Matb85/gulp-shortercss) (archived) depends on `shortercss@^2`; point it at
  this version with a pnpm override:

  ```yaml
  # pnpm-workspace.yaml
  overrides:
    shortercss: https://github.com/shim128/shortercss/releases/download/v3.0.0/shortercss-3.0.0.tgz
  ```

## Contributing

Sure, if you think you can improve this project, go ahead! Use [TypeScript][1] and follow the
[Conventional Commits specification][2].

```sh
pnpm install
pnpm check     # format, lint and type-check (Vite+)
pnpm test      # unit and characterization tests
pnpm build     # dist/ (vp pack)
pnpm test:dist # the built package as CommonJS and ES module consumers
pnpm release   # bump the version, update CHANGELOG.md and tag
```

Upgrade `vite-plus` and `@vitest/coverage-v8` together: the coverage provider must match the Vitest version that
Vite+ bundles.

[1]: https://www.typescriptlang.org/
[2]: https://www.conventionalcommits.org/en/v1.0.0/
