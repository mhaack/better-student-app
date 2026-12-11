// Akzentfarbe under Mehr › Einstellungen: a row with a pill that opens a single-select sheet.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { accentRow, accentSheet } from "../../public/js/components/accent-picker.js";

const OPTIONS = [
  { value: "rost", label: "Rost", isDefault: true },
  { value: "gruen", label: "Grün" },
  { value: "pink", label: "Pink" },
];

/** The radio rows' value, checked state and tab stop, in document order. */
function radios(html) {
  return [...html.matchAll(/role="radio" class="ac-row" data-value="(\w+)" aria-checked="(\w+)" tabindex="(-?\d)"/g)].map(
    ([, value, checked, tabindex]) => ({ value, checked: checked === "true", tabindex: Number(tabindex) })
  );
}

describe("accentRow", () => {
  test("is one button that announces the sheet it opens", () => {
    const html = accentRow(OPTIONS, "gruen");
    assert.match(html, /^\s*<button type="button" class="settings-row ac-setting" aria-haspopup="dialog"/);
  });

  test("names the current color in the pill", () => {
    assert.ok(accentRow(OPTIONS, "gruen").includes('<span class="ac-pill__name" data-accent-name>Grün</span>'));
  });

  test("falls back to the first color for a value it doesn't offer", () => {
    assert.ok(accentRow(OPTIONS, "lila").includes("data-accent-name>Rost</span>"));
  });
});

describe("accentSheet", () => {
  test("is a dialog labelled Akzentfarbe", () => {
    const html = accentSheet(OPTIONS, "rost");
    assert.ok(html.includes('role="dialog" aria-modal="true" aria-labelledby="ac-title"'));
    assert.ok(html.includes('<h2 id="ac-title" class="detail-title sf-title">Akzentfarbe</h2>'));
  });

  test("lists every color in order and checks only the current one, the single tab stop", () => {
    assert.deepEqual(radios(accentSheet(OPTIONS, "gruen")), [
      { value: "rost", checked: false, tabindex: -1 },
      { value: "gruen", checked: true, tabindex: 0 },
      { value: "pink", checked: false, tabindex: -1 },
    ]);
  });

  test("marks only the default color as Standard", () => {
    const html = accentSheet(OPTIONS, "pink");
    assert.equal(html.match(/· Standard/g)?.length, 1);
    assert.match(html, /Rost<span class="ac-note"> · Standard<\/span>/);
  });

  test("shows each color's own squares", () => {
    const html = accentSheet(OPTIONS, "rost");
    for (const { value } of OPTIONS) {
      assert.ok(html.includes(`<span class="ac-squares ac-squares--row" data-accent="${value}" aria-hidden="true">`));
    }
  });

  test("explains the two squares in a legend", () => {
    const html = accentSheet(OPTIONS, "rost");
    assert.ok(html.includes("hell · Sonstige"));
    assert.ok(html.includes("dunkel · Klassenarbeiten, Akzent"));
  });

  test("closes with Fertig", () => {
    assert.ok(accentSheet(OPTIONS, "rost").includes('<button type="button" class="button-primary sf-apply ac-done">Fertig</button>'));
  });
});
