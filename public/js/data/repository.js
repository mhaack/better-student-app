// Cached wrappers around the beste.schule routes this app uses. Every filter
// and include here was checked against the live API (2026-09).
import { apiFetch, apiFetchAll } from "../api/client.js";
import { cached, invalidate } from "./cache.js";
import { getChildren } from "../state/children.js";
import {
  mapStudent,
  mapYear,
  mapGroup,
  mapGrade,
  mapNotification,
  mapPlanLesson,
  mapTimetableLesson,
  mapJournalNotes,
  mapAnnouncement,
  mapMe,
} from "../api/mappers.js";

/** Narrows a route that answers for the whole account; with one student there is nothing to narrow. */
function childFilter(studentId) {
  return getChildren().length ? { "filter[student]": studentId } : {};
}

export async function fetchStudents() {
  return cached("students", async () => {
    const res = await apiFetch("students");
    const list = Array.isArray(res?.data) ? res.data : [res?.data].filter(Boolean);
    return list.map(mapStudent);
  });
}

/** One school per account: the route takes no student. */
export async function fetchSchool() {
  return cached("school", () => apiFetch("school").then((r) => r?.data ?? null), {
    staleMs: 60 * 60_000,
  });
}

/** Years come with their intervals nested, so there's no separate intervals call. */
export async function fetchYears() {
  return cached("years", async () => {
    const list = await apiFetchAll("years");
    return list.map(mapYear);
  });
}

/** The student's groups: the subjects they take (/api/subjects lists all). */
export async function fetchGroups(studentId) {
  return cached(`groups:${studentId}`, async () => {
    const list = await apiFetchAll("groups", {
      params: { "filter[student]": studentId, include: "subjects" },
    });
    return list.map(mapGroup);
  });
}

/**
 * @param {number} studentId
 * @param {{ yearId?: number, intervalId?: number, scale: import('../domain/grades.js').GradeScale }} options
 */
export async function fetchGrades(studentId, options) {
  const { yearId, intervalId, scale } = options;
  return cached(`grades:${studentId}:${yearId ?? ""}:${intervalId ?? ""}:${scale}`, async () => {
    const list = await apiFetchAll("grades", {
      params: {
        "filter[student]": studentId,
        ...(yearId ? { "filter[year]": yearId } : {}),
        ...(intervalId ? { "filter[interval]": intervalId } : {}),
        // `subject` is not an allowed include here; it hangs off the collection.
        // `histories` is the change log: the old value of a changed grade.
        include: "collection.subject,teacher,histories",
      },
    });
    return list.map((raw) => mapGrade(raw, scale));
  });
}

/**
 * Endnoten: a value or calculation_rule, or neither when the teacher decides
 * (calculation_for: "teacher"); then the average is our estimate.
 */
export async function fetchFinalgrades(studentId, { yearId } = {}) {
  return cached(`finalgrades:${studentId}:${yearId ?? ""}`, async () =>
    apiFetchAll("finalgrades", {
      params: {
        "filter[student]": studentId,
        ...(yearId ? { "filter[year]": yearId } : {}),
      },
    })
  );
}

/** The published day plan: every lesson of the day, not just the changes. */
export async function fetchDayPlans(studentId, fromIso, toIso) {
  return cached(
    `dayplans:${studentId}:${fromIso}:${toIso}`,
    async () => {
      const days = await apiFetchAll("substitution-plans/days", {
        params: {
          ...childFilter(studentId),
          "filter[range]": `${fromIso},${toIso}`,
          include: "lessons,subject,teachers,rooms,notes",
        },
      });
      return days.map((day) => ({
        date: day.date,
        notes: (day.notes ?? []).filter(Boolean),
        lessons: (day.lessons ?? []).map(mapPlanLesson).sort((a, b) => a.period - b.period),
      }));
    },
    { staleMs: 60_000 }
  );
}

export async function fetchCurrentTimetable(studentId) {
  return cached(
    `timetable:${studentId}`,
    async () => {
      const res = await apiFetch("time-tables/current", {
        params: { ...childFilter(studentId), include: "lessons.times" },
      });
      const data = res?.data ?? {};
      return {
        validFrom: data.valid_from,
        validTo: data.valid_to,
        // ISO week → A/B week.
        weeks: data.weeks ?? [],
        noSchoolDates: data.no_school_dates ?? [],
        lessons: (data.lessons ?? []).map(mapTimetableLesson),
      };
    },
    { staleMs: 60 * 60_000 }
  );
}

/** Klassenbuch entries — announced tests, homework, lesson topics. */
export async function fetchJournalNotes(studentId, fromIso, toIso) {
  return cached(`journal:${studentId}:${fromIso}:${toIso}`, async () => {
    const lessons = await apiFetchAll("journal/lessons", {
      params: {
        "filter[student]": studentId,
        "filter[range]": `${fromIso},${toIso}`,
        include: "notes.type",
      },
    });
    return lessons.flatMap(mapJournalNotes);
  });
}

export async function fetchAnnouncements(studentId) {
  return cached(`announcements:${studentId}`, async () => {
    // Not `guardians`/`students`: they carry personal data.
    const list = await apiFetchAll("announcements", {
      params: { ...childFilter(studentId), include: "teacher,readGuardiansCount,readStudentsCount" },
    });
    return list.map(mapAnnouncement);
  });
}

/**
 * The bell feed: grade and announcement entries. The route takes no filters or
 * paging and covers every child of the account.
 */
export async function fetchNotifications() {
  return cached("notifications", async () => {
    const res = await apiFetch("notifications");
    const list = Array.isArray(res?.data) ? res.data : [];
    return list.map(mapNotification);
  });
}

/** The signed-in role, or null — announcements keep the two roles' read state apart. */
export async function fetchRole() {
  return cached("me", async () => {
    try {
      const res = await apiFetch("me");
      return mapMe(res?.data ?? res).role;
    } catch {
      return null;
    }
  });
}

/**
 * Sends the Lesebestätigung (for all children; no per-child variant). The
 * response is discarded: it embeds personal data and no read counts.
 */
export async function respondToAnnouncement(id) {
  await apiFetch(`announcements/${id}/respond`, { method: "POST" });
  invalidate("announcements");
}

/**
 * Marks one bell entry read — an inbox marker only: the grade's own read flag
 * (NEU/GEÄNDERT) stays as it is. The response is discarded (personal data).
 */
export async function markNotificationRead(id) {
  await apiFetch(`notifications/${encodeURIComponent(id)}/read`, { method: "POST" });
  invalidate("notifications");
}

/**
 * The Kenntnisnahme: sets the grade's read flag for the signed-in role, which
 * clears NEU/GEÄNDERT. The response is discarded (personal data).
 */
export async function markGradeRead(id) {
  await apiFetch(`grades/${encodeURIComponent(id)}/read`, { method: "POST" });
  invalidate("grades");
}

export function isoDate(date) {
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 10);
}
