import { getStudents, getSelectedStudentId, setSelectedStudentId, clearSession } from "../state/auth-store.js";
import { ensureContext, resetContext } from "../state/session.js";
import { clearCache } from "../data/cache.js";
import { fetchSchool } from "../data/repository.js";
import { getMitteilungenData } from "../data/mitteilungen.js";
import { getFerienData } from "../data/ferien.js";
import { relativeDays } from "../components/next-card.js";
import { ferienRangeLabel } from "./ferien.js";
import { getThemePreference, setThemePreference, applyAccent } from "../state/theme.js";
import { canInstall, promptInstall, isStandalone, isIos } from "../state/install.js";
import { getCutoffHour, setCutoffHour, getGradeChart, setGradeChart, getAccent, setAccent } from "../state/settings.js";
import { CUTOFF_HOUR_OPTIONS } from "../domain/school-day.js";
import { escapeHtml } from "../util/dom.js";
import { segmented, setPressed } from "../components/segmented.js";
import { accentRow, openAccentSheet } from "../components/accent-picker.js";
import { ICONS } from "../components/icons.js";
import { navigate } from "../router.js";

const THEME_OPTIONS = [
  { value: "system", label: "System" },
  { value: "light", label: "Hell" },
  { value: "dark", label: "Dunkel" },
];
const ACCENT_OPTIONS = [
  { value: "rost", label: "Rost", isDefault: true },
  { value: "pflaume", label: "Pflaume" },
  { value: "gruen", label: "Grün" },
  { value: "petrol", label: "Petrol" },
  { value: "pink", label: "Pink" },
];
const GRADE_CHART_OPTIONS = [
  { value: "bar", label: "Balken" },
  { value: "donut", label: "Kreis" },
];

/** Installed, prompt available, iOS (manual steps), or nothing at all. */
function installSection() {
  if (isStandalone()) {
    return `
      <div class="section">
        <div class="eyebrow">App</div>
        <div class="text-note">bessere.schule ist auf diesem Gerät installiert.</div>
      </div>`;
  }

  if (canInstall()) {
    return `
      <div class="section">
        <div class="eyebrow">App</div>
        <button type="button" id="install-button" class="button-primary">Zum Home-Bildschirm hinzufügen</button>
      </div>`;
  }

  if (isIos()) {
    return `
      <div class="section">
        <div class="eyebrow">App</div>
        <div class="card text-note text-note--long">
          Zum Home-Bildschirm hinzufügen: in Safari auf <strong>Teilen</strong>
          tippen und dann <strong>Zum Home-Bildschirm</strong> wählen.
        </div>
      </div>`;
  }

  // e.g. desktop Firefox: no install path.
  return "";
}

