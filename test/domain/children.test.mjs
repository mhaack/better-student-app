// Who may switch between children, and how a child is named.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  classLabel,
  fullName,
  resolveSelectedId,
  shortName,
  switchableChildren,
} from "../../public/js/domain/children.js";
import { CLARA, MIA, PAUL } from "../support/children.mjs";

describe("switchableChildren", () => {
  test("offers a guardian all children in the API's order", () => {
    assert.deepEqual(switchableChildren([PAUL, MIA], "guardian"), [PAUL, MIA]);
  });

  test("offers nothing to a guardian of one child", () => {
    assert.deepEqual(switchableChildren([MIA], "guardian"), []);
  });

  test("offers nothing to students, teachers and unknown roles", () => {
    for (const role of ["student", "teacher", null]) assert.deepEqual(switchableChildren([MIA, PAUL], role), []);
  });
});

describe("resolveSelectedId", () => {
  test("keeps a stored child the account still has", () => {
    assert.equal(resolveSelectedId([MIA, PAUL], 8), 8);
  });

  test("falls back to the first child", () => {
    assert.equal(resolveSelectedId([MIA, PAUL], 99), 7);
    assert.equal(resolveSelectedId([MIA, PAUL], null), 7);
  });

  test("is null without students", () => {
    assert.equal(resolveSelectedId([], 7), null);
  });
});

describe("fullName", () => {
  test("joins first and last name", () => {
    assert.equal(fullName(MIA), "Mia Muster");
  });

  test("uses the official first name when the nickname is blank", () => {
    assert.equal(fullName({ ...MIA, firstName: "" }), "Mia Muster");
  });
});

describe("shortName", () => {
  test("is the first name", () => {
    assert.equal(shortName(MIA, [MIA, PAUL]), "Mia");
  });

  test("is the full name when siblings share the first name", () => {
    const other = { ...PAUL, firstName: "Mia", lastName: "Beispiel" };
    assert.equal(shortName(other, [MIA, other]), "Mia Beispiel");
  });
});

describe("classLabel", () => {
  test("puts Klasse before a short class name", () => {
    assert.equal(classLabel("9b"), "Klasse 9b");
    assert.equal(classLabel("10"), "Klasse 10");
    assert.equal(classLabel("7/2"), "Klasse 7/2");
  });

  test("leaves other names as they are", () => {
    assert.equal(classLabel(CLARA.className), "11BIO – Tutorenkurs");
    assert.equal(classLabel(""), "");
  });
});
