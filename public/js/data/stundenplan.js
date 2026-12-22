import { fetchDayPlans, fetchCurrentTimetable, fetchJournalNotes, isoDate } from "./repository.js";
import { apiWeekday, lessonsForDate } from "./timetable.js";
import { examsFromNotes, homeworkFromNotes, attachExams, attachHomework, withBellTimes } from "./termine.js";
import { getPlannedKlausuren, withPlannedKlausuren } from "./klausuren.js";
import { calendarDaysBetween, countdownLabel, formatDayMonth, formatWeekday } from "../util/format.js";
import { getSchoolCalendar } from "./ferien.js";
import { freeDayName, holidayAround } from "../domain/holidays.js";

// Grid rows of an all-free week if the timetable has no lessons to go by.
const DEFAULT_PERIODS = 7;

/** Midnight on the Monday of `date`'s week. */
function mondayOf(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (apiWeekday(d) - 1));
  return d;
}

/** setDate, not milliseconds: days are 23 or 25 hours long across DST. */
function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** This week's Monday, or next week's once the weekend starts. */
export function resolveWeekStart(today) {
  const monday = mondayOf(today);
  const weekday = apiWeekday(today);
  return weekday >= 6 ? addDays(monday, 7) : monday;
}

/**
 * The five days of the grid: the calendar week, or during the holidays the
 * next five weekdays from today.
 */
export function gridDates(today, weekOffset, duringHolidays) {
  if (!duringHolidays) {
    const monday = addDays(resolveWeekStart(today), weekOffset * 7);
    return Array.from({ length: 5 }, (_, i) => addDays(monday, i));
  }
  const dates = [];
  for (let day = addDays(today, weekOffset * 7); dates.length < 5; day = addDays(day, 1)) {
    if (apiWeekday(day) <= 5) dates.push(day);
  }
  return dates;
}

/** Tests and homework of the week. A failed journal call costs the markers, never the grid. */
async function fetchWeekNotes(studentId, fromIso, toIso) {
  if (!studentId) return { exams: [], homework: [] };
  const [notes, planned] = await Promise.all([
    fetchJournalNotes(studentId, fromIso, toIso).catch(() => []),
    getPlannedKlausuren(studentId, fromIso, toIso),
  ]);
  return {
    exams: withPlannedKlausuren(examsFromNotes(notes), planned),
    homework: homeworkFromNotes(notes),
  };
}

/**
 * The Mo-Fr grid: a row per period used on any day, cells are lessons or
 * empty. A free day has `free` (its name) and no lessons. One plan call per
 * week. The caller clamps `weekOffset`.
 */
export async function getStundenplanData(weekOffset = 0, studentId = null) {
  const today = new Date();
  const todayIso = isoDate(today);
  const calendar = await getSchoolCalendar();
  const holiday = holidayAround(calendar, todayIso);
  // The weekend before the Ferien is not yet "during" them.
  const during = holiday && todayIso >= holiday.from ? holiday : null;
  const dates = gridDates(today, weekOffset, Boolean(during));
  const weekStart = mondayOf(dates[0]);

  const fromIso = isoDate(dates[0]);
  const toIso = isoDate(dates[4]);

  const [dayPlans, timetable, { exams, homework }] = await Promise.all([
    fetchDayPlans(fromIso, toIso),
    fetchCurrentTimetable(),
    fetchWeekNotes(studentId, fromIso, toIso),
  ]);

  const days = attachHomework(
    attachExams(
      dates.map((date) => {
        const iso = isoDate(date);
        const free = freeDayName(calendar, iso);
        return {
          date,
          iso,
          label: formatWeekday(iso),
          dateLabel: formatDayMonth(iso),
          isToday: iso === todayIso,
          isSchoolDay: !free,
          free,
          countdown: countdownLabel(calendarDaysBetween(todayIso, iso)),
          lessons: free ? [] : withBellTimes(lessonsForDate(date, dayPlans, timetable), timetable),
        };
      }),
      exams.filter((e) => !freeDayName(calendar, e.date)),
      timetable,
      todayIso
    ),
    homework.filter((h) => !freeDayName(calendar, h.date))
  );

  // A free column spans a whole school day, however short the others are.
  const periodsOf = (lessons) => lessons.map((l) => l.period);
  const usual = days.some((d) => d.free) ? periodsOf(timetable.lessons ?? []) : [];
  const shown = [...days.flatMap((d) => periodsOf(d.lessons)), ...usual];
  const maxPeriod = shown.length ? Math.max(...shown) : days.some((d) => d.free) ? DEFAULT_PERIODS : 1;
  const grid = Array.from({ length: maxPeriod }, (_, i) => {
    const period = i + 1;
    return {
      period,
      cells: days.map((day) => day.lessons.find((l) => l.period === period) ?? null),
    };
  });

  const changeCount = days.reduce((sum, d) => sum + d.lessons.filter((l) => l.status !== "regular").length, 0);
  const testCount = days.reduce((sum, d) => sum + d.exams.length, 0);
  const homeworkCount = days.reduce((sum, d) => sum + d.homework.length, 0);

  // Weeks ahead of the calendar week, counting the weekend auto-jump.
  const weeksFromNow = Math.round((weekStart.getTime() - mondayOf(today).getTime()) / (7 * 86_400_000));

  return {
    days,
    grid,
    changeCount,
    testCount,
    homeworkCount,
    weeksFromNow,
    holiday: during && {
      daysLeft: calendarDaysBetween(todayIso, during.firstSchoolDay),
      firstSchoolDay: during.firstSchoolDay,
    },
  };
}
