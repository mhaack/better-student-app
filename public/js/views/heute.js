import { getSelectedStudentId, getStudents } from "../state/auth-store.js";
import { getChildren, getSelectedChild } from "../state/children.js";
import { shortName } from "../domain/children.js";
import { ensureContext } from "../state/session.js";
import { getHeuteData } from "../data/heute.js";
import { getMitteilungenData } from "../data/mitteilungen.js";
import { unreadNotificationCount } from "../data/notifications.js";
import { navigate } from "../router.js";
import { mitteilungRow } from "./mitteilungen.js";
import { escapeHtml } from "../util/dom.js";
import { weekdayOrDate, formatWeekdayDate, formatFullDate, formatClock } from "../util/format.js";
import { newSticker, gradeValue } from "../components/grade-capsule.js";
import { bindChildButton, childButton } from "../components/child-switcher.js";
import { ICONS } from "../components/icons.js";
import { renderSkeleton, renderErrorState, bindErrorState } from "../components/states.js";
import { openDetailSheet, bindActivate, markTruncatedRows } from "../components/detail-sheet.js";
import { openExamSheet } from "../components/exam-sheet.js";
import { openLessonSheet, lessonStatusLabel } from "../components/lesson-sheet.js";
import { categoryMarker, lessonMarkers } from "../components/marker.js";
import { progressBar, everyMinute } from "../components/jetzt.js";
import { holidayCard, dayOffCard } from "../components/holiday-card.js";
import { jetztState } from "../domain/jetzt.js";

const STATUS_PILL = {
  room_change: '<span class="pill pill--room">→ Raum</span>',
  substitution: '<span class="pill pill--room">± Vertretung</span>',
  cancelled: '<span class="pill pill--cancel">entfällt</span>',
};
// More rows go behind "+n weitere".
const MAX_GRADE_ROWS = 2;
const JETZT_OFF = { kind: "off", past: [] };

/** The black card for a test today or tomorrow. */
function testCard(test) {
  if (!test) return "";
  const { exam } = test;
  return `
    <div class="heute-test" role="button" tabindex="0" data-test aria-label="${escapeHtml(`${test.label}: ${exam.subject ?? ""}`)}">
      <div class="eyebrow heute-test__label"><span class="heute-test__dot" aria-hidden="true"></span>${escapeHtml(test.label)}</div>
      <div class="heute-test__row">
        <div class="heute-test__subject">${escapeHtml(exam.subject ?? exam.subjectShort ?? "")}</div>
        ${test.where ? `<span class="heute-test__where">${escapeHtml(test.where)}</span>` : ""}
      </div>
      ${exam.text ? `<div class="heute-test__topic">${escapeHtml(exam.text)}</div>` : ""}
    </div>`;
}

/** Stand-in teacher and room for a Vertretung, otherwise the room. */
function lessonMeta(lesson) {
  if (lesson.status === "substitution") return [lesson.teacher, lesson.room].filter(Boolean).join(" · ");
  return lesson.room ?? lesson.teacher ?? "";
}

function lessonRow(lesson, past = false) {
  const status = lesson.status === "regular" ? "" : ` heute-lesson--${lesson.status === "cancelled" ? "cancelled" : "changed"}`;
  const label = [
    `${lesson.period}. Stunde, ${lesson.subject ?? lesson.subjectShort ?? ""}`,
    lessonStatusLabel(lesson),
    lesson.hasExam ? "Test" : "",
    lesson.homework?.length ? "Hausaufgabe fällig" : "",
  ]
    .filter(Boolean)
    .join(", ");
  return `
    <div class="heute-lesson${status}${past ? " heute-lesson--past" : ""}" role="button" tabindex="0" data-period="${lesson.period}" aria-label="${escapeHtml(label)}">
      <span class="heute-lesson__period">${escapeHtml(lesson.period)}</span>
      <span class="heute-lesson__main">
        <span class="heute-lesson__subject">${escapeHtml(lesson.subject ?? "–")}</span>
        ${lessonMarkers(lesson, "heute-lesson__marks")}
        <span class="heute-lesson__meta">${escapeHtml(lessonMeta(lesson))}</span>
      </span>
      ${STATUS_PILL[lesson.status] ?? "<span></span>"}
    </div>`;
}

