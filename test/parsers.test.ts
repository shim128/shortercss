// Checks the processors against real parsers on real files, because the expressions in src/ can't judge themselves.
// tailwind.css and tailwind.min.css are Tailwind 4 output: nearly every name in them has escapes.
import { findAll, generate, parse, type ClassSelector, type CssNode, type IdSelector } from "css-tree";
import { describe, expect, test } from "vite-plus/test";
import { css, removeUnused, type Library } from "../src/index.ts";
import { fixture, fresh } from "./helpers.ts";

// Names that get renamed, written out rather than imported from src/ so that a mistake there can't hide here.
// Matches "card" and "-card_2"; rejects "md\:flex" and "3col".
// https://regex101.com/?flavor=javascript&regex=%5E-%3F%5B_a-zA-Z%5D%5B%5Cw-%5D%2A%24&flags=gm&testString=card%0A-card_2%0Amd%5C%3Aflex%0A3col
const plainName = /^-?[_a-zA-Z][\w-]*$/;

const isNamed = (node: CssNode): node is ClassSelector | IdSelector =>
  node.type === "ClassSelector" || node.type === "IdSelector";

const parseStylesheet = (stylesheet: string): CssNode =>
  parse(stylesheet, {
    positions: true,
    // Values and at-rule preludes hold no selectors that css renames, and css-tree can't parse all of Tailwind's.
    parseValue: false,
    parseAtrulePrelude: false,
    onParseError: (error) => {
      throw error;
    },
  });

/** The stylesheet with every plain class and id selector that css-tree finds renamed in place. */
function renameSelectors(stylesheet: string, classLibrary: Library, idLibrary: Library): string {
  return findAll(parseStylesheet(stylesheet), isNamed)
    .filter(isNamed)
    .filter((node) => plainName.test(node.name))
    .reduceRight((text, { type, name, loc }) => {
      if (!loc) throw new Error(`css-tree gave no position for ${name}`);
      const shortname = (type === "ClassSelector" ? classLibrary : idLibrary).declare(name);
      return text.slice(0, loc.start.offset + 1) + shortname + text.slice(loc.end.offset);
    }, stylesheet);
}

interface Selector {
  text: string;
  /** The classes it can't match without: those outside `:is()`, `:not()` and the like. */
  needs: string[];
}

/** Every selector of every style rule, in order. */
function readSelectors(stylesheet: string): Selector[] {
  return findAll(parseStylesheet(stylesheet), (node) => node.type === "Rule")
    .flatMap((rule) => (rule.type === "Rule" && rule.prelude.type === "SelectorList" ? [...rule.prelude.children] : []))
    .map((selector) => ({
      text: generate(selector),
      needs:
        selector.type === "Selector"
          ? [...selector.children].filter((node) => node.type === "ClassSelector").map((node) => node.name)
          : [],
    }));
}

/** As in a large project, the shortnames that Tailwind's names start with (sm, md, lg) belong to unused classes. */
function crowdedLibraries(): { cl: Library; il: Library } {
  const { cl, il } = fresh();
  const enoughToReachThem = 600;
  const shortnames = Array.from({ length: enoughToReachThem }, (_, i) => cl.declare(`elsewhere-${i}`));
  expect(shortnames).toEqual(expect.arrayContaining(["sm", "md", "lg"]));
  return { cl, il };
}

describe.each(["site.css", "tailwind.css", "tailwind.min.css"])("%s", (file) => {
  const stylesheet = fixture(file);

  test("css renames every plain class and id selector, and nothing else", () => {
    const { cl, il } = fresh();
    const reduced = css(stylesheet, cl, il);
    expect(cl.size).toBeGreaterThan(0);
    expect(reduced).toBe(renameSelectors(stylesheet, cl, il));
  });

  test("removeUnused removes every selector that needs an unused class, and no other", () => {
    const { cl: classes, il: ids } = fresh();
    css(stylesheet, classes, ids);
    // Each class of the stylesheet is the unused one in turn.
    classes.getFullNames().forEach((unusedName) => {
      const { cl, il } = crowdedLibraries();
      const reduced = css(stylesheet, cl, il);
      classes
        .getFullNames()
        .filter((name) => name !== unusedName)
        .forEach((name) => cl.use(name));

      const unused = new Set(cl.getUnused());
      const alive = readSelectors(reduced).filter(({ needs }) => !needs.some((name) => unused.has(name)));
      expect(readSelectors(removeUnused(reduced, cl, il)), `without ${unusedName}`).toEqual(alive);
    });
  });
});
