import assert from "node:assert/strict";
import test from "node:test";
import { canonicalResumeContent, renderResumePdfBuffer } from "../src/lib/resume";
import { approximateTextWidth, wrapText } from "../src/lib/pdf";

export function layoutFixture(dense = false) {
  return {
    contact: { name: "Test Candidate", email: "candidate@example.com", phone: "+1 555 0100" },
    headline: "Technology Risk Manager",
    professionalSummary: "Technology risk professional with six years of experience evaluating access controls, change management, and audit evidence. Communicates findings to stakeholders and tracks remediation through completion.",
    coreSkills: ["IT Audit", "SOX", "ITGC", "Risk Assessment", "SQL", "Power BI", ...(dense ? Array.from({ length: 60 }, (_, i) => `Verified technical capability ${i}`) : [])],
    workExperience: [
      { company_name: "Example Advisory", job_title: "Technology Risk Manager", location: "Singapore", dates: "2022 - Present", bullets: [
        "Led control testing across access management and change processes, documenting findings and coordinating remediation with system owners.",
        "Prepared audit reports and dashboards for stakeholders to track findings, evidence requests, and agreed corrective actions.",
        ...(dense ? ["Reviewed audit evidence and documented control gaps across multiple systems. ".repeat(7), "Coordinated control walkthroughs and presented risk findings to business leaders. ".repeat(7)] : [])
      ] },
      { company_name: "Example Technology", job_title: "IT Auditor", location: "Mumbai", dates: "2019 - 2022", bullets: [
        "Performed IT general controls testing and maintained workpapers supporting internal and external audit reviews.",
        "Worked with process owners to validate remediation evidence and document testing conclusions."
      ] }
    ],
    education: [{ degree: "Bachelor of Engineering", field_of_study: "Information Technology", school_name: "Example University", end_date: "2019" }],
    format: { targetPages: 1, yearsOfExperience: 6 }
  };
}

for (const dense of [false, true]) {
  test(`PDF ${dense ? "dense" : "normal"} resume fits one page with less than 1cm bottom whitespace`, () => {
    const pdf = renderResumePdfBuffer(layoutFixture(dense)).toString("latin1");
    assert.match(pdf, /\/Count 1\b/);
    const rows = [...pdf.matchAll(/BT \/F\d ([\d.]+) Tf ([\d.-]+) ([\d.-]+) Td/g)].map((match) => ({ size: +match[1], x: +match[2], y: +match[3] }));
    assert.ok(rows.length > 10);
    assert.ok(Math.min(...rows.map((row) => row.y)) <= 72 / 2.54);
    assert.ok(rows.every((row) => row.y >= 24 && row.y <= 760 && row.size >= 9));
  });
}

test("recorded experience overrides stale two-page metadata below ten years", () => {
  const fixture = layoutFixture();
  fixture.format.targetPages = 2;
  assert.equal(canonicalResumeContent(fixture).format.targetPages, 1);
  assert.match(renderResumePdfBuffer(fixture).toString("latin1"), /\/Count 1\b/);
});

test("font metrics wrap wide letters and unbroken URLs inside available width", () => {
  for (const text of ["WWWWWW WWWWWW WWWWWW", "https://example.com/" + "w".repeat(120)]) {
    const lines = wrapText(text, 100, 11);
    assert.ok(lines.length > 1);
    assert.ok(lines.every((line) => approximateTextWidth(line, 11) <= 100));
  }
});

test("resume without education still anchors its final content within one centimeter", () => {
  const fixture = layoutFixture();
  fixture.education = [];
  const pdf = renderResumePdfBuffer(fixture).toString("latin1");
  const baselines = [...pdf.matchAll(/BT \/F\d [\d.]+ Tf [\d.-]+ ([\d.-]+) Td/g)].map((match) => +match[1]);
  assert.ok(Math.min(...baselines) <= 72 / 2.54);
  assert.doesNotMatch(pdf, /\(Education\)/);
});


test("Core Skills uses at most four lines at the original 11pt size", () => {
  const fixture = layoutFixture(true);
  const content = canonicalResumeContent(fixture);
  const lines = wrapText(content.coreSkills.join(", "), 547.2, 11);
  assert.ok(lines.length >= 2 && lines.length <= 4);
  const pdf = renderResumePdfBuffer(fixture).toString("latin1");
  const skills = pdf.slice(pdf.indexOf("(Core Skills)"), pdf.indexOf("(Experience)"));
  assert.ok(skills.includes("/F1 11 Tf"));
  assert.ok(!/\/F1 (?:9|10)\b/.test(skills));
});


test("large education flows onto another page without dropping entries", () => {
  const fixture = layoutFixture();
  fixture.education = Array.from({ length: 22 }, (_, i) => ({ degree: `Degree ${i}`, school_name: `University ${i}`, field_of_study: "Information Technology", end_date: "2019" }));
  const pdf = renderResumePdfBuffer(fixture).toString("latin1");
  assert.match(pdf, /\/Count 2\b/);
  assert.match(pdf, /University 21/);
  const rows = [...pdf.matchAll(/BT \/F\d [\d.]+ Tf [\d.-]+ ([\d.-]+) Td/g)];
  assert.ok(rows.every((row) => +row[1] >= 26));
});

test("short senior resume has no forced empty second page", () => {
  const fixture = layoutFixture();
  fixture.format.yearsOfExperience = 12;
  assert.match(renderResumePdfBuffer(fixture).toString("latin1"), /\/Count 1\b/);
});

test("uploaded format metadata cannot replace the fixed template", () => {
  const fixture = { ...layoutFixture(), format: { targetPages: 2, yearsOfExperience: 6, templateKey: "uploaded-two-column", fontSize: 7 } };
  const canonical = canonicalResumeContent(fixture);
  assert.equal(canonical.format.templateSource, "careerpilot_coded_renderer");
  assert.notEqual(canonical.format.templateKey, "uploaded-two-column");
  const pdf = renderResumePdfBuffer(fixture).toString("latin1");
  assert.match(pdf, /32.4/);
  assert.match(pdf, / \| /);
});
