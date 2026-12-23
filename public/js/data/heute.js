import {
  fetchDayPlans,
  fetchCurrentTimetable,
  fetchGrades,
  fetchNotifications,
  fetchJournalNotes,
  fetchRole,
  isoDate,
} from "./repository.js";
import { lessonsForDate } from "./timetable.js";
import { terminCategory, withExamDetails, attachExams, attachHomework, homeworkFromNotes, withBellTimes } from "./termine.js";
import { getPlannedKlausuren } from "./klausuren.js";
import { resolveSchoolDay, schoolDayLabel } from "../domain/school-day.js";
import { getCutoffHour } from "../state/settings.js";
import { calendarDaysBetween, countdownLabel, formatWeekday, formatWeekdayDate } from "../util/format.js";
import { markNewGrades } from "../domain/grades.js";
import { getSchoolCalendar } from "./ferien.js";
import { heuteHoliday, heuteDayOff } from "../domain/holidays.js";

const RECENT_GRADE_WINDOW_DAYS = 14;
const NOTE_WINDOW_DAYS = 14;
const MAX_NOTES = 3;
// Exams are entered months ahead: "nothing after the Ferien" must mean it.
const AFTER_HOLIDAY_WINDOW_DAYS = 365;

/**
 * The grades entered on the most recent entry day, latest first, and that
 * date; null if it was over 14 days ago.
 * given_at is the Leistung's date, so a Klausur graded weeks later would sink;
 * the bell feed's created_at says when it was entered. Only "created" entries
 * count, so a later change doesn't pull a grade up, while one corrected on its
 * entry day still shows. Missing from the feed falls back to given_at;
 * same-day ties go to the higher (later) id.
 */
export function latestGrades(grades, notifications, now) {
  const enteredAt = new Map();
  for (const { type, action, gradeId, createdAt } of notifications) {
    if (type !== "grade" || action !== "created" || gradeId == null || !createdAt) continue;
    if (createdAt > (enteredAt.get(gradeId) ?? "")) enteredAt.set(gradeId, createdAt);
  }

  const entries = grades
    .map((grade) => {
      const at = enteredAt.get(grade.id) ?? grade.givenAt ?? "";
      return { grade, at, day: at.slice(0, 10) };
    })
    .filter((entry) => entry.day)
    .sort((a, b) => b.at.localeCompare(a.at) || b.grade.id - a.grade.id);

  const date = entries[0]?.day;
  if (!date || calendarDaysBetween(date, isoDate(now)) > RECENT_GRADE_WINDOW_DAYS) return null;
  return { date, grades: entries.filter((e) => e.day === date).map((e) => e.grade) };
}

/**
 * The test card: the first test on the shown day or the day after. Its label
 * leaves out the day when the title already says it.
 */
export function upcomingTest(notes, dayIso, todayIso) {
  const test = notes
    .filter((n) => n.isExam && calendarDaysBetween(dayIso, n.date) >= 0 && calendarDaysBetween(dayIso, n.date) <= 1)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!test) return null;

  const daysAway = calendarDaysBetween(todayIso, test.date);
  const when = test.date === dayIso ? "" : daysAway === 1 ? "Morgen" : formatWeekday(test.date, "long");
  return {
    exam: test,
    label: [when, test.typeName].filter(Boolean).join(" · "),
    where: [test.timeLabel, test.room].filter(Boolean).join(" · "),
  };
}

/** Heute's Termine: the first few Klassenbuch entries by date, without the one in the test card. */
export function nextTermine(notes, skip = null) {
  return notes
    // Plan Klausuren have no text.
    .filter((n) => n !== skip && terminCategory(n) !== null && (n.text || n.isExam))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, MAX_NOTES)
    .map((n) => ({ ...n, category: terminCategory(n) }));
}

/**
 * The first lesson of the first school day, if its plan is published or the
 * loaded timetable covers it; an old year's timetable would invent one.
 */
export function firstLesson(dateIso, dayPlans, timetable) {
  const covered =
    dayPlans.some((d) => d.date === dateIso) ||
    ((!timetable.validFrom || timetable.validFrom <= dateIso) && (!timetable.validTo || dateIso <= timetable.validTo));
  if (!covered) return null;
  const lessons = lessonsForDate(new Date(`${dateIso}T00:00:00`), dayPlans, timetable);
  return withBellTimes(lessons, timetable).find((l) => l.status !== "cancelled" && l.from) ?? null;
}

/**
 * Grades and the Termine from the first school day on, for Heute without
 * lessons, plus that day's first lesson if school is tomorrow.
 */
