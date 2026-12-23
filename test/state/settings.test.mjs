// Device-local preferences; a broken or missing storage falls back to the defaults.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import {
  getAccent,
  getCutoffHour,
  getGradeChart,
  getGradeUnit,
  getThemePreference,
  setAccent,
  setCutoffHour,
  setGradeChart,
  setGradeUnit,
  setThemePreference,
} from "../../public/js/state/settings.js";
import { selectChild, storeAccount } from "../../public/js/state/children.js";
import { MIA, PAUL } from "../support/children.mjs";
import { memoryStorage, memoryWindow } from "../support/storage.mjs";

beforeEach(() => {
  globalThis.window = { localStorage: memoryStorage() };
});

afterEach(() => {
  delete globalThis.window;
});

describe("getGradeChart", () => {
  test("defaults to bars", () => {
    assert.equal(getGradeChart(), "bar");
  });

  test("ignores a stored value it doesn't offer", () => {
    window.localStorage.setItem("schulblick.gradeChart", "torte");
    assert.equal(getGradeChart(), "bar");
  });

  test("falls back to bars when storage throws", () => {
    globalThis.window = {
      get localStorage() {
        throw new Error("blocked");
      },
    };
    assert.equal(getGradeChart(), "bar");
  });
});

describe("setGradeChart", () => {
  test("remembers the donut", () => {
    setGradeChart("donut");
    assert.equal(getGradeChart(), "donut");
  });

  test("doesn't throw without storage", () => {
    globalThis.window = {
      get localStorage() {
        throw new Error("blocked");
      },
    };
    assert.doesNotThrow(() => setGradeChart("donut"));
  });
});

describe("getGradeUnit", () => {
  test("defaults to points", () => {
    assert.equal(getGradeUnit(), "points");
  });

  test("ignores a stored value it doesn't offer", () => {
    window.localStorage.setItem("schulblick.gradeUnit", "prozent");
    assert.equal(getGradeUnit(), "points");
  });
});

describe("setGradeUnit", () => {
  test("remembers the converted Noten", () => {
    setGradeUnit("notes");
    assert.equal(getGradeUnit(), "notes");
  });
});

describe("getAccent", () => {
  test("defaults to Rost", () => {
    assert.equal(getAccent(), "rost");
  });

  test("ignores a stored color it doesn't offer", () => {
    window.localStorage.setItem("schulblick.accent", "lila");
    assert.equal(getAccent(), "rost");
  });
});

describe("setAccent", () => {
  test("remembers Petrol", () => {
    setAccent("petrol");
    assert.equal(getAccent(), "petrol");
  });

  test("remembers Pink", () => {
    setAccent("pink");
    assert.equal(getAccent(), "pink");
  });
});

describe("settings per child", () => {
  const SETTINGS = [
    ["accent", getAccent, setAccent, "pflaume", "petrol"],
    ["theme", getThemePreference, setThemePreference, "light", "dark"],
    ["cutoff hour", getCutoffHour, setCutoffHour, 18, 20],
    ["grade chart", getGradeChart, setGradeChart, "bar", "donut"],
    ["grade unit", getGradeUnit, setGradeUnit, "points", "notes"],
  ];

  beforeEach(() => {
    globalThis.window = memoryWindow();
  });

  for (const [name, get, set, shared, own] of SETTINGS) {
    test(`${name}: a child starts with today's value and changes only its own`, () => {
      set(shared);
      storeAccount([MIA, PAUL], "guardian");
      assert.equal(get(), shared);
      set(own);
      assert.equal(get(), own);
      selectChild(PAUL.id);
      assert.equal(get(), shared);
      selectChild(MIA.id);
      assert.equal(get(), own);
    });
  }

  for (const [who, students, role] of [
    ["a parent of one child", [MIA], "guardian"],
    ["a student", [MIA], "student"],
  ]) {
    test(`${who} stores under bs.<id>.<setting> too`, () => {
      window.localStorage.setItem("schulblick.accent", "pflaume");
      storeAccount(students, role);
      assert.equal(getAccent(), "pflaume");
      setAccent("petrol");
      assert.equal(window.localStorage.getItem(`bs.${MIA.id}.accent`), "petrol");
      assert.equal(window.localStorage.getItem("schulblick.accent"), "pflaume");
    });
  }

  test("stores a child's value under bs.<id>.<setting>", () => {
    storeAccount([MIA, PAUL], "guardian");
    setAccent("petrol");
    assert.equal(window.localStorage.getItem(`bs.${MIA.id}.accent`), "petrol");
  });

  test("a child keeps its settings when the sibling leaves the account", () => {
    storeAccount([MIA, PAUL], "guardian");
    setAccent("petrol");
    storeAccount([MIA], "guardian");
    assert.equal(getAccent(), "petrol");
    setAccent("pink");
    assert.equal(getAccent(), "pink");
  });
});
