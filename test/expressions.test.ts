// Above every expression is a link that opens it in regex101. When an expression changes, this fails and shows the new
// link to paste; the examples are kept.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";
import * as expressions from "../src/utils/expressions.ts";

const source = readFileSync(new URL("../src/utils/expressions.ts", import.meta.url), "utf8");

// A link with the name of the expression under it.
// Matches "// https://regex101.com/?regex=a\nexport const b" → ("https://regex101.com/?regex=a", "b"); rejects "const b".
// https://regex101.com/?flavor=javascript&regex=%5E%5C%2F%5C%2F%20%28https%3A%5C%2F%5C%2Fregex101%5C.com%5C%2F%5CS%2B%29%5Cnexport%20const%20%28%5Cw%2B%29&flags=gm&testString=%2F%2F%20https%3A%2F%2Fregex101.com%2F%3Fregex%3Da%0Aexport%20const%20b
const linkedExpression = /^\/\/ (https:\/\/regex101\.com\/\S+)\nexport const (\w+)/gm;

const links = new Map(Array.from(source.matchAll(linkedExpression), ([, link = "", name = ""]) => [name, link]));

// The characters that encodeURIComponent leaves alone, but that end a link in some editors. Matches "(" and "*"; rejects "a".
// https://regex101.com/?flavor=javascript&regex=%5B%21%27%28%29%2A%5D&flags=g&testString=%28%2A%0Aa
const unencoded = /[!'()*]/g;

const hexadecimal = 16;
const encode = (text: string): string =>
  encodeURIComponent(text).replace(
    unencoded,
    (character) => `%${character.charCodeAt(0).toString(hexadecimal).toUpperCase()}`,
  );

function testerLink({ source: pattern, flags }: RegExp, examples: string): string {
  const query = { flavor: "javascript", regex: pattern, flags, testString: examples };
  return `https://regex101.com/?${Object.entries(query)
    .map(([key, value]) => `${key}=${encode(value)}`)
    .join("&")}`;
}

describe("expressions", () => {
  test.each(Object.entries(expressions))("the link of %s opens the expression as it is", (name, expression) => {
    const link = links.get(name) ?? "";
    const examples = link ? (new URL(link).searchParams.get("testString") ?? "") : "";
    expect(link).toBe(testerLink(expression, examples));
    expect(examples).not.toBe("");
  });
});
