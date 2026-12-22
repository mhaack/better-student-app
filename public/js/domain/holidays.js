// Turns the timetable's `no_school_dates` into named holiday blocks.
//
// The list is weekdays only (so merging must bridge weekends), has no names,
// and can be incomplete (15 of 30 weekdays of the 2027 summer break). Names
// and true ranges come from api/schulferien.js; a heuristic is the fallback.

import { feiertagName } from "./feiertage.js";
import { calendarDaysBetween } from "../util/format.js";

const SATURDAY = 6;
const SUNDAY = 0;

// Shorter blocks are a Feiertag or Brückentag, not Ferien.
export const MIN_FERIEN_SCHOOL_DAYS = 5;

// In June only length tells Pfingsten from an early summer break.
const SOMMER_MIN_SCHOOL_DAYS = 15;

// A single day off is no holiday for Heute, whatever the calendar calls it.
const MIN_HOLIDAY_DAYS = 2;
const FRIDAY = 5;
// Bounds the walk to the next school day; longer than any summer break.
const MAX_BREAK_DAYS = 120;

// Stripping "-ferien" doesn't work in German (Weihnachts-, Oster-, Pfingst-),
// hence an explicit map.
const FERIEN_STEMS = {
  Herbstferien: "Herbst",
  Weihnachtsferien: "Weihnachten",
  Winterferien: "Winter",
  Osterferien: "Ostern",
  Pfingstferien: "Pfingsten",
  Sommerferien: "Sommer",
};

function isWeekend(iso) {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return day === SATURDAY || day === SUNDAY;
}

