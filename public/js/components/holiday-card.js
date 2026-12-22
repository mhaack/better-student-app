// Heute's card for Ferien and single days off: picture, headline and the first
// day back; Ferien add a countdown.
import { ILLUSTRATIONS } from "./holiday-illustrations.js";
import { progressBar } from "./jetzt.js";
import { escapeHtml } from "../util/dom.js";
import { formatClock, formatWeekdayDate, formatWeekdayShortDate } from "../util/format.js";

// Matched against the holiday's name in the data.
const THEMES = [
  ["Herbst", "autumn", "Drachen steigen lassen, Kastanien sammeln, ausschlafen."],
  ["Weihnacht", "christmas", "Ausschlafen, Plätzchen essen, nichts müssen."],
  ["Winter", "winter", "Schlitten raus, Hefte zu."],
  ["Oster", "easter", "Eier suchen, Schokolade finden, ausschlafen."],
  ["Pfingst", "pentecost", "Raus in die Sonne, die Hefte bleiben zu."],
  ["Sommer", "summer", "Sonne, Wasser und kein einziger Wecker."],
];
const FALLBACK_ART = "free-day";
const FALLBACK_TEXT = "Ausschlafen und nichts müssen.";
const DAY_OFF_TEXT = "Ein Tag ohne Stundenplan. Mach was Schönes draus.";
const DAY_OFF = {
  tomorrow: { title: "Morgen ist frei!", text: DAY_OFF_TEXT },
  today: { title: "Heute ist frei!", text: DAY_OFF_TEXT },
  weekend: { title: "Langes Wochenende!", text: "Drei Tage frei am Stück." },
};

/** Illustration and line of text for a break. */
export function holidayTheme(name) {
  const [, art, text] = THEMES.find(([part]) => name.includes(part)) ?? [null, FALLBACK_ART, FALLBACK_TEXT];
  return { art, text };
}

/** "Schule geht weiter"; with "Morgen" and the first lesson the day before. */
function backRow(firstSchoolDay, tomorrow, lesson) {
  const date = `${tomorrow ? "Morgen, " : ""}${formatWeekdayDate(firstSchoolDay)}`;
  const lessonLine = lesson
    ? `<span class="holiday-card__lesson">${escapeHtml(`${lesson.period}. Stunde ${lesson.subject ?? lesson.subjectShort ?? ""}, ${formatClock(lesson.from)} Uhr`)}</span>`
    : "";
  return `
    <div class="holiday-card__back">
      <span>Schule geht weiter</span>
      <span class="holiday-card__date">${escapeHtml(date)}${lessonLine}</span>
    </div>`;
}

function card({ art, name, title, text, countdown = "", back }) {
  return `
    <div class="holiday-card">
      ${ILLUSTRATIONS[art]}
      <div class="holiday-card__body">
        <div class="holiday-card__intro">
          <div class="eyebrow holiday-card__name">${escapeHtml(name)}</div>
          <div class="holiday-card__title">${title}</div>
          <div class="holiday-card__text">${text}</div>
        </div>
        ${countdown}
        ${back}
      </div>
    </div>`;
}

function countdownBlock({ daysLeft, progress, from, to }) {
  return `
    <div class="holiday-card__count">
      <div class="holiday-card__days">
        <span class="holiday-card__number">${daysLeft}</span>
        <span>${daysLeft === 1 ? "Ferientag" : "Ferientage"} übrig</span>
      </div>
      ${progressBar(progress, "holiday-card__bar", "Verlauf der Ferien")}
      <div class="holiday-card__range">
        <span>${escapeHtml(formatWeekdayShortDate(from))}</span>
        <span>${escapeHtml(formatWeekdayShortDate(to))}</span>
      </div>
    </div>`;
}

/** @param {object} holiday `holiday` of getHeuteData */
export function holidayCard(holiday) {
  const theme = holidayTheme(holiday.name);
  const tomorrow = holiday.daysLeft === 1;
  return card({
    art: theme.art,
    name: holiday.name,
    title: tomorrow ? "Morgen geht’s wieder los" : "Schöne Ferien!",
    text: tomorrow ? "Noch einmal ausschlafen, dann den Ranzen packen." : theme.text,
    countdown: countdownBlock(holiday),
    back: backRow(holiday.firstSchoolDay, tomorrow, holiday.firstLesson),
  });
}

/** @param {object} dayOff `dayOff` of getHeuteData */
export function dayOffCard(dayOff) {
  return card({
    art: FALLBACK_ART,
    name: dayOff.name,
    ...DAY_OFF[dayOff.kind],
    back: backRow(dayOff.firstSchoolDay, dayOff.daysToSchool === 1, dayOff.firstLesson),
  });
}
