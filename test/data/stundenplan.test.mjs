// The Stundenplan's week, with `fetch` stubbed.
import assert from "node:assert/strict";
import { afterEach, describe, mock, test } from "node:test";
import { getStundenplanData } from "../../public/js/data/stundenplan.js";

afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

function stubApi(noSchoolDates) {
  mock.method(globalThis, "fetch", async (url) => {
    const data = String(url).includes("time-tables") ? { no_school_dates: noSchoolDates, lessons: [] } : [];
    const body = String(url).includes("schulferien") ? [] : { data };
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) };
  });
}

describe("getStundenplanData", () => {
  test("keeps Monday to Friday during the Ferien", async () => {
    mock.timers.enable({ apis: ["Date"], now: new Date(2025, 11, 23, 10) });
    stubApi([
      "2025-12-22", "2025-12-23", "2025-12-24", "2025-12-25", "2025-12-26",
      "2025-12-29", "2025-12-30", "2025-12-31", "2026-01-01", "2026-01-02",
    ]);
    const { days, holiday } = await getStundenplanData();
    assert.deepEqual(days.map((d) => d.iso), [
      "2025-12-22", "2025-12-23", "2025-12-24", "2025-12-25", "2025-12-26",
    ]);
    assert.equal(holiday.firstSchoolDay, "2026-01-05");
  });
});
