// Applies the theme and accent of state/settings.js to the page: [data-theme]
// overrides the OS preference and [data-accent] picks the palette in tokens.css.
import { getAccent, getThemePreference } from "./settings.js";

const THEME_COLOR = { light: "#F6F3EE", dark: "#14120F" };

/** Both, for the selected child: after a switch and once the account is known. */
export function applyAppearance() {
  applyTheme(getThemePreference());
  applyAccent(getAccent());
}

/**
 * @param {"system" | "light" | "dark"} value
 */
export function applyTheme(value) {
  if (value === "light" || value === "dark") {
    document.documentElement.dataset.theme = value;
  } else {
    delete document.documentElement.dataset.theme;
  }

  const resolved =
    value === "light" || value === "dark"
      ? value
      : window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  document.getElementById("theme-color-meta")?.setAttribute("content", THEME_COLOR[resolved]);
}

/** Switches the palette in tokens.css; the default needs no attribute. */
export function applyAccent(value) {
  if (value && value !== "rost") {
    document.documentElement.dataset.accent = value;
  } else {
    delete document.documentElement.dataset.accent;
  }
}
