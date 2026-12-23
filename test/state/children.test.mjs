// The stored children, role and selection of an account.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { clearSession, getRole, getSelectedStudentId } from "../../public/js/state/auth-store.js";
import { getChildren, getSelectedChild, selectChild, storeAccount } from "../../public/js/state/children.js";
import { MIA, PAUL } from "../support/children.mjs";
import { memoryWindow } from "../support/storage.mjs";

beforeEach(() => {
  globalThis.window = memoryWindow();
});

afterEach(() => {
  delete globalThis.window;
});

describe("storeAccount", () => {
  test("selects the first child on the first start", () => {
    assert.equal(storeAccount([MIA, PAUL], "guardian"), true);
    assert.equal(getSelectedChild().id, 7);
  });

  test("keeps the selected child and reports no change", () => {
    storeAccount([MIA, PAUL], "guardian");
    selectChild(8);
    assert.equal(storeAccount([MIA, PAUL], "guardian"), false);
    assert.equal(getSelectedStudentId(), 8);
  });

  test("falls back to the first child when the selected one is gone", () => {
    storeAccount([MIA, PAUL], "guardian");
    selectChild(8);
    assert.equal(storeAccount([MIA], "guardian"), true);
    assert.equal(getSelectedStudentId(), 7);
  });

  test("keeps the known role when this time it didn't load", () => {
    storeAccount([MIA, PAUL], "guardian");
    storeAccount([MIA, PAUL], null);
    assert.equal(getRole(), "guardian");
  });
});

describe("getChildren", () => {
  test("is empty for a student account", () => {
    storeAccount([MIA], "student");
    assert.deepEqual(getChildren(), []);
  });

  test("is empty after logging out", () => {
    storeAccount([MIA, PAUL], "guardian");
    clearSession();
    assert.deepEqual(getChildren(), []);
    assert.equal(getSelectedStudentId(), null);
  });
});

describe("getSelectedChild", () => {
  test("is null with one child, so no name is shown", () => {
    storeAccount([MIA], "guardian");
    assert.equal(getSelectedChild(), null);
  });
});

describe("selectChild", () => {
  test("switches to another child of the account", () => {
    storeAccount([MIA, PAUL], "guardian");
    assert.equal(selectChild(8), true);
    assert.equal(getSelectedChild().id, 8);
  });

  test("refuses the current child and one the account doesn't have", () => {
    storeAccount([MIA, PAUL], "guardian");
    assert.equal(selectChild(7), false);
    assert.equal(selectChild(99), false);
    assert.equal(getSelectedStudentId(), 7);
  });
});
