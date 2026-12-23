// Preferences on this device. Not sensitive, so plain localStorage. Parents of
// several children have one set per child, under "<key>.<student id>"; the plain
// key is everyone else's and what a child without its own value starts with.
import { getSelectedStudentId } from "./auth-store.js";
import { getChildren } from "./children.js";
import { DEFAULT_CUTOFF_HOUR, CUTOFF_HOUR_OPTIONS } from "../domain/school-day.js";

const CUTOFF_KEY = "schulblick.dayCutoffHour";
const GRADE_CHART_KEY = "schulblick.gradeChart";
const GRADE_CHART_OPTIONS = ["bar", "donut"];
const DEFAULT_GRADE_CHART = "bar";
const GRADE_UNIT_KEY = "schulblick.gradeUnit";
const GRADE_UNIT_OPTIONS = ["points", "notes"];
const DEFAULT_GRADE_UNIT = "points";
// THEME_KEY, ACCENT_KEY, ACCENT_OPTIONS and the per-child keys are duplicated in
// /theme-init.js; keep them in sync.
const THEME_KEY = "schulblick.theme";
const THEME_OPTIONS = ["system", "light", "dark"];
const DEFAULT_THEME = "system";
const ACCENT_KEY = "schulblick.accent";
const ACCENT_OPTIONS = ["rost", "pflaume", "gruen", "petrol", "pink"];
const DEFAULT_ACCENT = "rost";

/** The cutoff hour for "Heute"; anything not on the offered list falls back. */
export function getCutoffHour() {
  return Number(readChoice(CUTOFF_KEY, CUTOFF_HOUR_OPTIONS.map(String), DEFAULT_CUTOFF_HOUR));
}

export function setCutoffHour(hour) {
  writeSetting(CUTOFF_KEY, String(hour));
}

/** "system", "light" or "dark"; state/theme.js applies it. */
export function getThemePreference() {
  return readChoice(THEME_KEY, THEME_OPTIONS, DEFAULT_THEME);
}

export function setThemePreference(value) {
  writeSetting(THEME_KEY, value);
}

/** The Noten chart type: "bar" or "donut"; anything else falls back to "bar". */
export function getGradeChart() {
  return readChoice(GRADE_CHART_KEY, GRADE_CHART_OPTIONS, DEFAULT_GRADE_CHART);
}

export function setGradeChart(value) {
  writeSetting(GRADE_CHART_KEY, value);
}

/** Oberstufe charts in "points" (0–15) or converted to "notes" (1–6); default points. */
export function getGradeUnit() {
  return readChoice(GRADE_UNIT_KEY, GRADE_UNIT_OPTIONS, DEFAULT_GRADE_UNIT);
}

export function setGradeUnit(value) {
  writeSetting(GRADE_UNIT_KEY, value);
}

/** The accent palette, a [data-accent] in tokens.css; default Rost. */
export function getAccent() {
  return readChoice(ACCENT_KEY, ACCENT_OPTIONS, DEFAULT_ACCENT);
}

export function setAccent(value) {
  writeSetting(ACCENT_KEY, value);
}

/** The selected student's own key, as theme-init.js builds it too. */
function ownKey(key) {
  const id = getSelectedStudentId();
  return id === null ? null : `${key}.${id}`;
}

/** The selected child's value, else the shared one; the fallback if it isn't one of `options`. */
function readChoice(key, options, fallback) {
  try {
    const own = ownKey(key);
    const stored = (own && window.localStorage.getItem(own)) ?? window.localStorage.getItem(key);
    return options.includes(stored) ? stored : fallback;
  } catch {
    return fallback;
  }
}

function writeSetting(key, value) {
  try {
    const own = ownKey(key);
    // An own value stays in charge even if the siblings have left the account.
    const useOwn = own && (getChildren().length > 0 || window.localStorage.getItem(own) !== null);
    window.localStorage.setItem(useOwn ? own : key, value);
  } catch {
    // No storage: applies to this page load only.
  }
}
