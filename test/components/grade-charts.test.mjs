// The Noten › Diagramm chart bodies: stacked bars, donut and table as HTML strings.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { barChart, distributionTable, donutChart, gradeDetail } from "../../public/js/components/grade-charts.js";
import { gradeDistribution } from "../../public/js/domain/grade-distribution.js";

// The design's Sek I example: 27 Noten, 7/10/6/3/1/0 per Note.
const SEK1 = [
  [1, "ka", 2],
  [1, "sl", 5],
  [2, "ka", 3],
  [2, "sl", 7],
  [3, "ka", 2],
  [3, "sl", 4],
  [4, "ka", 1],
  [4, "sl", 2],
  [5, "sl", 1],
].flatMap(([value, kind, n]) => Array.from({ length: n }, () => ({ subjectId: 1, value, kind })));

const notes = (entries) => gradeDistribution(entries, { scale: "grade_1_6", unit: "notes" });
const points = (entries) => gradeDistribution(entries, { scale: "points_0_15", unit: "points" });
const entry = (value, kind = "sl") => ({ subjectId: 1, value, kind });
const count = (html, needle) => html.split(needle).length - 1;
const texts = (html, cls) => [...html.matchAll(new RegExp(`class="${cls}"[^>]*>([^<]*)<`, "g"))].map((m) => m[1]);

describe("barChart", () => {
  test("stacks Klassenarbeiten below Sonstige with one segment each", () => {
    const html = barChart(notes(SEK1), { kaLabel: "Klassenarbeiten" });
    assert.equal(count(html, "gc-bar gc-bar--ka"), 4);
    assert.equal(count(html, "gc-bar gc-bar--sl"), 5);
    assert.ok(html.indexOf("gc-bar--ka") < html.indexOf("gc-bar--sl"));
  });

  test("writes the total above every non-empty bar only", () => {
    const html = barChart(notes(SEK1), { kaLabel: "Klassenarbeiten" });
    assert.deepEqual(texts(html, "gc-total"), ["7", "10", "6", "3", "1"]);
  });

  test("labels the x axis with Note 1 to 6", () => {
    const html = barChart(notes(SEK1), { kaLabel: "Klassenarbeiten" });
    assert.deepEqual(texts(html, "gc-xlabel"), ["1", "2", "3", "4", "5", "6"]);
  });

  test("rounds the axis to 12 with ticks every 4 when the tallest bar is 10", () => {
    const html = barChart(notes(SEK1), { kaLabel: "Klassenarbeiten" });
    assert.deepEqual(texts(html, "gc-tick"), ["0", "4", "8", "12"]);
  });

  test("rounds the axis to 6 with ticks every 2 when the tallest bar is 5", () => {
    const entries = [15, 13, 13, 13, 13, 13].map((value) => entry(value));
    const html = barChart(points(entries), { kaLabel: "Klausuren" });
    assert.deepEqual(texts(html, "gc-tick"), ["0", "2", "4", "6"]);
  });

  test("draws 16 point bars from 15 to 0, each labelled", () => {
    const entries = Array.from({ length: 16 }, (_, value) => entry(value, "ka"));
    const html = barChart(points(entries), { kaLabel: "Klausuren" });
    assert.equal(count(html, "gc-bar gc-bar--ka"), 16);
    assert.deepEqual(texts(html, "gc-xlabel gc-xlabel--dense"), Array.from({ length: 16 }, (_, i) => String(15 - i)));
  });

  test("rounds only the top segment of a stack", () => {
    const html = barChart(notes([entry(2, "ka"), entry(2, "sl"), entry(3, "ka")]), { kaLabel: "Klassenarbeiten" });
    const paths = [...html.matchAll(/class="gc-bar gc-bar--(ka|sl) gc-shape" d="([^"]+)"/g)];
    const [stackedKa, stackedSl, loneKa] = paths.map((m) => m[2]);
    assert.ok(!stackedKa.includes("Q"));
    assert.ok(stackedSl.includes("Q"));
    assert.ok(loneKa.includes("Q"));
  });

  test("is a labelled group whose label sums up each bar", () => {
    const html = barChart(notes(SEK1), { kaLabel: "Klassenarbeiten" });
    assert.ok(html.includes('role="group"'));
    assert.ok(!html.includes('role="img"'));
    assert.ok(html.includes('viewBox="0 0 306 184"'));
    assert.ok(html.includes("Balkendiagramm, 27 Noten je Note. Note 1: 7 (Klassenarbeiten 2, Sonstige 5);"));
    assert.ok(!html.includes("Note 6: 0"));
  });

  test("names points in the label of an Oberstufe chart", () => {
    const html = barChart(points([entry(14, "ka")]), { kaLabel: "Klausuren" });
    assert.ok(html.includes("Balkendiagramm, 1 Note je Punktzahl. 14 Punkte: 1 (Klausuren 1, Sonstige 0)"));
  });

  test("puts the KA label and Sonstige Leistungen in the legend", () => {
    const html = barChart(notes(SEK1), { kaLabel: "Klausuren" });
    assert.ok(html.includes('<span class="gc-swatch gc-swatch--ka" aria-hidden="true"></span>Klausuren</li>'));
    assert.ok(html.includes('<span class="gc-swatch gc-swatch--sl" aria-hidden="true"></span>Sonstige Leistungen</li>'));
  });

  test("escapes the KA label", () => {
    const html = barChart(notes(SEK1), { kaLabel: "<b>KA</b>" });
    assert.ok(!html.includes("<b>"));
  });
});

