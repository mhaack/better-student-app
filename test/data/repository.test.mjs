// The repository's write calls: what they send and which cache they clear.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import { clearCache } from "../../public/js/data/cache.js";
import {
  fetchAnnouncements,
  fetchCurrentTimetable,
  fetchDayPlans,
  fetchGrades,
  fetchNotifications,
  markGradeRead,
  markNotificationRead,
} from "../../public/js/data/repository.js";
import { storeAccount } from "../../public/js/state/children.js";
import { MIA, PAUL } from "../support/children.mjs";
import { memoryWindow } from "../support/storage.mjs";

const FEED = [
  {
    id: "9611ee97-e230-4baa-a87f-d7ffe873a34b",
    notification_type: "grade",
    action: "updated",
    created_at: "2026-10-19",
    read_at: null,
    grade: { id: 70482217, student_id: 7, collection: { subject_id: 68 } },
    data: { subject_name: "Geschichte", collection_name: "History Flash mdl." },
  },
];

// The student each request asked for.
let queries = [];

/** Records every request; GETs return the feed, POSTs return a body with personal data. */
function stubApi() {
  const calls = [];
  mock.method(globalThis, "fetch", async (url, init = {}) => {
    calls.push({ path: new URL(url).pathname, method: init.method ?? "GET" });
    queries.push(new URL(url).searchParams.get("filter[student]"));
    const body = init.method === "POST" ? { data: { notifiable: { email: "eltern@example.invalid" } } } : { data: FEED };
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  });
  return calls;
}

beforeEach(() => {
  clearCache();
  queries = [];
});
afterEach(() => {
  mock.restoreAll();
  delete globalThis.window;
});

describe("cache keys", () => {
  const routes = {
    fetchCurrentTimetable: (id) => fetchCurrentTimetable(id),
    fetchDayPlans: (id) => fetchDayPlans(id, "2026-12-21", "2026-12-25"),
    fetchAnnouncements: (id) => fetchAnnouncements(id),
  };
  for (const [name, load] of Object.entries(routes)) {
    test(`${name} keeps two children apart and reuses one child's answer`, async () => {
      const calls = stubApi();
      await load(7);
      await load(8);
      await load(7);
      assert.equal(calls.length, 2);
    });

    test(`${name} asks for the child only when there are several`, async () => {
      stubApi();
      await load(7);
      globalThis.window = memoryWindow();
      storeAccount([MIA, PAUL], "guardian");
      await load(8);
      assert.deepEqual(queries, [null, "8"]);
    });
  }
});

describe("markNotificationRead", () => {
  test("posts to the entry's read route", async () => {
    const calls = stubApi();
    await markNotificationRead("9611ee97-e230-4baa-a87f-d7ffe873a34b");
    assert.deepEqual(calls, [
      { path: "/api/notifications/9611ee97-e230-4baa-a87f-d7ffe873a34b/read", method: "POST" },
    ]);
  });

  test("makes the next feed read hit the API again", async () => {
    const calls = stubApi();
    await fetchNotifications();
    await markNotificationRead("9611ee97-e230-4baa-a87f-d7ffe873a34b");
    await fetchNotifications();
    assert.equal(calls.filter((c) => c.method === "GET").length, 2);
  });

  test("returns nothing from the response", async () => {
    stubApi();
    assert.equal(await markNotificationRead("9611ee97-e230-4baa-a87f-d7ffe873a34b"), undefined);
  });
});

describe("markGradeRead", () => {
  test("posts to the grade's read route", async () => {
    const calls = stubApi();
    await markGradeRead(70482217);
    assert.deepEqual(calls, [{ path: "/api/grades/70482217/read", method: "POST" }]);
  });

  test("makes the next grades read hit the API again", async () => {
    const calls = stubApi();
    await fetchGrades(7, { scale: "points_0_15" });
    await markGradeRead(70482217);
    await fetchGrades(7, { scale: "points_0_15" });
    assert.equal(calls.filter((c) => c.method === "GET" && c.path === "/api/grades").length, 2);
  });
});