async function getFreeDayData(firstSchoolDay, schoolTomorrow, windowDays, now, studentId, scale) {
  const todayIso = isoDate(now);
  const until = new Date(`${firstSchoolDay}T00:00:00`);
  until.setDate(until.getDate() + windowDays);
  const untilIso = isoDate(until);

  const [timetable, dayPlans, grades, notifications, notes, planned, role] = await Promise.all([
    // Without a timetable there is no first lesson to show.
    fetchCurrentTimetable(studentId).catch(() => ({ lessons: [], validTo: todayIso })),
    fetchDayPlans(studentId, firstSchoolDay, firstSchoolDay).catch(() => []),
    fetchGrades(studentId, { scale }),
    fetchNotifications().catch(() => []),
    fetchJournalNotes(studentId, firstSchoolDay, untilIso),
    getPlannedKlausuren(studentId, firstSchoolDay, untilIso),
    fetchRole(),
  ]);

  const uniqueNotes = withExamDetails(notes, dayPlans, timetable, todayIso, planned);

  return {
    firstLesson: schoolTomorrow ? firstLesson(firstSchoolDay, dayPlans, timetable) : null,
    latestGrades: latestGrades(markNewGrades(grades, role), notifications, now),
    termine: nextTermine(uniqueNotes.filter((n) => n.date >= firstSchoolDay)),
  };
}

/** Heute during the Ferien: the countdown to the first school day. */
async function getHolidayData(holiday, now, studentId, scale) {
  const { firstLesson, ...rest } = await getFreeDayData(
    holiday.firstSchoolDay,
    holiday.daysLeft === 1,
    AFTER_HOLIDAY_WINDOW_DAYS,
    now,
    studentId,
    scale
  );
  return {
    title: "Heute",
    dateLabel: formatWeekdayDate(isoDate(now), "long"),
    holiday: { ...holiday, isSummer: holiday.name.includes("Sommer"), firstLesson },
    ...rest,
  };
}

/** Heute for a single day off; the evening before it reads "Morgen". */
async function getDayOffData(dayOff, now, studentId, scale) {
  const { firstLesson, ...rest } = await getFreeDayData(
    dayOff.firstSchoolDay,
    dayOff.daysToSchool === 1,
    NOTE_WINDOW_DAYS,
    now,
    studentId,
    scale
  );
  return {
    title: dayOff.kind === "tomorrow" ? "Morgen" : "Heute",
    dateLabel: formatWeekdayDate(dayOff.date, "long"),
    dayOff: { ...dayOff, firstLesson },
    ...rest,
  };
}

/**
 * The "Heute" screen. "Today" is the day shown, which after the cutoff is the
 * next school day.
 * @param {number} studentId
 * @param {import('../domain/grades.js').GradeScale} scale
 */
export async function getHeuteData(studentId, scale) {
  const now = new Date();
  const cutoff = getCutoffHour();

  // The free days decide what is shown, so they load first.
  const calendar = await getSchoolCalendar(studentId);
  const pastCutoff = now.getHours() >= cutoff;
  const holiday = heuteHoliday(calendar, isoDate(now), pastCutoff);
  if (holiday) return getHolidayData(holiday, now, studentId, scale);
  const dayOff = heuteDayOff(calendar, isoDate(now), pastCutoff);
  if (dayOff) return getDayOffData(dayOff, now, studentId, scale);

  const timetable = await fetchCurrentTimetable(studentId);
  const day = resolveSchoolDay(now, cutoff, calendar.closed);
  const dayIso = isoDate(day);
  const todayIso = isoDate(now);
  const notesUntilIso = isoDate(new Date(day.getTime() + NOTE_WINDOW_DAYS * 86_400_000));

  const [dayPlans, grades, notifications, notes, planned, role] = await Promise.all([
    // The whole Termine window, so a test's sheet shows its day's room.
    fetchDayPlans(studentId, dayIso, notesUntilIso),
    fetchGrades(studentId, { scale }),
    // Optional: without the feed, the Noten card falls back to given_at.
    fetchNotifications().catch(() => []),
    fetchJournalNotes(studentId, dayIso, notesUntilIso),
    getPlannedKlausuren(studentId, dayIso, notesUntilIso),
    fetchRole(),
  ]);

  const uniqueNotes = withExamDetails(notes, dayPlans, timetable, todayIso, planned);
  // Same markers and sheets as the Stundenplan.
  const [shownDay] = attachHomework(
    attachExams(
      [
        {
          iso: dayIso,
          countdown: countdownLabel(calendarDaysBetween(todayIso, dayIso)),
          lessons: withBellTimes(lessonsForDate(day, dayPlans, timetable), timetable),
        },
      ],
      uniqueNotes.filter((n) => n.isExam),
      timetable,
      todayIso
    ),
    homeworkFromNotes(notes)
  );
  const test = upcomingTest(uniqueNotes, dayIso, todayIso);

  return {
    title: schoolDayLabel(day, now),
    // After the cutoff the shown day is a later one: no Jetzt display.
    isToday: dayIso === todayIso,
    dateLabel: formatWeekdayDate(dayIso, "long"),
    day: shownDay,
    changeCount: shownDay.lessons.filter((l) => l.status !== "regular").length,
    test,
    latestGrades: latestGrades(markNewGrades(grades, role), notifications, now),
    termine: nextTermine(uniqueNotes, test?.exam),
  };
}
