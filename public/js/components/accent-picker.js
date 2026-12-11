// Akzentfarbe: a settings row whose pill opens a single-select sheet. Choosing
// a row applies at once; the sheet only closes (Fertig, scrim, Escape).
import { escapeHtml } from "../util/dom.js";
import { closeDetailSheet, mountSheet } from "./detail-sheet.js";
import { ICONS } from "./icons.js";

/** @typedef {{ value: string, label: string, isDefault?: boolean }} AccentOption */

const ARROW_STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * @param {AccentOption[]} options
 * @param {string} current
 */
export function accentRow(options, current) {
  const selected = selectedOption(options, current);
  return `
    <button type="button" class="settings-row ac-setting" aria-haspopup="dialog">
      <span class="settings-text"><span class="settings-label">Akzentfarbe</span></span>
      <span class="ac-pill">
        ${squares()}
        <span class="ac-pill__name" data-accent-name>${escapeHtml(selected.label)}</span>
        <span class="ac-pill__chevron" aria-hidden="true">${ICONS.chevronDown}</span>
      </span>
    </button>`;
}

/**
 * @param {AccentOption[]} options
 * @param {string} current
 */
export function accentSheet(options, current) {
  const selected = selectedOption(options, current);
  const rows = options
    .map((o) => {
      const on = o === selected;
      const note = o.isDefault ? '<span class="ac-note"> · Standard</span>' : "";
      return `
        <button type="button" role="radio" class="ac-row" data-value="${escapeHtml(o.value)}" aria-checked="${on}" tabindex="${on ? 0 : -1}">
          <span class="ac-radio" aria-hidden="true"></span>
          <span class="ac-name">${escapeHtml(o.label)}${note}</span>
          ${squares(" ac-squares--row", o.value)}
        </button>`;
    })
    .join("");

  return `
    <div class="detail-sheet sf-sheet ac-sheet" role="dialog" aria-modal="true" aria-labelledby="ac-title">
      <div class="detail-handle" aria-hidden="true"></div>
      <h2 id="ac-title" class="detail-title sf-title">Akzentfarbe</h2>
      <div class="sf-list ac-list" role="radiogroup" aria-labelledby="ac-title">${rows}
      </div>
      <div class="ac-legend">
        <span class="ac-legend__item"><span class="ac-sq ac-sq--light" aria-hidden="true"></span>hell · Sonstige</span>
        <span class="ac-legend__item"><span class="ac-sq ac-sq--dark" aria-hidden="true"></span>dunkel · Klassenarbeiten, Akzent</span>
      </div>
      <button type="button" class="button-primary sf-apply ac-done">Fertig</button>
    </div>`;
}

/**
 * Opens the sheet from the row; `onSelect(value)` runs for every new choice.
 *
 * @param {HTMLElement} container
 * @param {{ options: AccentOption[], current: string, onSelect: (value: string) => void }} options
 */
export function openAccentSheet(container, { options, current, onSelect }) {
  const backdrop = mountSheet(container, { html: accentSheet(options, current) });
  const radios = [...backdrop.querySelectorAll('[role="radio"]')];

  function select(radio, focus) {
    for (const r of radios) {
      const on = r === radio;
      r.setAttribute("aria-checked", String(on));
      r.tabIndex = on ? 0 : -1;
    }
    if (focus) radio.focus();
    const label = options.find((o) => o.value === radio.dataset.value)?.label ?? "";
    for (const name of container.querySelectorAll("[data-accent-name]")) name.textContent = label;
    onSelect(radio.dataset.value);
  }

  const list = backdrop.querySelector(".ac-list");
  list.addEventListener("click", (e) => {
    const radio = e.target.closest('[role="radio"]');
    if (radio && radio.getAttribute("aria-checked") !== "true") select(radio, false);
  });
  list.addEventListener("keydown", (e) => {
    const step = ARROW_STEP[e.key];
    const index = radios.indexOf(e.target.closest('[role="radio"]'));
    if (!step || index === -1) return;
    e.preventDefault();
    select(radios[(index + step + radios.length) % radios.length], true);
  });

  backdrop.querySelector(".ac-done").addEventListener("click", () => closeDetailSheet(container));

  radios.find((r) => r.tabIndex === 0)?.focus({ preventScroll: true });
}

/**
 * Light (Sonstige) then dark (Klassenarbeiten, accent) square. They read --a-*,
 * so a data-accent on the wrapper shows that palette, and none shows the app's.
 */
function squares(modifier = "", accent = "") {
  const scope = accent ? ` data-accent="${escapeHtml(accent)}"` : "";
  return `<span class="ac-squares${modifier}"${scope} aria-hidden="true"><span class="ac-sq ac-sq--light"></span><span class="ac-sq ac-sq--dark"></span></span>`;
}

function selectedOption(options, current) {
  return options.find((o) => o.value === current) ?? options[0];
}
