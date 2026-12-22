// Heute's holiday card.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { dayOffCard, holidayCard, holidayTheme } from "../../public/js/components/holiday-card.js";

const holiday = {
  name: "Weihnachtsferien",
  from: "2025-12-22",
  to: "2026-01-06",
  firstSchoolDay: "2026-01-07",
  daysLeft: 15,
  progress: 1 / 16,
  firstLesson: null,
};

describe("holidayTheme", () => {
  test("picks the picture by the holiday name", () => {
    const art = (name) => holidayTheme(name).art;
    assert.deepEqual(
      ["Herbstferien", "Weihnachtsferien", "Winterferien", "Osterferien", "Pfingstferien", "Sommerferien"].map(art),
      ["autumn", "christmas", "winter", "easter", "pentecost", "summer"]
    );
    assert.equal(holidayTheme("Osterferien").text, "Eier suchen, Schokolade finden, ausschlafen.");
  });

  test("falls back for other names", () => {
    assert.deepEqual(holidayTheme("Frühjahrsferien"), {
      art: "free-day",
      text: "Ausschlafen und nichts müssen.",
    });
  });
});

describe("holidayCard", () => {
  test("shows countdown, range, bar and the first day back", () => {
    const html = holidayCard(holiday);
    assert.match(html, /Schöne Ferien!/);
    assert.match(html, /Ferientage übrig/);
    assert.match(html, /aria-valuenow="6"/);
    assert.match(html, /Mo 22\.12\./);
    assert.match(html, /Di 06\.01\./);
    assert.match(html, /Mi 07\.01\.26/);
  });

  test("announces school on the last day, with the first lesson if known", () => {
    const html = holidayCard({
      ...holiday,
      daysLeft: 1,
      firstLesson: { period: 1, subject: "Deutsch", from: "07:45" },
    });
    assert.match(html, /Morgen geht’s wieder los/);
    assert.match(html, /Ferientag übrig/);
    assert.match(html, /Morgen, Mi 07\.01\.26/);
    assert.match(html, /1\. Stunde Deutsch, 7:45 Uhr/);
  });
});

describe("dayOffCard", () => {
  const dayOff = {
    kind: "today",
    name: "Christi Himmelfahrt",
    date: "2026-05-14",
    firstSchoolDay: "2026-05-15",
    daysToSchool: 1,
    firstLesson: { period: 1, subject: "Deutsch", from: "07:45" },
  };

  test("has no countdown and announces tomorrow's school", () => {
    const html = dayOffCard(dayOff);
    assert.match(html, /Heute ist frei!/);
    assert.match(html, /Morgen, Fr 15\.05\.26/);
    assert.match(html, /1\. Stunde Deutsch, 7:45 Uhr/);
    assert.doesNotMatch(html, /Ferientag|progressbar/);
  });

  test("shows just the date when school is further off", () => {
    const html = dayOffCard({ ...dayOff, kind: "weekend", firstSchoolDay: "2026-05-18", daysToSchool: 3, firstLesson: null });
    assert.match(html, /Langes Wochenende!/);
    assert.match(html, /Drei Tage frei am Stück\./);
    assert.doesNotMatch(html, /Morgen/);
  });
});
