import { getSelectedStudentId } from "../state/auth-store.js";
import { ensureContext } from "../state/session.js";
import { getSelectedChild } from "../state/children.js";
import { pointsToGradeLabel } from "../domain/grades.js";
import { escapeHtml } from "../util/dom.js";
import { formatAverage, scaleUnit } from "../util/format.js";
import { gradeMeta } from "../components/grade-meta.js";
import { gradeCapsule } from "../components/grade-capsule.js";
import { openGradeSheet } from "../components/grade-sheet.js";
import { acknowledgeGrade, getFachDetailData } from "../data/fach-detail.js";
import { NAV_DOTS_STALE } from "../components/bottom-nav.js";
import { bindActivate } from "../components/detail-sheet.js";
import { renderSkeleton, renderErrorState, bindErrorState } from "../components/states.js";

function gradeEntryRow(grade, isPoints) {
  const title = grade.collection.name || grade.collection.type;
  // Only unseen grades open the Kenntnisnahme card.
  const tappable = grade.isNew
    ? ` role="button" tabindex="0" data-grade-id="${grade.id}" aria-haspopup="dialog"`
    : "";
  return `
    <div class="grade-entry-row${isPoints ? " grade-entry-row--points" : ""}${grade.isNew ? " grade-entry-row--tappable" : ""}"${tappable}>
      <div>
        <div class="grade-entry-title">${escapeHtml(title)}</div>
        ${gradeMeta(grade)}
      </div>
      ${gradeCapsule(grade)}
    </div>`;
}

function gradeGroup(group, isPoints) {
  return `
    <div class="grade-group">
      <div class="grade-group-header">
        <span class="eyebrow">${escapeHtml(group.type)}</span>
        <span class="grade-group-weight">${group.weightingPct} %</span>
      </div>
      ${group.grades.map((g) => gradeEntryRow(g, isPoints)).join("")}
    </div>`;
}

/** Each grade gets a marker, with the most recent one filled in. */
function trendMarkers(trendPoints) {
  const points = trendPoints.split(" ").filter(Boolean);
  return points
    .map((pair, index) => {
      const [x, y] = pair.split(",");
      const isLatest = index === points.length - 1;
      return isLatest
        ? `<circle class="chart-dot chart-dot--latest" cx="${x}" cy="${y}" r="3.5" />`
        : `<circle class="chart-dot" cx="${x}" cy="${y}" r="3.5" stroke-width="2" />`;
    })
    .join("");
}

function trendChart(trendPoints, scale) {
  if (!trendPoints) return "";
  const [top, bottom] = scale === "points_0_15" ? ["15", "0"] : ["1", "6"];
  const betterLabel = scale === "points_0_15" ? "oben = besser (15 P)" : "oben = besser (1)";
  return `
    <div class="card card--chart trend-card">
      <div class="card-row">
        <span class="eyebrow">Verlauf</span>
        <span class="trend-hint">${betterLabel}</span>
      </div>
      <div class="trend-body">
        <div class="trend-axis">
          <span>${top}</span><span>${bottom}</span>
        </div>
        <svg viewBox="0 0 260 60" width="100%" height="60" preserveAspectRatio="none" class="trend-chart">
          <line class="chart-grid-line" x1="0" y1="1" x2="260" y2="1" />
          <line class="chart-grid-line" x1="0" y1="30" x2="260" y2="30" />
          <line class="chart-grid-line" x1="0" y1="59" x2="260" y2="59" />
          <polyline class="chart-line" points="${trendPoints}" fill="none" stroke-width="2" stroke-linejoin="round" />
          ${trendMarkers(trendPoints)}
        </svg>
      </div>
    </div>`;
}

