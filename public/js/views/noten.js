import { getSelectedStudentId } from "../state/auth-store.js";
import { ensureContext } from "../state/session.js";
import { getGradeChart, getGradeUnit, setGradeUnit } from "../state/settings.js";
import { bucketDetail, chartSelection, getNotenData } from "../data/noten.js";
import { pointsToNote } from "../domain/grade-distribution.js";
import { escapeHtml } from "../util/dom.js";
import { formatAverage, formatOverallAverage, plural, scaleUnit } from "../util/format.js";
import { MINI_TREND_WIDTH } from "../domain/trend.js";
import { renderSkeleton, renderErrorState, bindErrorState } from "../components/states.js";
import { barChart, donutChart, distributionTable, gradeDetail, showSelection } from "../components/grade-charts.js";
import { ICONS } from "../components/icons.js";
import { segmented, setPressed } from "../components/segmented.js";
import { openSubjectFilterSheet, subjectFilterLabel } from "../components/subject-filter-sheet.js";

const VIEWS = [
  { value: "overview", label: "Übersicht" },
  { value: "charts", label: "Diagramm" },
];
const UNITS = [
  { value: "points", label: "0–15 P" },
  { value: "notes", label: "1–6" },
];
const CONVERSION_NOTE = "Umrechnung: 15–13 P = 1 · 12–10 = 2 · 9–7 = 3 · 6–4 = 4 · 3–1 = 5 · 0 = 6";

// Kept for the page session: the view survives a Halbjahr change and later
// visits; the subject filter belongs to one student's Halbjahr.
let view = "overview";
let selectedSubjects = null;
let selectionKey = null;
let showTable = false;
// Where a subject page was opened from, so that going back lands there again.
let returnPoint = null;

function trendCell(subject, scale) {
  const width = MINI_TREND_WIDTH[scale];
  if (subject.trendPoints) {
    return `
      <svg class="trend-line" viewBox="0 0 ${width} 30" width="${width}" height="30">
        <line class="chart-grid-line" x1="0" y1="15" x2="${width}" y2="15" />
        <polyline class="chart-line chart-line--soft" points="${subject.trendPoints}" fill="none" stroke-width="1.5" />
      </svg>`;
  }
  return `<span class="trend-empty">kein Verlauf</span>`;
}