describe("donutChart", () => {
  const KA = { kaLabel: "Klassenarbeiten" };
  const labels = (html) => [...html.matchAll(/<tspan class="gc-label__n">(\d+)×<\/tspan> <tspan class="gc-label__value">([^<]+)</g)].map((m) => `${m[1]}× ${m[2]}`);

  test("draws one segment per non-empty Note in its sequence colour", () => {
    const html = donutChart(notes(SEK1), KA);
    assert.equal(count(html, 'class="gc-seg '), 5);
    assert.ok(html.includes("gc-seg gc-seq-1"));
    assert.ok(!html.includes("gc-seg gc-seq-6"));
  });

  test("labels each segment with its count and Note number, without percentages", () => {
    const html = donutChart(notes(SEK1), KA);
    assert.deepEqual(labels(html), ["7× 1", "10× 2", "6× 3", "3× 4", "1× 5"]);
    assert.equal(count(html, 'class="gc-leader"'), 5);
    assert.ok(!html.includes("%"));
  });

  test("labels point values with P in the colour of their Note", () => {
    const html = donutChart(points([entry(14), entry(14), entry(8)]), { kaLabel: "Klausuren" });
    assert.deepEqual(labels(html), ["2× 14 P", "1× 8 P"]);
    assert.ok(html.includes('class="gc-seg gc-seq-1 gc-shape"'));
    assert.ok(html.includes('class="gc-seg gc-seq-3 gc-shape"'));
  });

  test("keeps crowded labels at least a line apart in each column", () => {
    const many = [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 4].map((p) => entry(p));
    const html = donutChart(points(many), { kaLabel: "Klausuren" });
    const placed = [...html.matchAll(/<text class="gc-label" x="[\d.]+" y="([\d.]+)" text-anchor="(start|end)"/g)];
    for (const side of ["start", "end"]) {
      const ys = placed.filter((m) => m[2] === side).map((m) => Number(m[1])).sort((x, y) => x - y);
      for (let k = 1; k < ys.length; k++) assert.ok(ys[k] - ys[k - 1] >= 19.99, `${ys[k]} too close to ${ys[k - 1]}`);
    }
  });

  test("grows taller when a label column needs more room", () => {
    const viewBoxHeight = (html) => Number(html.match(/viewBox="0 0 306 ([\d.]+)"/)[1]);
    const few = donutChart(notes(SEK1), KA);
    const many = donutChart(points([15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((p) => entry(p))), KA);
    assert.equal(viewBoxHeight(few), 176);
    assert.ok(viewBoxHeight(many) > 176);
  });

  test("shows the count and Noten in the centre and every value in the aria-label", () => {
    const html = donutChart(notes(SEK1), KA);
    assert.ok(html.includes('class="gc-donut__count" x="153" y="94" text-anchor="middle" aria-hidden="true">27</text>'));
    assert.ok(html.includes(">Noten</text>"));
    assert.ok(html.includes('aria-label="Kreisdiagramm, Anteil je Note, 27 Noten. 7-mal Note 1; 10-mal Note 2;'));
  });

  test("says Punktzahl in the aria-label for points", () => {
    const html = donutChart(points([entry(14), entry(8)]), KA);
    assert.ok(html.includes("Anteil je Punktzahl, 2 Noten. 1-mal 14 Punkte; 1-mal 8 Punkte"));
  });

  test("draws a full ring when all grades are the same Note", () => {
    const html = donutChart(notes([entry(2), entry(2)]), KA);
    assert.ok(html.includes('<circle class="gc-ring gc-shape gc-seq-2"'));
    assert.ok(!html.includes("gc-seg"));
    assert.deepEqual(labels(html), ["2× 2"]);
  });

  test("ends with the colour footnote naming the KA series", () => {
    const html = donutChart(notes(SEK1), { kaLabel: "Klausuren" });
    assert.ok(html.endsWith('<p class="gc-note">Kräftiger = besser. Klausuren und sonstige Leistungen zusammen.</p>'));
  });

  test("explains that points are coloured by their Note", () => {
    const html = donutChart(points([entry(14), entry(8)]), { kaLabel: "Klausuren" });
    assert.ok(html.includes('<p class="gc-note">Kräftiger = besser (Farbe je Notenstufe). Klausuren und sonstige Leistungen zusammen.</p>'));
  });
});

describe("selectable values", () => {
  const buttons = (html) =>
    [...html.matchAll(/role="button" tabindex="0" data-value="(\d+)" aria-pressed="false" aria-label="([^"]+)"/g)].map((m) => [m[1], m[2]]);

  test("makes every bar with grades a button, and no empty one", () => {
    const html = barChart(notes([entry(2), entry(2), entry(5)]), { kaLabel: "Klausuren" });
    assert.deepEqual(buttons(html), [["2", "Note 2, 2 Noten"], ["5", "Note 5, 1 Note"]]);
  });

  test("makes every segment a button, saying Punkt for 1 and Punkte for 0", () => {
    const html = donutChart(points([entry(1), entry(0)]), { kaLabel: "Klausuren" });
    assert.deepEqual(buttons(html), [["1", "1 Punkt, 1 Note"], ["0", "0 Punkte, 1 Note"]]);
  });
});

describe("gradeDetail", () => {
  const DETAIL = {
    value: 2,
    unit: "notes",
    total: 3,
    percent: 37,
    points: null,
    subjects: [
      { subjectId: 3, name: "Deutsch", short: "De", count: 2 },
      { subjectId: 9, name: "<i>", short: "<i>", count: 1 },
    ],
  };

  test("titles the Note with its count and share", () => {
    const html = gradeDetail(DETAIL);
    assert.ok(html.includes(">Note 2<"));
    assert.ok(html.includes(">3 Noten · 37\u00a0%<"));
  });

  test("links each chip to its subject in the shown Halbjahr", () => {
    const html = gradeDetail(DETAIL, { intervalId: 12 });
    assert.ok(html.includes('<a class="gc-chip" href="#/noten/3/12">'));
    assert.ok(gradeDetail(DETAIL).includes('href="#/noten/3">'));
  });

  test("puts the point range of a converted Note first", () => {
    assert.ok(gradeDetail({ ...DETAIL, points: [12, 10] }).includes(">12–10 P · 3 Noten"));
    assert.ok(gradeDetail({ ...DETAIL, value: 6, points: [0, 0] }).includes(">0 P · 3 Noten"));
  });

  test("shows a count only for a repeated subject and reads out the full name", () => {
    const html = gradeDetail(DETAIL);
    assert.ok(html.includes('<span class="gc-chip__n">2×</span> De'));
    assert.ok(html.includes('<span class="sr-only">Deutsch, 2 Noten</span>'));
    assert.ok(!html.includes("1×"));
    assert.ok(!html.includes("<i>"));
  });
});

describe("distributionTable", () => {
  test("has a row per Note with KA, Sonstige and Gesamt", () => {
    const html = distributionTable(notes(SEK1), { kaLabel: "Klassenarbeiten" });
    assert.ok(
      html.includes(
        '<th scope="col">Note</th><th scope="col">Klassenarbeiten</th><th scope="col">Sonstige</th><th scope="col">Gesamt</th>',
      ),
    );
    assert.equal(count(html, '<th scope="row">'), 6);
    assert.ok(html.includes('<tr><th scope="row">2</th><td>3</td><td>7</td><td class="gc-table__total">10</td></tr>'));
    assert.ok(html.includes('<tr><th scope="row">6</th><td>0</td><td>0</td><td class="gc-table__total">0</td></tr>'));
  });

  test("heads the first column Punkte for an Oberstufe table", () => {
    const html = distributionTable(points([entry(14, "ka")]), { kaLabel: "Klausuren" });
    assert.ok(html.includes('<th scope="col">Punkte</th><th scope="col">Klausuren</th>'));
    assert.equal(count(html, '<th scope="row">'), 16);
  });
});
