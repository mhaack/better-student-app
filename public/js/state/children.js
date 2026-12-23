// The children a parent account can switch between, and the switch itself.
import {
  getRole,
  getSelectedStudentId,
  getStudents,
  setRole,
  setSelectedStudentId,
  setStudents,
} from "./auth-store.js";
import { resolveSelectedId, switchableChildren } from "../domain/children.js";

/** The children to choose from; empty for students and for parents of one child. */
export function getChildren() {
  return switchableChildren(getStudents(), getRole());
}

/** The selected child, or null where there is nothing to choose. */
export function getSelectedChild() {
  const id = getSelectedStudentId();
  return getChildren().find((c) => c.id === id) ?? null;
}

/**
 * Switches to a child of this account; false if it isn't one or already shown.
 * No cache is cleared: everything that depends on the child is keyed by its id.
 */
export function selectChild(id) {
  if (id === getSelectedStudentId() || !getChildren().some((c) => c.id === id)) return false;
  setSelectedStudentId(id);
  return true;
}

/**
 * Stores what the account's own API response lists, keeping the selection if
 * that child is still there. A null role (failed `/api/me`) keeps the known one.
 * @returns {boolean} whether the switcher or the selection changed
 */
export function storeAccount(students, role) {
  const snapshot = () => JSON.stringify([getChildren(), getSelectedStudentId()]);
  const before = snapshot();
  setStudents(students);
  if (role) setRole(role);
  const selected = resolveSelectedId(students, getSelectedStudentId());
  if (selected !== getSelectedStudentId()) setSelectedStudentId(selected);
  return snapshot() !== before;
}