function subjectRow(subject, scale, intervalId) {
  const isEmpty = subject.empty;
  const isPoints = scale === "points_0_15";
  const valueText = isEmpty
    ? "–"
    : `${formatAverage(subject.average.value, scale)}${scaleUnit(scale, subject.average.value)}`;
  const rowClasses = [
    "subject-row",
    "link-reset",
    isPoints ? "subject-row--points" : "",
    isPoints && subject.courseType === "LK" ? "subject-row--lk" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `
    <a class="${rowClasses}" href="#/noten/${subject.subjectId}${intervalId ? `/${intervalId}` : ""}">
      <div class="subject-cell">
        <div class="subject-name">${escapeHtml(subject.name)}${subject.hasNew ? '<span class="new-dot" role="img" aria-label="neue Noten"></span>' : ""}</div>
        ${subject.average.source === "estimated" ? '<span class="chip">geschätzt</span>' : ""}
        ${subject.average.unterkurs ? '<span class="chip">Unterkurs</span>' : ""}
        ${isEmpty ? '<span class="subject-empty-note">noch keine Noten</span>' : ""}
      </div>
      ${trendCell(subject, scale)}
      <span class="subject-value${isEmpty ? " subject-value--empty" : ""}">${valueText}</span>
    </a>`;
}

function subjectGroup(title, subjects, scale, intervalId) {
  if (!subjects.length) return "";
  return `
    <div class="grade-group">
      <div class="eyebrow">${escapeHtml(title)}</div>
      <div class="stack">
        ${subjects.map((s) => subjectRow(s, scale, intervalId)).join("")}
      </div>
    </div>`;
}

/** Only the way back from a subject page restores; a detour through another tab starts fresh. */
function forgetReturnPoint() {
  if (!/^#\/noten(\/|$)/.test(window.location.hash)) returnPoint = null;
}

export async function renderNoten(container) {
  container.innerHTML = `
    <div class="view view--noten">
      <div class="section section--snug">
        <div class="noten-head">
          <h1 class="view-title">Noten</h1>
          <div class="picker-wrap">
            <select id="interval-picker" class="interval-picker interval-picker--caret" aria-label="Halbjahr"></select>
            <span class="picker-caret" aria-hidden="true">${ICONS.chevronDown}</span>
          </div>
        </div>
        ${segmented(VIEWS, view, { label: "Ansicht", attr: "data-view" })}
      </div>
      <div id="noten-body" class="view-body">${renderSkeleton(8)}</div>
    </div>`;

  const page = { data: null, scale: null, studentId: null, intervalId: null, picked: null };

  container.querySelector("#noten-body").addEventListener("click", (e) => {
    if (!e.target.closest('a[href^="#/noten/"]')) return;
    returnPoint = { studentId: page.studentId, intervalId: page.intervalId, picked: page.picked };
    window.addEventListener("hashchange", forgetReturnPoint);
  });

  container.querySelector("[data-view]").parentElement.addEventListener("click", (e) => {
    const button = e.target.closest("[data-view]");
    if (!button || button.dataset.view === view) return;
    view = button.dataset.view;
    setPressed(container, "data-view", view);
    if (page.data) renderBody(container, page);
  });

  try {
    const studentId = getSelectedStudentId();
    const context = await ensureContext();
    page.scale = context.scale;
    // The longer Oberstufe list is a little tighter.
    container.querySelector(".view").classList.toggle("view--points", context.scale === "points_0_15");
    const back =
      returnPoint?.studentId === studentId && context.intervals.some((i) => i.id === returnPoint.intervalId)
        ? returnPoint
        : null;
    returnPoint = null;
    const intervalId = back?.intervalId ?? context.interval?.id;
    page.studentId = studentId;
    page.picked = back?.picked ?? null;
    populateIntervalPicker(container, context, intervalId);

    container.querySelector("#interval-picker").addEventListener("change", async (e) => {
      page.picked = null;
      await loadAndRender(container, page, studentId, context, Number(e.target.value));
    });

    await loadAndRender(container, page, studentId, context, intervalId);
  } catch (err) {
    container.querySelector("#noten-body").innerHTML = renderErrorState(escapeHtml(err.message));
    bindErrorState(container);
  }
}

function populateIntervalPicker(container, context, selectedId) {
  const picker = container.querySelector("#interval-picker");
  const yearName = context.year?.name ? ` · ${context.year.name}` : "";
  picker.innerHTML = context.intervals
    .map(
      (i) =>
        `<option value="${i.id}" ${i.id === selectedId ? "selected" : ""}>${escapeHtml(i.name)}${escapeHtml(yearName)}</option>`
    )
    .join("");
}

async function loadAndRender(container, page, studentId, context, intervalId) {
  const body = container.querySelector("#noten-body");
  body.innerHTML = renderSkeleton(8);
  page.data = null;
  page.intervalId = intervalId;

  const key = `${studentId}:${intervalId}`;
  if (key !== selectionKey) {
    selectionKey = key;
    selectedSubjects = null;
  }

  page.data = await getNotenData(studentId, {
    yearId: context.year?.id,
    intervalId,
    scale: context.scale,
    courses: context.courses,
  });
  renderBody(container, page);
}

function renderBody(container, page) {
  const body = container.querySelector("#noten-body");
  if (view === "charts") {
    renderChartsPane(container, body, page);
    return;
  }
  page.picked = null;
  body.innerHTML = overviewHtml(page.data, page.scale, page.intervalId);
}

/** The Gesamtdurchschnitt block, identical on Übersicht and Diagramm. */
function averageHeader(value, scale) {
  const isPoints = scale === "points_0_15";
  const scaleLabel = isPoints ? "Ø Punkte<br>Skala 0–15" : "Ø Note<br>Skala 1–6";
  const averageUnit = scaleUnit(scale, value);
  const noteEquivalent =
    isPoints && value !== null
      ? `<div class="grade-equivalent">entspricht etwa ${pointsToNote(value)}</div>`
      : "";
  return `
    <div class="average-header${isPoints ? " average-header--points" : ""}">
      <div>
        <div class="average-row">
          <div class="average-value">${formatOverallAverage(value, scale)}${averageUnit ? `<span class="average-unit">${averageUnit}</span>` : ""}</div>
          <div class="average-label">${scaleLabel}</div>
        </div>
        ${noteEquivalent}
      </div>
    </div>`;
}

function overviewHtml(data, scale, intervalId) {
  const list =
    scale === "points_0_15" && data.hasCourseTypes
      ? subjectGroup("Leistungskurse", data.lk, scale, intervalId) + subjectGroup("Grundkurse", data.gk, scale, intervalId)
      : `<div class="stack">${data.subjects.map((s) => subjectRow(s, scale, intervalId)).join("")}</div>`;

  return `
    ${averageHeader(data.overallAverage.value, scale)}
    ${list}
    <div class="noten-footnote">
      Verlauf: links früh, rechts aktuell — oben ist immer besser.
      <strong>geschätzt</strong> = eigene Hochrechnung, keine offizielle Note.
    </div>
  `;
}

/** The filter button stays put across re-renders, so the sheet can hand focus back to it. */
function renderChartsPane(container, body, page) {
  body.innerHTML = `
    ${averageHeader(page.data.overallAverage.value, page.scale)}
    <div class="noten-charts">
      <div class="chart-toolbar">
        <div class="chart-stat"></div>
        <button type="button" class="chart-filter" aria-haspopup="dialog"></button>
      </div>
      <div class="noten-charts-content"></div>
    </div>`;
  const filterButton = body.querySelector(".chart-filter");
  const content = body.querySelector(".noten-charts-content");
  const stat = body.querySelector(".chart-stat");
  const { subjects } = page.data.chart;
  let dist = null;

  function showPicked() {
    const svg = content.querySelector(".gc-chart svg");
    if (!svg) return;
    showSelection(svg, page.picked);
    const detail = bucketDetail(dist, page.picked, subjects);
    const hint = `${getGradeChart() === "donut" ? "Segment" : "Balken"} antippen, um die Fächer zu sehen.`;
    content.querySelector(".gc-detail").innerHTML = detail ? gradeDetail(detail, { intervalId: page.intervalId }) : `<p class="gc-detail-hint">${hint}</p>`;
  }

  function pick(item) {
    const value = Number(item.dataset.value);
    page.picked = page.picked === value ? null : value;
    showPicked();
    if (page.picked === null) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    content.querySelector(".gc-detail").scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }

  function update() {
    filterButton.dataset.active = String(selectedSubjects !== null);
    filterButton.innerHTML = `${ICONS.listFilter}<span class="chart-filter-label">${escapeHtml(subjectFilterLabel(selectedSubjects, subjects))}</span><span class="chart-filter-caret" aria-hidden="true">${ICONS.chevronDown}</span>`;
    const shownUnit = page.scale === "points_0_15" ? getGradeUnit() : "notes";
    const selection = chartSelection(page.data, { scale: page.scale, unit: shownUnit, selected: selectedSubjects });
    stat.innerHTML = `<span class="chart-stat-count">${selection.dist.count}</span><span class="chart-stat-text">${selection.dist.count === 1 ? "Note" : "Noten"}</span>`;
    dist = selection.dist;
    // A filter can take away the selected value's last grade.
    if (!bucketDetail(dist, page.picked, subjects)) page.picked = null;
    content.innerHTML = chartsHtml(selection, page.scale, shownUnit);
    showPicked();
  }

  filterButton.addEventListener("click", () => {
    openSubjectFilterSheet(container, {
      subjects,
      selected: selectedSubjects,
      onApply(selected) {
        selectedSubjects = selected;
        update();
      },
    });
  });

  content.addEventListener("keydown", (e) => {
    const item = e.target.closest(".gc-item");
    if (!item || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    if (!e.repeat) pick(item);
  });

  content.addEventListener("click", (e) => {
    const item = e.target.closest(".gc-item");
    if (item) {
      pick(item);
      return;
    }
    const unitButton = e.target.closest("[data-unit]");
    if (unitButton && unitButton.dataset.unit !== getGradeUnit()) {
      setGradeUnit(unitButton.dataset.unit);
      page.picked = null;
      update();
      content.querySelector(`[data-unit="${unitButton.dataset.unit}"]`)?.focus();
      return;
    }
    if (e.target.closest("[data-action='toggle-table']")) {
      showTable = !showTable;
      update();
      content.querySelector("[data-action='toggle-table']")?.focus();
    }
  });

  update();
}

function chartsHtml({ dist, subjectCount }, scale, shownUnit) {
  const isPoints = scale === "points_0_15";
  const isDonut = getGradeChart() === "donut";
  const kaLabel = isPoints ? "Klausuren" : "Klassenarbeiten";
  const converted = isPoints && shownUnit === "notes";
  const subjectsText = plural(subjectCount, ["Fach", "Fächer"]);


  let title = "Verteilung nach Note";
  if (isDonut) title = `Anteil je ${shownUnit === "points" ? "Punktzahl" : "Note"}${selectedSubjects ? ` · ${subjectsText}` : ""}`;
  else if (isPoints) title = "Verteilung";
  const unitToggle =
    isPoints ? segmented(UNITS, shownUnit, { label: "Skala", attr: "data-unit", modifier: "compact" }) : "";

  let chart;
  if (!dist.count) chart = '<div class="chart-empty">Für diese Auswahl gibt es noch keine Noten.</div>';
  else if (showTable) chart = distributionTable(dist, { kaLabel });
  else chart = isDonut ? donutChart(dist, { kaLabel }) : barChart(dist, { kaLabel });

  return `
    <div class="card chart-card">
      <div class="chart-card-head">
        <span class="eyebrow">${escapeHtml(title)}</span>
        ${unitToggle}
      </div>
      ${chart}
      ${dist.count && !showTable ? '<div class="gc-detail" aria-live="polite"></div>' : ""}
    </div>
    ${converted && dist.count ? `<div class="chart-note">${CONVERSION_NOTE}</div>` : ""}
    ${dist.count ? `<button type="button" class="chart-table-link" data-action="toggle-table">${showTable ? "Als Diagramm anzeigen ›" : "Als Tabelle anzeigen ›"}</button>` : ""}`;
}