/** The running lesson ("Jetzt") or, in a break, the next one ("Gleich") as a card. */
function nowCard(lesson, state) {
  if (state.kind === "lesson") {
    return `
    <div class="heute-now" role="group" aria-label="Jetzt: ${lesson.period}. Stunde, noch ${state.restMin} Minuten">
      <div class="heute-now__top">
        <span class="heute-now__label">Jetzt</span>
        <span class="heute-now__meta">${escapeHtml(`${formatClock(state.from)}–${formatClock(state.to)}`)}</span>
      </div>
      ${lessonRow(lesson)}
      <div class="heute-now__bar">
        ${progressBar(state.progress, "heute-now__progress", "Verlauf der Stunde")}
        <span class="heute-now__meta">noch ${state.restMin} Min</span>
      </div>
    </div>`;
  }
  const from = formatClock(state.from);
  return `
    <div class="heute-now heute-now--next" role="group" aria-label="Gleich: ${lesson.period}. Stunde ab ${escapeHtml(from)}">
      <div class="heute-now__top">
        <span class="heute-now__label">Gleich · ${state.free ? "Freistunde" : "Pause"}</span>
        <span class="heute-now__meta">${escapeHtml(`ab ${from} · in ${state.inMin} Min`)}</span>
      </div>
      ${lessonRow(lesson)}
    </div>`;
}

function lessonRows(day, state) {
  if (!day.lessons.length) return '<div class="empty-state">Keine Stunden.</div>';
  return day.lessons
    .map((lesson) => {
      if (state.kind !== "off" && state.period === lesson.period) return nowCard(lesson, state);
      return lessonRow(lesson, state.past.includes(lesson.period));
    })
    .join("");
}

function planSection(day, changeCount, state) {
  const rows = lessonRows(day, state);
  const changes = changeCount ? `${changeCount} ${changeCount === 1 ? "Änderung" : "Änderungen"}` : "";
  return `
    <div class="section section--tight">
      <div class="heute-section-head">
        <span class="eyebrow">Stundenplan</span>
        ${changes ? `<span class="eyebrow heute-changes">${changes}</span>` : ""}
      </div>
      <div class="heute-lessons">${rows}</div>
    </div>`;
}

/** The grades of the newest entry day, one row each; the rest are a tap away. */
function gradesCard(latest) {
  if (!latest) return "";
  const rows = latest.grades
    .slice(0, MAX_GRADE_ROWS)
    .map((grade) => {
      // Same target as a subject row in the Noten tab.
      const href = grade.subjectId != null ? `#/noten/${encodeURIComponent(grade.subjectId)}` : "#/noten";
      const kind = grade.collection?.name || grade.collection?.type;
      return `
      <a class="heute-grade link-reset" href="${href}">
        ${newSticker(grade)}
        <span class="heute-grade__text">${escapeHtml(grade.subjectName ?? "")}${kind ? ` <span class="heute-grade__kind">· ${escapeHtml(kind)}</span>` : ""}</span>
        <span class="heute-grade__value">${escapeHtml(gradeValue(grade))}</span>
        <span class="heute-chevron" aria-hidden="true">›</span>
      </a>`;
    })
    .join("");
  const rest = latest.grades.length - MAX_GRADE_ROWS;
  const more =
    rest > 0
      ? `<a class="heute-grade heute-grade--more link-reset" href="#/noten">+${rest} weitere<span class="heute-chevron" aria-hidden="true">›</span></a>`
      : "";
  const heading = `${latest.grades.length === 1 ? "Letzte Note" : "Letzte Noten"} (vom ${formatFullDate(latest.date)})`;
  return `
    <div class="section section--tight">
      <div class="eyebrow">${escapeHtml(heading)}</div>
      <div class="heute-grades">${rows}${more}</div>
    </div>`;
}

/**
 * The next Klassenbuch entries; the rest are a tap away in Termine. Without
 * entries the section is dropped, unless `emptyText` says why there are none.
 */
function termineSection(notes, title = "Termine", emptyText = "") {
  if (notes.length === 0 && !emptyText) return "";
  const rows = notes
    .map(
      (n, index) => `
      <div class="heute-termin${n.isExam ? " is-expandable" : ""}" data-note-index="${index}"${n.isExam ? ' role="button" tabindex="0"' : ""}>
        <div class="heute-termin__text">
          <div class="heute-termin__subject">${escapeHtml(n.subject ?? n.typeName ?? "")}</div>
          <div class="heute-termin__kind">${categoryMarker(n.category, "marker--lead")}${escapeHtml(n.text || n.typeName || "")}</div>
        </div>
        <span class="heute-termin__when">${escapeHtml(formatWeekdayDate(n.date))}</span>
      </div>`
    )
    .join("");
  return `
    <div class="section section--tight">
      <div class="heute-section-head">
        <span class="eyebrow">${title}</span>
        <a class="heute-link" href="#/termine">Alle Termine ›</a>
      </div>
      <div>${rows || `<div class="text-note text-note--long">${emptyText}</div>`}</div>
    </div>`;
}

function holidayBody(data) {
  const empty = data.holiday.isSummer
    ? "Für das neue Schuljahr sind noch keine Termine eingetragen."
    : "Nach den Ferien sind noch keine Termine eingetragen.";
  return `
    ${holidayCard(data.holiday)}
    ${gradesCard(data.latestGrades)}
    ${termineSection(data.termine, "Nach den Ferien", empty)}`;
}