function addDays(iso, days) {
  return new Date(new Date(`${iso}T00:00:00Z`).getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** True when only a weekend lies between `from` and `to` (at most Fri→Mon). */
function onlyWeekendBetween(from, to) {
  for (let offset = 1; offset <= 3; offset++) {
    const day = addDays(from, offset);
    if (day === to) return true;
    if (!isWeekend(day)) return false;
  }
  return false;
}

/** Weekdays from `from` to `to` inclusive — what "Schultage frei" counts. */
function weekdaysIn(from, to) {
  let count = 0;
  for (let day = from; day <= to; day = addDays(day, 1)) {
    if (!isWeekend(day)) count++;
  }
  return count;
}

/** Which official range a date belongs to, as a comparable identity. */
function officialKeyFor(date, officialFerien) {
  const match = officialFerien.find((f) => date >= f.from && date <= f.to);
  return match ? `${match.name}|${match.from}` : null;
}

/**
 * Groups closed dates into blocks, bridging weekends. Days only merge within
 * the same official range, so Christi Himmelfahrt and the Pfingstferien day
 * after it stay two named blocks.
 *
 * @param {string[]} noSchoolDates
 * @param {{name: string, from: string, to: string}[]} [officialFerien]
 * @returns {{from: string, to: string, schoolDays: number}[]}
 */
export function holidayBlocks(noSchoolDates, officialFerien = []) {
  const dates = [...new Set((noSchoolDates ?? []).filter(Boolean).map(String))].sort();
  const blocks = [];
  let lastKey;

  for (const date of dates) {
    const last = blocks.at(-1);
    const key = officialKeyFor(date, officialFerien);
    if (last && key === lastKey && onlyWeekendBetween(last.to, date)) {
      last.to = date;
      // Raw dates are weekdays only, so each one is a school day.
      last.schoolDays++;
    } else {
      blocks.push({ from: date, to: date, schoolDays: 1 });
    }
    lastKey = key;
  }

  return blocks;
}

/** Offline fallback namer; misses short Ferien like the 2027 Pfingstferien. */
export function heuristicName(from, schoolDays) {
  if (schoolDays < MIN_FERIEN_SCHOOL_DAYS) return null;
  const month = Number(from.slice(5, 7));
  if (month >= 9 && month <= 11) return "Herbstferien";
  if (month === 12 || month === 1) return "Weihnachtsferien";
  if (month === 2) return "Winterferien";
  if (month === 3 || month === 4) return "Osterferien";
  if (month === 5) return "Pfingstferien";
  if (month === 6) return schoolDays >= SOMMER_MIN_SCHOOL_DAYS ? "Sommerferien" : "Pfingstferien";
  return "Sommerferien"; // July, August
}

/** "Weihnachtsferien" -> "Weihnachten", for G2's list column. */
export function ferienStem(name) {
  if (!name) return null;
  if (FERIEN_STEMS[name]) return FERIEN_STEMS[name];
  // Unknown official names are shown as-is.
  return name;
}

/**
 * Names each block. Precedence: official calendar (also fixes the dates),
 * then a Feiertag for single days, then the heuristic. `null` renders as
 * "Schulfrei".
 *
 * @param {{from: string, to: string, schoolDays: number}[]} blocks
 * @param {{name: string, from: string, to: string}[]} officialFerien
 */
export function nameBlocks(blocks, officialFerien = []) {
  const seenOfficial = new Set();
  return blocks.map((block) => {
    const official = officialFerien.find((f) => block.from >= f.from && block.from <= f.to);
    if (official) {
      // A gap in the school's list splits one break into several blocks;
      // keep only the first.
      const key = `${official.name}|${official.from}`;
      if (seenOfficial.has(key)) return null;
      seenOfficial.add(key);
      // The official range repairs a partly recorded break; recount to match.
      return {
        ...block,
        from: official.from,
        to: official.to,
        schoolDays: weekdaysIn(official.from, official.to),
        name: official.name,
        isFerien: true,
        source: "official",
      };
    }

    if (block.from === block.to) {
      const feiertag = feiertagName(block.from);
      if (feiertag) return { ...block, name: feiertag, isFerien: false, source: "feiertag" };
    }

    const guessed = heuristicName(block.from, block.schoolDays);
    return {
      ...block,
      name: guessed,
      isFerien: Boolean(guessed),
      source: guessed ? "derived" : "none",
    };
  }).filter(Boolean);
}

/** The next Ferien block after `fromIso`; single free days don't count. */
export function nextHoliday(namedBlocks, fromIso) {
  return namedBlocks.find((block) => block.isFerien && block.from > fromIso) ?? null;
}

/**
 * The school's free days plus the weekdays of the official Ferien, which the
 * school's list can miss.
 *
 * @param {string[]} [noSchoolDates]
 * @param {{name: string, from: string, to: string}[]} [officialFerien]
 */
export function schoolCalendar(noSchoolDates = [], officialFerien = []) {
  const dates = new Set((noSchoolDates ?? []).filter(Boolean).map(String));
  for (const { from, to } of officialFerien) {
    for (let day = from; day <= to; day = addDays(day, 1)) {
      if (!isWeekend(day)) dates.add(day);
    }
  }
  const closed = [...dates].sort();
  return { closed, blocks: nameBlocks(holidayBlocks(closed, officialFerien), officialFerien) };
}

function blockOn(calendar, iso) {
  return calendar.blocks.find((block) => iso >= block.from && iso <= block.to);
}

function isSchoolDay(calendar, iso) {
  return !isWeekend(iso) && !calendar.closed.includes(iso);
}

/** What a weekday off is called, or null if it isn't one. */
export function freeDayName(calendar, iso) {
  if (!calendar.closed.includes(iso)) return null;
  return blockOn(calendar, iso)?.name ?? feiertagName(iso) ?? "Beweglicher Ferientag";
}

/** The first school day from `iso` going `step` days at a time. */
function schoolDayFrom(calendar, iso, step) {
  let day = iso;
  for (let i = 0; i < MAX_BREAK_DAYS && !isSchoolDay(calendar, day); i++) day = addDays(day, step);
  return day;
}

/**
 * The Ferien that the free day `iso` belongs to, including the weekends and
 * single days off around them; null on a school day, a weekend or a day off.
 * `from`/`to` are its first and last free weekday.
 */
export function holidayAround(calendar, iso) {
  if (isSchoolDay(calendar, iso)) return null;
  const lastSchoolDay = schoolDayFrom(calendar, iso, -1);
  const firstSchoolDay = schoolDayFrom(calendar, iso, 1);
  const days = calendar.closed.filter((d) => d > lastSchoolDay && d < firstSchoolDay && !isWeekend(d));
  const lasting = (block) => days.filter((d) => d >= block.from && d <= block.to).length >= MIN_HOLIDAY_DAYS;
  const ferien = days.map((d) => blockOn(calendar, d)).find((block) => block?.isFerien && lasting(block));
  return ferien ? { name: ferien.name, from: days[0], to: days.at(-1), lastSchoolDay, firstSchoolDay } : null;
}

/**
 * Heute's holiday card: from the Tageswechsel on the last school day until the
 * one on the day before school starts.
 *
 * @param {boolean} pastCutoff whether today's Tageswechsel has passed
 */
export function heuteHoliday(calendar, todayIso, pastCutoff) {
  const lastSchoolEvening = pastCutoff && isSchoolDay(calendar, todayIso);
  const holiday = holidayAround(calendar, lastSchoolEvening ? addDays(todayIso, 1) : todayIso);
  if (!holiday || (pastCutoff && addDays(todayIso, 1) === holiday.firstSchoolDay)) return null;

  const done = calendarDaysBetween(holiday.from, todayIso) / (calendarDaysBetween(holiday.from, holiday.to) + 1);
  return {
    ...holiday,
    daysLeft: calendarDaysBetween(todayIso, holiday.firstSchoolDay),
    progress: Math.min(1, Math.max(0, done)),
  };
}

/**
 * Heute's card for a single day off: from the Tageswechsel on the school day
 * before, and on the day until the Tageswechsel if school is tomorrow.
 *
 * @param {boolean} pastCutoff whether today's Tageswechsel has passed
 */
export function heuteDayOff(calendar, todayIso, pastCutoff) {
  const tomorrow = addDays(todayIso, 1);
  const eve = pastCutoff && isSchoolDay(calendar, todayIso);
  const date = eve ? tomorrow : todayIso;
  if (isWeekend(date) || !calendar.closed.includes(date) || holidayAround(calendar, date)) return null;

  const firstSchoolDay = schoolDayFrom(calendar, date, 1);
  if (!eve && pastCutoff && firstSchoolDay === tomorrow) return null;

  // Three days in a row: a Friday off after a school day, school on Monday.
  const longWeekend =
    !eve &&
    new Date(`${date}T00:00:00Z`).getUTCDay() === FRIDAY &&
    firstSchoolDay === addDays(date, 3) &&
    isSchoolDay(calendar, addDays(date, -1));

  return {
    kind: eve ? "tomorrow" : longWeekend ? "weekend" : "today",
    name: freeDayName(calendar, date),
    date,
    firstSchoolDay,
    daysToSchool: calendarDaysBetween(todayIso, firstSchoolDay),
  };
}
