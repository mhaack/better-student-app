// Which five days the Stundenplan shows.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { gridDates } from "../../public/js/data/stundenplan.js";
import { isoDate } from "../../public/js/data/repository.js";

const tuesday = new Date(2025, 11, 23);
const iso = (dates) => dates.map(isoDate);

describe("gridDates", () => {
  test("shows the calendar week outside the Ferien", () => {
    assert.deepEqual(iso(gridDates(tuesday, 0, false)), [
      "2025-12-22", "2025-12-23", "2025-12-24", "2025-12-25", "2025-12-26",
    ]);
  });

  test("shows the next five weekdays from today during the Ferien", () => {
    assert.deepEqual(iso(gridDates(tuesday, 0, true)), [
      "2025-12-23", "2025-12-24", "2025-12-25", "2025-12-26", "2025-12-29",
    ]);
    assert.equal(isoDate(gridDates(tuesday, 1, true)[0]), "2025-12-30");
  });
});
