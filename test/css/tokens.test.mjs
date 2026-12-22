// The holiday colors follow the accent: every palette needs all of them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const css = readFileSync(new URL("../../public/css/tokens.css", import.meta.url), "utf8");
const NAMES = [
  "surface", "border", "accent", "text", "heading", "track", "sun",
  "hill-back", "snow", "ground", "shape-dark", "shape-mid", "flake",
];

describe("holiday colors", () => {
  for (const accent of ["rost", "pflaume", "gruen", "petrol", "pink"]) {
    test(`${accent} defines a light and a dark set`, () => {
      const palette = css.match(new RegExp(`\\[data-accent="${accent}"\\] \\{([^}]*)\\}`))[1];
      for (const name of NAMES) {
        assert.match(palette, new RegExp(`--a-h-${name}:`));
        assert.match(palette, new RegExp(`--a-d-h-${name}:`));
      }
    });
  }

  test("light, dark and system dark all read the palette", () => {
    for (const name of NAMES) {
      assert.equal(css.split(`--holiday-${name}: var(--a-h-${name});`).length - 1, 1);
      assert.equal(css.split(`--holiday-${name}: var(--a-d-h-${name});`).length - 1, 2);
    }
  });
});
