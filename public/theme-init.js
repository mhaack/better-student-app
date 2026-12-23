// Applies the saved theme and accent (the selected child's, else the shared
// one) before first paint, so nothing flashes in another color, and decides whether the intro plays: only when signed in, since a
// login screen follows otherwise. Must stay a render-blocking classic script
// (modules defer) and can't be inline (CSP). Keep the colors in
// sync with js/state/theme.js, THEME_KEY, ACCENT_* and readSetting with
// js/state/settings.js, STUDENT_KEY and TOKEN_KEY with js/state/auth-store.js.
(() => {
  var THEME_KEY = "schulblick.theme";
  var THEME_COLOR = { light: "#F6F3EE", dark: "#14120F" };
  var ACCENT_KEY = "schulblick.accent";
  var ACCENT_OPTIONS = ["pflaume", "gruen", "petrol", "pink"]; // rost is the default, no attribute

  var STUDENT_KEY = "schulblick.selectedStudentId";

  function readSetting(key) {
    try {
      const id = window.localStorage.getItem(STUDENT_KEY) || window.sessionStorage.getItem(STUDENT_KEY);
      const own = id ? window.localStorage.getItem(`bs.${id}.${key.replace("schulblick.", "")}`) : null;
      return own === null ? window.localStorage.getItem(key) : own;
    } catch {
      return null;
    }
  }

  var stored = readSetting(THEME_KEY);

  if (stored === "light" || stored === "dark") {
    document.documentElement.dataset.theme = stored;
  }

  var resolved =
    stored === "light" || stored === "dark"
      ? stored
      : window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";

  var meta = document.getElementById("theme-color-meta");
  if (meta) meta.setAttribute("content", THEME_COLOR[resolved]);

  var accent = readSetting(ACCENT_KEY);
  if (ACCENT_OPTIONS.indexOf(accent) !== -1) document.documentElement.dataset.accent = accent;

  var TOKEN_KEY = "schulblick.token";
  var signedIn;
  try {
    signedIn = Boolean(window.localStorage.getItem(TOKEN_KEY) || window.sessionStorage.getItem(TOKEN_KEY));
  } catch {
    signedIn = false;
  }
  if (signedIn) document.documentElement.dataset.splash = "on";
})();
