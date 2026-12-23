// Ferien for the Ferien page (under Mehr) and the Termine tab. Three sources:
//   school or not on a day     time-tables/current → no_school_dates
//   name and range of a break  schulferien-api.de (the school's dates are incomplete)
//   name of a single free day  domain/feiertage.js

import { fetchCurrentTimetable, fetchSchool, isoDate } from "./repository.js";
import { fetchSchulferien } from "../api/schulferien.js";
import { holidayBlocks, nameBlocks, nextHoliday, schoolCalendar } from "../domain/holidays.js";

/** The official Ferien of the school's state; [] leaves the naming to the heuristic. */
async function fetchOfficialFerien(studentId) {
  const school = await fetchSchool(studentId).catch(() => null);
  return fetchSchulferien(school?.state);
}

/** The free days of Heute and Stundenplan, from the same sources as this page. */
export async function getSchoolCalendar(studentId) {
  // Without a timetable (summer) the official Ferien still count.
  const [timetable, official] = await Promise.all([
    fetchCurrentTimetable(studentId).catch(() => null),
    fetchOfficialFerien(studentId),
  ]);
  return schoolCalendar(timetable?.noSchoolDates, official);
}

/**
 * @param {number} studentId
 * @param {{ year?: { from?: string, to?: string, name?: string } }} [context]
 *   the school context's year, used for the "Schuljahr 2026/27" label and to
 *   drop the tail of the previous summer break.
 */
export async function getFerienData(studentId, context = {}) {
  const [timetable, official] = await Promise.all([fetchCurrentTimetable(studentId), fetchOfficialFerien(studentId)]);

  // The year's `from` is two weeks before school starts and would include
  // the end of last summer's break; the first interval is the real start.
  const intervalStarts = (context.year?.intervals ?? []).map((i) => i.from).filter(Boolean);
  const yearFrom = intervalStarts.length ? intervalStarts.sort()[0] : (context.year?.from ?? "");

  // No upper bound: the summer break starts after the year's last day.
  const blocks = holidayBlocks(timetable.noSchoolDates, official).filter((b) => b.from >= yearFrom);

  const named = nameBlocks(blocks, official);
  // Local date: the UTC date lags in Berlin until 01:00/02:00.
  const today = isoDate(new Date());

  return {
    next: nextHoliday(named, today),
    ferien: named.filter((b) => b.isFerien),
    // "Einzelne freie Tage"; unnamed ones render as "Schulfrei". Every block of
    // MIN_FERIEN_SCHOOL_DAYS or more is named Ferien, so nothing falls between.
    freieTage: named.filter((b) => !b.isFerien),
    yearLabel: context.year?.name ? `Schuljahr ${context.year.name}` : "",
    // So the view can say when the official calendar was unreachable.
    source: official.length ? "official" : "derived",
  };
}
