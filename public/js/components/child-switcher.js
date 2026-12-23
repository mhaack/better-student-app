// Kind wechseln: the person icon on Heute and Mehr, and the sheet it opens.
// Only for parents of several children; everyone else gets no icon.
import { classLabel, fullName, shortName } from "../domain/children.js";
import { unreadCountsByChild } from "../data/notifications.js";
import { navigate } from "../router.js";
import { getChildren, getSelectedChild, selectChild } from "../state/children.js";
import { applyAppearance } from "../state/theme.js";
import { escapeHtml } from "../util/dom.js";
import { closeDetailSheet, mountSheet } from "./detail-sheet.js";
import { ICONS } from "./icons.js";

// The live region in the shell; it outlives the screens, so a switch is still read out.
export const ANNOUNCER_ID = "announcer";

/** @typedef {import("../domain/children.js").Child} Child */

/** The icon's label; `hasNews` is what the dot shows. */
export function childButtonLabel(name, hasNews = false) {
  return `Kind wechseln, ${name} ausgewählt${hasNews ? ", Neues bei einem anderen Kind" : ""}`;
}

/** The icon, or nothing where there is no child to choose. */
export function childButton(children, selected) {
  if (!selected) return "";
  const label = childButtonLabel(shortName(selected, children));
  return `<button type="button" class="head-icon child-button" aria-haspopup="dialog" aria-label="${escapeHtml(label)}">${ICONS.person}</button>`;
}

/**
 * Rows are buttons, not radios: arrow keys in a radio group would switch the child.
 * @param {Child[]} children
 * @param {number} selectedId
 */
export function childSheet(children, selectedId) {
  const rows = children
    .map((child) => {
      const klasse = classLabel(child.className);
      return `
        <button type="button" class="ac-row cs-row" data-child-id="${escapeHtml(child.id)}"${child.id === selectedId ? ' aria-current="true"' : ""}>
          <span class="ac-radio" aria-hidden="true"></span>
          <span class="cs-text">
            <span class="ac-name">${escapeHtml(fullName(child))}</span>
            ${klasse ? `<span class="cs-class">${escapeHtml(klasse)}</span>` : ""}
          </span>
          <span class="cs-new"></span>
        </button>`;
    })
    .join("");
  return `
    <div class="detail-sheet sf-sheet" role="dialog" aria-modal="true" aria-labelledby="cs-title">
      <div class="detail-handle" aria-hidden="true"></div>
      <h2 id="cs-title" class="detail-title sf-title">Kind wählen</h2>
      <div class="sf-list">${rows}
      </div>
      <button type="button" class="button-primary sf-apply cs-close">Schließen</button>
    </div>`;
}

/** Whether a child other than the selected one has unread entries. */
export function hasNewsElsewhere(counts, selectedId) {
  return [...counts].some(([id, count]) => id !== selectedId && count > 0);
}

/** Wires the icon; choosing a child redraws the screen at `path`. */
export function bindChildButton(container, path) {
  const button = container.querySelector(".child-button");
  if (!button) return;
  const children = getChildren();
  const selected = getSelectedChild();

  button.addEventListener("click", () => openChildSheet(container, { children, selected, path }));

  unreadCountsByChild(children).then((counts) => {
    if (!button.isConnected || !hasNewsElsewhere(counts, selected.id)) return;
    button.setAttribute("aria-label", childButtonLabel(shortName(selected, children), true));
    button.insertAdjacentHTML("beforeend", '<span class="child-dot" aria-hidden="true"></span>');
  });
}

function openChildSheet(container, { children, selected, path }) {
  const backdrop = mountSheet(container, { html: childSheet(children, selected.id) });

  backdrop.querySelector(".cs-close").addEventListener("click", () => closeDetailSheet(container));
  backdrop.querySelector(".sf-list").addEventListener("click", (e) => {
    const row = e.target.closest("[data-child-id]");
    if (!row) return;
    closeDetailSheet(container);
    const child = children.find((c) => c.id === Number(row.dataset.childId));
    if (!selectChild(child.id)) return;
    applyAppearance();
    navigate(path);
    // navigate() has already drawn the new screen's head.
    document.querySelector(".child-button")?.focus({ preventScroll: true });
    document.getElementById(ANNOUNCER_ID).textContent = `${shortName(child, children)} ausgewählt`;
  });

  backdrop.querySelector('[aria-current="true"]')?.focus({ preventScroll: true });

  // Cached with the dot's request, so usually there at once.
  unreadCountsByChild(children).then((counts) => {
    for (const [id, count] of counts) {
      if (count > 0) backdrop.querySelector(`[data-child-id="${id}"] .cs-new`).textContent = `${count} neu`;
    }
  });
}
