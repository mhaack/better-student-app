// The person icon and the sheet with one row per child.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  childButton,
  childButtonLabel,
  childSheet,
  hasNewsElsewhere,
} from "../../public/js/components/child-switcher.js";
import { CLARA, MIA, PAUL } from "../support/children.mjs";

describe("childButtonLabel", () => {
  test("names the selected child", () => {
    assert.equal(childButtonLabel("Mia"), "Kind wechseln, Mia ausgewählt");
  });

  test("says what the dot means", () => {
    assert.equal(childButtonLabel("Mia", true), "Kind wechseln, Mia ausgewählt, Neues bei einem anderen Kind");
  });
});

describe("childButton", () => {
  test("announces the sheet it opens", () => {
    assert.match(childButton([MIA, PAUL], MIA), /aria-haspopup="dialog" aria-label="Kind wechseln, Mia ausgewählt"/);
  });

  test("is nothing without a selected child", () => {
    assert.equal(childButton([], null), "");
  });
});

describe("childSheet", () => {
  test("lists the children in order and marks only the selected one", () => {
    const rows = [...childSheet([MIA, PAUL, CLARA], 8).matchAll(/data-child-id="(\d+)"( aria-current="true")?/g)];
    assert.deepEqual(rows.map(([, id, current]) => [id, Boolean(current)]), [["7", false], ["8", true], ["9", false]]);
  });

  test("shows name and class", () => {
    const html = childSheet([MIA, CLARA], 7);
    assert.ok(html.includes("Mia Muster"));
    assert.ok(html.includes("Klasse 9b"));
    assert.ok(html.includes(">11BIO – Tutorenkurs<"));
  });

  test("escapes names", () => {
    assert.ok(childSheet([{ ...MIA, lastName: "<b>" }, PAUL], 7).includes("Mia &lt;b&gt;"));
  });
});

describe("hasNewsElsewhere", () => {
  test("ignores the selected child's own entries", () => {
    assert.equal(hasNewsElsewhere(new Map([[7, 4], [8, 0]]), 7), false);
    assert.equal(hasNewsElsewhere(new Map([[7, 4], [8, 1]]), 7), true);
  });

  test("is false when the counts didn't load", () => {
    assert.equal(hasNewsElsewhere(new Map(), 7), false);
  });
});