/** A tap on an unseen grade opens its card; confirming redraws the page with the check. */
function bindAcknowledge(container, data, subjectName, params) {
  const entries = new Map(
    data.groups.flatMap((group) =>
      group.grades.map((grade) => [grade.id, { grade, weighting: `${group.type} · ${group.weightingPct} %` }])
    )
  );
  bindActivate(container.querySelector("#fach-body"), "[data-grade-id]", (row) => {
    const entry = entries.get(Number(row.dataset.gradeId));
    if (!entry) return;
    openGradeSheet(
      container,
      { grade: entry.grade, subjectName: subjectName || entry.grade.subjectName, weighting: entry.weighting, role: data.role },
      {
        opener: row,
        onConfirm: async () => {
          const view = container.querySelector(".view--fach");
          await acknowledgeGrade(entry.grade.id, entry.grade.notice?.unreadIds ?? []);
          window.dispatchEvent(new Event(NAV_DOTS_STALE));
          // The user may have left while it was sending; don't paint over the new screen.
          if (view.isConnected) await renderFachDetail(container, params);
        },
      }
    );
  });
}

/** `intervalId` (from a notification) picks a Halbjahr of this year; otherwise the current one. */
export async function renderFachDetail(container, params) {
  const { subjectId, intervalId } = params;
  container.innerHTML = `
    <div class="view view--detail view--fach">
      <a class="back-link" href="#/noten">‹ Noten</a>
      <div id="fach-body" class="view-body">${renderSkeleton(8)}</div>
    </div>`;

  try {
    const studentId = getSelectedStudentId();
    const context = await ensureContext();
    const subjectIdNum = Number(subjectId);
    const course = context.courses.find((c) => c.subjectId === subjectIdNum);
    const { scale } = context;
    const interval = context.intervals.find((i) => i.id === Number(intervalId)) ?? context.interval;

    const data = await getFachDetailData(studentId, subjectIdNum, {
      yearId: context.year?.id,
      intervalId: interval?.id,
      scale,
    });

    // Reached with "back" after a switch: this child doesn't take the subject.
    if (getSelectedChild() && !course && !data.groups.length) {
      if (container.isConnected) window.location.replace("#/noten");
      return;
    }

    const isPoints = scale === "points_0_15";
    container.querySelector(".view").classList.toggle("view--points", isPoints);

    const headerUnit = scaleUnit(scale, data.average.value);
    const noteEquivalent =
      isPoints && data.average.value !== null
        ? `<div class="grade-equivalent">entspricht etwa ${escapeHtml(pointsToGradeLabel(data.average.value))}</div>`
        : "";

    container.querySelector("#fach-body").innerHTML = `
      <div class="subject-header${isPoints && course?.courseType ? " subject-header--badged" : ""}">
        <div>
          ${
            isPoints && course?.courseType
              ? `<div class="subject-header-badges">
                   <span class="badge-lk">${escapeHtml(course.courseType)}</span>
                   <span class="text-meta">${escapeHtml(interval?.name ?? "")}</span>
                 </div>`
              : ""
          }
          <div class="subject-header-title">${escapeHtml(course?.name ?? "")}</div>
          <div class="subject-header-weighting">${escapeHtml(data.weightingSummary || "Noch keine Gewichtung")}</div>
        </div>
        <div class="subject-header-aside">
          <div class="subject-header-value">${formatAverage(data.average.value, scale)}${headerUnit ? `<span class="subject-header-unit">${headerUnit}</span>` : ""}</div>
          ${noteEquivalent}
        </div>
      </div>

      ${trendChart(data.trendPoints, scale)}

      ${
        data.groups.length
          ? data.groups.map((g) => gradeGroup(g, isPoints)).join("")
          : '<div class="empty-state">In diesem Halbjahr gibt es noch keine Noten in diesem Fach.</div>'
      }

      <div>
        <button id="formula-toggle" class="formula-toggle" aria-expanded="false">
          <span>So wird gerechnet</span>
          <span id="formula-chevron">⌄</span>
        </button>
        <div id="formula-text" class="formula-text" hidden>${escapeHtml(data.formulaText)}</div>
      </div>
    `;

    bindAcknowledge(container, data, course?.name ?? "", params);

    const toggle = container.querySelector("#formula-toggle");
    const text = container.querySelector("#formula-text");
    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!expanded));
      text.hidden = expanded;
      container.querySelector("#formula-chevron").textContent = expanded ? "⌄" : "⌃";
    });
  } catch (err) {
    container.querySelector("#fach-body").innerHTML = renderErrorState(escapeHtml(err.message));
    bindErrorState(container);
  }
}
