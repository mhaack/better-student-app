// The holiday state of Heute and Plan: when it applies and what it counts.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { freeDayName, heuteDayOff, heuteHoliday, holidayAround, schoolCalendar } from "../../public/js/domain/holidays.js";

const ferien = (name, from, to) => ({ name, from, to });
const winter = schoolCalendar([], [ferien("Weihnachtsferien", "2025-12-22", "2026-01-06")]);
const autumn = schoolCalendar([], [ferien("Herbstferien", "2025-10-06", "2025-10-17")]);

describe("schoolCalendar", () => {
  test("closes the weekdays of official Ferien the school's list misses", () => {
    const calendar = schoolCalendar(["2025-12-22"], [ferien("Weihnachtsferien", "2025-12-20", "2025-12-24")]);
    assert.deepEqual(calendar.closed, ["2025-12-22", "2025-12-23", "2025-12-24"]);
  });
});

describe("freeDayName", () => {
  test("names a Ferien day, a single Feiertag and an unnamed free day", () => {
    const calendar = schoolCalendar(["2026-02-16", "2026-05-15"], [ferien("Weihnachtsferien", "2025-12-22", "2026-01-06")]);
    assert.equal(freeDayName(calendar, "2025-12-25"), "Weihnachtsferien");
    assert.equal(freeDayName(calendar, "2026-02-16"), "Rosenmontag");
    assert.equal(freeDayName(calendar, "2026-05-15"), "Beweglicher Ferientag");
  });

  test("is null on a school day", () => {
    assert.equal(freeDayName(winter, "2026-01-07"), null);
  });
});

describe("holidayAround", () => {
  test("finds the school days around the break and trims its weekends", () => {
    assert.deepEqual(holidayAround(winter, "2025-12-28"), {
      name: "Weihnachtsferien",
      from: "2025-12-22",
      to: "2026-01-06",
      lastSchoolDay: "2025-12-19",
      firstSchoolDay: "2026-01-07",
    });
  });

  test("a single day off right after the Ferien moves the first school day", () => {
    const calendar = schoolCalendar(["2025-10-20"], [ferien("Herbstferien", "2025-10-06", "2025-10-17")]);
    assert.equal(holidayAround(calendar, "2025-10-10").firstSchoolDay, "2025-10-21");
  });

  test("is null for a single day off and for a plain weekend", () => {
    assert.equal(holidayAround(schoolCalendar(["2026-02-16"]), "2026-02-16"), null);
    assert.equal(holidayAround(winter, "2025-12-13"), null);
  });

  test("a one-day official Ferien entry is a single day off", () => {
    const calendar = schoolCalendar([], [ferien("Pfingstferien", "2026-05-15", "2026-05-15")]);
    assert.equal(holidayAround(calendar, "2026-05-15"), null);
  });
});

describe("heuteHoliday", () => {
  const state = (calendar, iso, pastCutoff = false) => heuteHoliday(calendar, iso, pastCutoff);

  test("starts at the Tageswechsel on the last school day", () => {
    assert.equal(state(winter, "2025-12-19", false), null);
    assert.equal(state(winter, "2025-12-19", true).daysLeft, 19);
    assert.equal(state(winter, "2025-12-19", true).progress, 0);
  });

  test("counts calendar days and fills the bar", () => {
    const holiday = state(winter, "2025-12-23");
    assert.equal(holiday.daysLeft, 15);
    assert.equal(holiday.progress, 1 / 16);
    assert.equal(holiday.name, "Weihnachtsferien");
  });

  test("ends at the Tageswechsel on the day before school starts", () => {
    assert.equal(state(winter, "2026-01-06", false).daysLeft, 1);
    assert.equal(state(winter, "2026-01-06", true), null);
    assert.equal(state(winter, "2026-01-07"), null);
  });

  test("keeps the card over the weekend after a break ending on Friday", () => {
    assert.equal(state(autumn, "2025-10-18", true).daysLeft, 2);
    assert.equal(state(autumn, "2025-10-18", true).progress, 1);
    assert.equal(state(autumn, "2025-10-19", false).daysLeft, 1);
    assert.equal(state(autumn, "2025-10-19", true), null);
  });

  test("shows on the weekend before the break starts", () => {
    assert.equal(state(winter, "2025-12-20").daysLeft, 18);
  });

  test("is not a day off across the change to winter time", () => {
    const late = schoolCalendar([], [ferien("Herbstferien", "2025-10-20", "2025-10-31")]);
    assert.equal(state(late, "2025-10-25").daysLeft, 9);
    assert.equal(state(late, "2025-10-26").daysLeft, 8);
    assert.equal(state(late, "2025-10-27").daysLeft, 7);
  });
});

describe("heuteDayOff", () => {
  // Christi Himmelfahrt, a bewegliche Ferientag on a Friday, and Rosenmontag.
  const calendar = schoolCalendar(["2026-05-14", "2026-01-30", "2026-02-16"]);
  const dayOff = (iso, pastCutoff = false) => heuteDayOff(calendar, iso, pastCutoff);

  test("announces tomorrow's day off from the Tageswechsel on", () => {
    assert.equal(dayOff("2026-05-13", false), null);
    assert.deepEqual(dayOff("2026-05-13", true), {
      kind: "tomorrow",
      name: "Christi Himmelfahrt",
      date: "2026-05-14",
      firstSchoolDay: "2026-05-15",
      daysToSchool: 2,
    });
  });

  test("ends at the Tageswechsel when school is tomorrow", () => {
    assert.equal(dayOff("2026-05-14", false).kind, "today");
    assert.equal(dayOff("2026-05-14", false).daysToSchool, 1);
    assert.equal(dayOff("2026-05-14", true), null);
  });

  test("calls a free Friday a long weekend and keeps it until midnight", () => {
    assert.equal(dayOff("2026-01-30", true).kind, "weekend");
    assert.equal(dayOff("2026-01-30").firstSchoolDay, "2026-02-02");
    assert.equal(dayOff("2026-01-31"), null);
  });

  test("does not count three days when the Thursday was free too", () => {
    const bridge = schoolCalendar(["2026-05-14", "2026-05-15"]);
    assert.equal(heuteDayOff(bridge, "2026-05-15", false).kind, "today");
    assert.equal(heuteDayOff(bridge, "2026-05-14", true).name, "Christi Himmelfahrt");
  });

  test("shows a free Monday only on the day itself", () => {
    assert.equal(dayOff("2026-02-13", true), null);
    assert.equal(dayOff("2026-02-15", true), null);
    assert.equal(dayOff("2026-02-16").kind, "today");
  });

  test("leaves a day off inside the Ferien to the holiday card", () => {
    const inside = schoolCalendar(["2025-12-25"], [ferien("Weihnachtsferien", "2025-12-22", "2026-01-06")]);
    assert.equal(heuteDayOff(inside, "2025-12-25", false), null);
  });
});

describe("holidayAround with single days side by side", () => {
  test("a Feiertag next to a one-day official entry is not Ferien", () => {
    const calendar = schoolCalendar(["2026-05-14"], [ferien("Pfingstferien", "2026-05-15", "2026-05-15")]);
    assert.equal(holidayAround(calendar, "2026-05-14"), null);
  });
});
