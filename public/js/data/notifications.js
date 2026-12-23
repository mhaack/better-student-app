import { fetchAnnouncements, fetchGrades, fetchNotifications, fetchRole } from "./repository.js";
import { markNewGrades } from "../domain/grades.js";
import { getChildren } from "../state/children.js";

const KIND_BY_ACTION = { created: "new", updated: "changed" };

// Entries without a grade id must not collapse into one bucket.
const gradeKey = (entry) => entry.gradeId ?? `notification-${entry.id}`;

/** Newest first; Array.sort is stable, so ties keep the feed order. */
function newestFirst(items) {
  return [...items].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}

/**
 * One entry per grade. An update outranks the creation even if its timestamp is
 * older, so a grade that was created and later changed shows once, as changed.
 */
function onePerGrade(entries) {
  const best = new Map();
  for (const entry of entries) {
    if (entry.type !== "grade") continue;
    const key = gradeKey(entry);
    const current = best.get(key);
    if (!current || outranks(entry, current)) best.set(key, entry);
  }
  return entries.filter((e) => e.type !== "grade" || best.get(gradeKey(e)) === e);
}

function outranks(entry, best) {
  if (entry.action !== best.action) return entry.action === "updated";
  return (entry.createdAt ?? "") > (best.createdAt ?? "");
}

/** The subject page, in the grade's Halbjahr: the feed spans every year and interval. */
function gradeHref(subjectId, intervalId) {
  if (subjectId == null) return null;
  return intervalId != null ? `#/noten/${subjectId}/${intervalId}` : `#/noten/${subjectId}`;
}

function gradeItem(entry, grades) {
  const grade = grades.find((g) => g.id === entry.gradeId) ?? null;
  return {
    id: entry.id,
    kind: KIND_BY_ACTION[entry.action],
    unread: entry.unread,
    createdAt: entry.createdAt,
    href: gradeHref(entry.subjectId, grade?.collection?.intervalId),
    subjectName: grade?.subjectName ?? entry.subjectName,
    collectionName: grade?.collection?.name ?? entry.collectionName,
    grade,
    title: null,
    sender: null,
  };
}

function infoItem(entry, announcements) {
  const announcement = announcements.find((a) => a.id === entry.announcementId);
  return {
    id: entry.id,
    kind: "info",
    unread: entry.unread,
    createdAt: entry.createdAt,
    // The detail page errors for an announcement that isn't in the list.
    href: announcement ? `#/mehr/mitteilungen/${announcement.id}` : null,
    subjectName: null,
    collectionName: null,
    grade: null,
    title: entry.title,
    sender: announcement?.author ?? null,
  };
}

/**
 * Filters, dedupes and joins the bell feed for the Benachrichtigungen screen. Pure.
 * `siblingsOnly` holds the announcements that only reached other children.
 */
export function prepareNotifications(
  notifications,
  { grades, announcements, studentId, siblingsOnly = new Set() }
) {
  const relevant = notifications.filter((n) => {
    // Announcement entries don't say which child they are about.
    if (n.type === "announcement") return !siblingsOnly.has(n.announcementId);
    return n.type === "grade" && n.action in KIND_BY_ACTION && (n.studentId == null || n.studentId === studentId);
  });

  const items = onePerGrade(relevant).map((n) =>
    n.type === "grade" ? gradeItem(n, grades) : infoItem(n, announcements)
  );
  const sorted = newestFirst(items);
  const unread = sorted.filter((i) => i.unread);
  return { unread, read: sorted.filter((i) => !i.unread), unreadCount: unread.length };
}

/**
 * The announcements of the student and the ids that only siblings got. An id in
 * nobody's list, or a list that didn't load, hides nothing.
 */
async function fetchAnnouncementsOf(studentId) {
  const siblings = getChildren().filter((c) => c.id !== studentId);
  const [own, ...others] = await Promise.all(
    [studentId, ...siblings.map((c) => c.id)].map((id) => fetchAnnouncements(id).catch(() => null))
  );
  if (!own) return { announcements: [], siblingsOnly: new Set() };
  const ownIds = new Set(own.map((a) => a.id));
  const siblingIds = others.flatMap((list) => list ?? []).map((a) => a.id);
  return { announcements: own, siblingsOnly: new Set(siblingIds.filter((id) => !ownIds.has(id))) };
}

export async function getNotificationsData(studentId, scale) {
  // A failing `/api/me` only costs the grades' read markers.
  const [notifications, grades, { announcements, siblingsOnly }, role] = await Promise.all([
    fetchNotifications(),
    fetchGrades(studentId, { scale }),
    // Never rejects; the feed is worth showing without the senders.
    fetchAnnouncementsOf(studentId),
    fetchRole(),
  ]);
  return prepareNotifications(notifications, {
    grades: markNewGrades(grades, role),
    announcements,
    studentId,
    siblingsOnly,
  });
}

/**
 * Unread entries per child id, counted like the bell; empty if the feed fails.
 * @param {{ id: number }[]} children
 * @returns {Promise<Map<number, number>>}
 */
export async function unreadCountsByChild(children) {
  try {
    const notifications = await fetchNotifications();
    const entries = await Promise.all(
      children.map(async ({ id }) => {
        // The count needs no grades: they only add names and links.
        const options = { grades: [], studentId: id, ...(await fetchAnnouncementsOf(id)) };
        return [id, prepareNotifications(notifications, options).unreadCount];
      })
    );
    return new Map(entries);
  } catch {
    return new Map();
  }
}

/** For the bell: a failing feed means no badge, never an error on Heute. */
export async function unreadNotificationCount(studentId, scale) {
  try {
    return (await getNotificationsData(studentId, scale)).unreadCount;
  } catch {
    return 0;
  }
}
