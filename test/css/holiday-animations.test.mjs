// The pictures' hi-* groups and the stylesheet that moves them have to match.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { ILLUSTRATIONS } from "../../public/js/components/holiday-illustrations.js";

const read = (path) => readFileSync(new URL(`../../public/${path}`, import.meta.url), "utf8");
const cssPath = "css/holiday-animations.css";
const css = existsSync(new URL(`../../public/${cssPath}`, import.meta.url)) ? read(cssPath) : "";
const used = new Set(Object.values(ILLUSTRATIONS).join("").match(/\bhi-[a-z0-9-]+/g));

describe("holiday animations", () => {
  test("every picture has moving parts", () => {
    for (const [name, svg] of Object.entries(ILLUSTRATIONS)) assert.match(svg, /class="hi-/, name);
  });

  test("every class in the pictures has a rule, and the page loads it", () => {
    for (const name of used) assert.match(css, new RegExp(`\\.${name}\\s*\\{`), name);
    assert.match(read("index.html"), /href="\/css\/holiday-animations\.css"/);
  });

  test("nothing moves unless motion is welcome", () => {
    const start = css.indexOf("@media (prefers-reduced-motion: no-preference)");
    const end = css.indexOf("\n}\n", start);
    assert.ok(start >= 0 && end > start);
    assert.doesNotMatch(css.slice(0, start) + css.slice(end), /animation(-[a-z]+)?\s*:/);
  });
});
