// The children of a parent account: who gets the switcher and how each child is named.

/** "9b", "10", "7/2": class names that read well after "Klasse". */
const SHORT_CLASS = /^\d{1,2}(\s?[a-z]|[./-]\d)?$/i;

/** @typedef {{ id: number, firstName: string, fullFirstName?: string, lastName: string, className: string }} Child */

/** Only a guardian with two or more children chooses; a teacher's token may list many students. */
export function switchableChildren(students, role) {
  return role === "guardian" && students.length > 1 ? students : [];
}

/** The stored child if the account still has it, else the first one. */
export function resolveSelectedId(students, storedId) {
  return (students.find((s) => s.id === storedId) ?? students[0])?.id ?? null;
}

export function fullName(child) {
  return [firstNameOf(child), child.lastName].filter(Boolean).join(" ");
}

/** The first name, or the full name if a sibling shares it. */
export function shortName(child, children) {
  const first = firstNameOf(child);
  const shared = children.some((c) => c.id !== child.id && firstNameOf(c) === first);
  return shared ? fullName(child) : first;
}

/** "Klasse 9b", but "11BIO – Tutorenkurs" as it is. */
export function classLabel(className) {
  const name = String(className ?? "").trim();
  return SHORT_CLASS.test(name) ? `Klasse ${name}` : name;
}

function firstNameOf(child) {
  return child.firstName || child.fullFirstName || "";
}