function dayOffBody(data) {
  return `
    ${dayOffCard(data.dayOff)}
    ${gradesCard(data.latestGrades)}
    ${termineSection(data.termine, "Danach")}`;
}

function schoolDayBody(data, state) {
  return `
    ${testCard(data.test)}
    ${planSection(data.day, data.changeCount, state)}
    ${gradesCard(data.latestGrades)}
    ${termineSection(data.termine)}`;
}

/** New announcements, last and loaded separately so a failure only drops them. */
async function fillMitteilungen(container, studentId) {
  let fresh;
  try {
    ({ fresh } = await getMitteilungenData(studentId));
  } catch {
    return;
  }
  const slot = container.querySelector("#heute-mitteilungen");
  if (!slot || fresh.length === 0) return;
  slot.outerHTML = `
    <div class="section section--tight">
      <div class="eyebrow">Schulinformationen</div>
      <div class="mt-list">${fresh.map((item) => mitteilungRow(item, weekdayOrDate(item.date))).join("")}</div>
    </div>`;
}

/** The bell's badge, loaded after the page; unreadNotificationCount never throws. */
async function fillBell(container, studentId, scale) {
  const bell = container.querySelector("#heute-bell");
  if (!bell) return;
  const count = await unreadNotificationCount(studentId, scale);
  if (count === 0) return;
  bell.setAttribute("aria-label", `Benachrichtigungen, ${count} ungelesen`);
  bell.insertAdjacentHTML("beforeend", `<span class="heute-bell__count" aria-hidden="true">${count}</span>`);
}

/** The full entry behind a Termine row that isn't a test. */
function openNoteDetail(container, note) {
  openDetailSheet(container, {
    eyebrow: note.typeName,
    title: note.subject ?? "",
    subtitle: [weekdayOrDate(note.date), note.periodLabel].filter(Boolean).join(" · "),
    note: note.text,
  });
}

export async function renderHeute(container) {
  const child = getSelectedChild();
  const childName = child ? shortName(child, getChildren()) : "";
  container.innerHTML = `
    <div class="view">
      <div class="heute-head">
        <div>
          <h1 class="view-title" id="heute-title">Heute</h1>
          <div class="view-subtitle" id="heute-subtitle">${escapeHtml(childName || "…")}</div>
        </div>
        <div class="head-icons">
          ${childButton(getChildren(), child)}
          <button type="button" class="head-icon" id="heute-bell" aria-label="Benachrichtigungen">${ICONS.bell}</button>
        </div>
      </div>
      <div id="heute-body" class="view-body">${renderSkeleton()}</div>
    </div>`;
  container.querySelector("#heute-bell").addEventListener("click", () => navigate("/heute/benachrichtigungen"));
  bindChildButton(container, "/heute");

  try {
    const studentId = getSelectedStudentId();
    const student = getStudents().find((s) => s.id === studentId);
    const { scale } = await ensureContext();
    const data = await getHeuteData(studentId, scale);

    // The class changes with the new school year, so summer leaves it out.
    const klasse = data.holiday?.isSummer ? "" : (student?.className ?? "");
    // After the cutoff this shows the next school day; say which.
    container.querySelector("#heute-title").textContent = data.title;
    container.querySelector("#heute-subtitle").textContent = [data.dateLabel, childName, klasse]
      .filter(Boolean)
      .join(" · ");

    const jetzt = () => (data.isToday ? jetztState(new Date(), data.day.lessons) : JETZT_OFF);
    const body = container.querySelector("#heute-body");
    body.innerHTML = `
      ${data.holiday ? holidayBody(data) : data.dayOff ? dayOffBody(data) : schoolDayBody(data, jetzt())}
      <div id="heute-mitteilungen" hidden></div>
    `;
    if (data.isToday && data.day.lessons.length) {
      const lessons = body.querySelector(".heute-lessons");
      everyMinute(lessons, () => {
        lessons.innerHTML = lessonRows(data.day, jetzt());
      });
    }
    fillMitteilungen(container, studentId);
    fillBell(container, studentId, scale);
    markTruncatedRows(body, "[data-note-index]", ".heute-termin__kind");
    bindActivate(body, "[data-test]", (card) => openExamSheet(container, [data.test.exam], card));
    bindActivate(body, "[data-period]", (row) => {
      const lesson = data.day.lessons.find((l) => l.period === Number(row.dataset.period));
      if (lesson) openLessonSheet(container, data.day, lesson, row);
    });
    bindActivate(body, "[data-note-index]", (row) => {
      const note = data.termine[Number(row.dataset.noteIndex)];
      if (note?.isExam) openExamSheet(container, [note], row);
      else if (note) openNoteDetail(container, note);
    });
  } catch (err) {
    container.querySelector("#heute-body").innerHTML = renderErrorState(escapeHtml(err.message));
    bindErrorState(container);
  }
}
