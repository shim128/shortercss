// The libraries that older projects build on: jQuery and Bootstrap.
import { describe, expect, test } from "vite-plus/test";
import { css, html, jsStrings } from "../src/index.ts";
import { fresh } from "./helpers.ts";

// `card` shortens to a, `open` to b and the id `main` to a.
const stylesheet = ".card{x:y}.open{x:y}#main{x:y}";

describe("Bootstrap", () => {
  test.each([
    ['<button data-toggle="modal" data-target="#main">', '<button data-toggle="modal" data-target="#a">'],
    [
      '<button data-bs-toggle="collapse" data-bs-target=".card">',
      '<button data-bs-toggle="collapse" data-bs-target=".a">',
    ],
    [
      '<a data-toggle="collapse" data-parent="#main" href="#main">',
      '<a data-toggle="collapse" data-parent="#a" href="#a">',
    ],
    ['<div data-bs-parent="#main .card">', '<div data-bs-parent="#a .a">'],
    ['<b data-toggle="tooltip" data-container="#main">', '<b data-toggle="tooltip" data-container="#a">'],
    [
      '<b data-bs-toggle="tooltip" data-bs-custom-class="card open">',
      '<b data-bs-toggle="tooltip" data-bs-custom-class="a b">',
    ],
  ])("maps the selectors in %s", (input, output) => {
    const { cl, il } = fresh();
    css(stylesheet, cl, il);
    expect(html(input, cl, il)).toBe(output);
  });

  test.each(['<b data-container="body">', '<b data-target="search.input">', '<b data-target="{{ open }}">'])(
    "leaves %s alone",
    (input) => {
      const { cl, il } = fresh();
      css(stylesheet, cl, il);
      expect(html(input, cl, il)).toBe(input);
    },
  );
});

describe("jQuery", () => {
  test.each([
    ['$(".card > #main")', '$(".a > #a")'],
    ['jQuery(".card", context)', 'jQuery(".a", context)'],
    ['this.$(".card")', 'this.$(".a")'],
    ['$("#main").find(".card").closest(".open")', '$("#a").find(".a").closest(".b")'],
    ['$(el).children(".card").not(".open").filter(":visible")', '$(el).children(".a").not(".b").filter(":visible")'],
    ['if ($(el).is(".open, .card")) {}', 'if ($(el).is(".b, .a")) {}'],
    ['$(el).nextUntil(".card", ".open")', '$(el).nextUntil(".a", ".b")'],
    ['$("<li>").appendTo("#main")', '$("<li>").appendTo("#a")'],
    ['$(el).on("click.card", ".card", function () {})', '$(el).on("click.card", ".a", function () {})'],
    ['$(el).off("click", ".card").one("click", ".open", f)', '$(el).off("click", ".a").one("click", ".b", f)'],
    ['$(el).addClass("card open").removeClass("card")', '$(el).addClass("a b").removeClass("a")'],
    ['$(el).toggleClass("open", !$(el).hasClass("open"))', '$(el).toggleClass("b", !$(el).hasClass("b"))'],
    ['$(function () { $(".card").hide(); })', '$(function () { $(".a").hide(); })'],
    ['$("#" + id + " .card")', '$("#" + id + " .a")'],
    ["$(\"a.card[href='/home']\")", "$(\"a.a[href='/home']\")"],
    ['$("li.card")', '$("li.a")'],
  ])("maps the names in %s", (input, output) => {
    const { cl, il } = fresh();
    css(stylesheet, cl, il);
    expect(jsStrings(input, cl, il)).toBe(output);
  });

  // The functions share their names with other libraries, and a bundler can name anything `$`.
  test.each([
    `$("<li class='card'>")`,
    '$("/api/list.card")',
    '$("errors.missing")',
    'state.matches("checkout.payment")',
    '$(el).trigger("card.open")',
    '$(el).data("bs.card")',
    '$(el).on("show.card", handler)',
    'find(".card")',
    'a$(".card")',
    'names.has(".card")',
  ])("leaves %s alone", (input) => {
    const { cl, il } = fresh();
    css(stylesheet, cl, il);
    expect(jsStrings(input, cl, il)).toBe(input);
  });
});