export async function renderMehr(container) {
  const students = getStudents();
  const selectedId = getSelectedStudentId();

  const switcher =
    students.length > 1
      ? `
      <div class="section">
        <div class="eyebrow">Schüler:in</div>
        <select id="student-switcher" class="interval-picker student-switcher">
          ${students
            .map(
              (s) =>
                `<option value="${s.id}" ${s.id === selectedId ? "selected" : ""}>${escapeHtml(s.firstName)} ${escapeHtml(s.lastName)}</option>`
            )
            .join("")}
        </select>
      </div>`
      : "";

  const current = students.find((s) => s.id === selectedId);

  container.innerHTML = `
    <div class="view">
      <h1 class="view-title">Mehr</h1>
      ${
        current
          ? `<div class="card">
               <div class="row-title row-title--strong">${escapeHtml(current.firstName)} ${escapeHtml(current.lastName)}</div>
               <div class="student-class" id="mehr-school">${escapeHtml(current.className ?? "")}</div>
             </div>`
          : ""
      }
      <a class="card mehr-ferien link-reset" href="#/mehr/ferien" id="mehr-ferien" hidden></a>
      ${switcher}
      <a class="card card-row mehr-link" href="#/mehr/mitteilungen">
        <span class="row-title">Schulinformationen</span>
        <span class="mehr-link-end">
          <span id="mehr-unread"></span>
          <span class="mt-chevron" aria-hidden="true">›</span>
        </span>
      </a>
      <div class="section section--tight">
        <div class="eyebrow">Einstellungen</div>
        <div class="card settings-group">
          <label class="settings-row">
            <span class="settings-text">
              <span class="settings-label">Tageswechsel</span>
              <span class="settings-hint">
                Ab dieser Uhrzeit zeigt „Heute" schon den nächsten Schultag —
                freitags abends und am Wochenende den Montag.
              </span>
            </span>
            <span class="picker-wrap">
              <select id="cutoff-picker" class="interval-picker interval-picker--caret">
                ${CUTOFF_HOUR_OPTIONS.map(
                  (h) => `<option value="${h}" ${h === getCutoffHour() ? "selected" : ""}>ab ${h}:00 Uhr</option>`
                ).join("")}
              </select>
              <span class="picker-caret" aria-hidden="true">${ICONS.chevronDown}</span>
            </span>
          </label>
          <label class="settings-row">
            <span class="settings-text">
              <span class="settings-label">Darstellung</span>
            </span>
            <span class="picker-wrap">
              <select id="theme-picker" class="interval-picker interval-picker--caret">
                ${THEME_OPTIONS.map(
                  (o) => `<option value="${o.value}" ${o.value === getThemePreference() ? "selected" : ""}>${o.label}</option>`
                ).join("")}
              </select>
              <span class="picker-caret" aria-hidden="true">${ICONS.chevronDown}</span>
            </span>
          </label>
          ${accentRow(ACCENT_OPTIONS, getAccent())}
          <div class="settings-row">
            <span class="settings-text">
              <span class="settings-label">Notendiagramm</span>
              <span class="settings-hint">Darstellung unter Noten › Diagramm</span>
            </span>
            ${segmented(GRADE_CHART_OPTIONS, getGradeChart(), { label: "Notendiagramm", attr: "data-grade-chart", modifier: "small" })}
          </div>
        </div>
      </div>
      ${installSection()}
      <button id="logout-button" class="button-primary button-primary--ghost">Abmelden</button>
      <div class="app-disclaimer">
        bessere.schule ist eine inoffizielle App und nicht mit beste.schule verbunden.
        <br><a class="legal-link" href="#/mehr/rechtliches">Impressum &amp; Datenschutz</a>
      </div>
    </div>`;

  container.querySelector("#install-button")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    const outcome = await promptInstall();
    if (outcome === "accepted") {
      // Shows "installed" only once opened standalone; say so meanwhile.
      button.replaceWith(
        Object.assign(document.createElement("div"), {
          className: "text-note",
          textContent: "Installiert — zu finden auf dem Home-Bildschirm.",
        })
      );
      return;
    }
    // Dismissed: the event is spent until the next page load.
    button.disabled = false;
    button.textContent = "Zum Home-Bildschirm hinzufügen";
  });

  container.querySelector("#cutoff-picker").addEventListener("change", (e) => {
    setCutoffHour(Number(e.target.value));
    // Heute reads it on its next mount.
  });

  container.querySelector("#theme-picker").addEventListener("change", (e) => {
    setThemePreference(e.target.value);
  });

  container.querySelector(".ac-setting").addEventListener("click", () => {
    openAccentSheet(container, {
      options: ACCENT_OPTIONS,
      current: getAccent(),
      onSelect: (value) => {
        setAccent(value);
        applyAccent(value);
      },
    });
  });

  container.querySelector("[data-grade-chart]").parentElement.addEventListener("click", (e) => {
    const button = e.target.closest("[data-grade-chart]");
    if (!button) return;
    setGradeChart(button.dataset.gradeChart);
    setPressed(container, "data-grade-chart", button.dataset.gradeChart);
  });

  container.querySelector("#student-switcher")?.addEventListener("change", (e) => {
    setSelectedStudentId(Number(e.target.value));
    resetContext();
    clearCache();
    navigate("/heute");
  });

  // Loads after the page; without a next break the box stays hidden.
  ensureContext()
    .then(getFerienData)
    .then(({ next }) => {
      const box = container.querySelector("#mehr-ferien");
      if (!box || !next) return;
      box.innerHTML = `
        <div class="mehr-ferien-text">
          <div class="mehr-ferien-top">
            <span class="eyebrow">Nächste Ferien</span>
            <span class="mehr-ferien-when">${escapeHtml(relativeDays(next.from))}</span>
          </div>
          <div class="mehr-ferien-title">${escapeHtml(next.name)}</div>
          <div class="mehr-ferien-dates">${escapeHtml(ferienRangeLabel(next))}</div>
        </div>
        <span class="mt-chevron" aria-hidden="true">›</span>`;
      box.hidden = false;
    })
    .catch(() => {
      // The Ferien page still shows the error.
    });

  fetchSchool()
    .then((school) => {
      const target = container.querySelector("#mehr-school");
      if (!target || !school?.name) return;
      const klasse = current?.className ? `${current.className} · ` : "";
      target.textContent = `${klasse}${school.name}`;
    })
    .catch(() => {
      // The class from the student record is enough.
    });

  getMitteilungenData()
    .then(({ unreadCount }) => {
      const target = container.querySelector("#mehr-unread");
      if (!target || unreadCount === 0) return;
      target.outerHTML = `<span class="pill pill--room">${unreadCount} ungelesen</span>`;
    })
    .catch(() => {
      // The list shows its own error.
    });

  container.querySelector("#logout-button").addEventListener("click", () => {
    clearSession();
    resetContext();
    clearCache();
    navigate("/heute");
  });
}
