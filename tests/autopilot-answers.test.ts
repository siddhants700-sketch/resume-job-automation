import assert from "node:assert/strict";
import test from "node:test";
import { type Applicant, type ApplicationQuestion, __testing } from "../src/lib/autopilot-answers";

const applicant: Applicant = {
  fullName: "Siddhant Singh",
  firstName: "Siddhant",
  lastName: "Singh",
  email: "siddhant@example.com",
  phone: "+1 3129346310",
  location: "Chicago, United States",
  currentTitle: "Information Security & IT Audit Manager",
  currentEmployer: "PwC",
  yearsOfExperience: 6,
  workAuthorization: "",
  visaStatus: "",
  expectedSalary: "",
  noticePeriod: "",
  linkedinUrl: "",
  portfolioUrl: "",
  githubUrl: "",
  openToRelocation: true,
  skills: ["IT Audit", "Technology Risk", "SOX", "ITGC"],
  summary: "Information Security and IT Audit professional with Big 4 experience.",
  experienceHighlights: ["Led ITGC and SOX controls testing."],
  employmentCompanies: ["PwC", "EY"],
  education: [{ degree: "Bachelor of Engineering", school: "University of Mumbai", field: "Information Technology" }]
};

const australiaJob = {
  title: "Manager, Technology Risk Consulting",
  company: "Grant Thornton",
  location: "Melbourne, Australia",
  description: "Technology risk, IT audit, internal controls and assurance."
};

function answer(question: ApplicationQuestion) {
  return __testing.deterministicAnswer(question, applicant, australiaJob);
}

test("Australia work authorization dropdown chooses sponsorship-needed option when profile has no right-to-work fact", () => {
  assert.equal(
    answer({
      id: "work-auth",
      label: "Are you legally authorized to work in Australia?",
      type: "select",
      options: ["Select", "Yes - I have current work rights", "No - I require sponsorship"]
    }),
    "No - I require sponsorship"
  );
});

test("Australia sponsorship yes/no fields answer yes when the profile does not prove work rights", () => {
  assert.equal(
    answer({
      id: "sponsorship",
      label: "Will you now or in the future require sponsorship for employment visa status?",
      type: "radio",
      options: ["Yes", "No"]
    }),
    "Yes"
  );
});

test("salary questions do not reuse resume summaries", () => {
  assert.equal(
    answer({
      id: "desired-salary",
      label: "Desired salary including superannuation",
      type: "textarea"
    }),
    "AUD 180,000 including superannuation, negotiable."
  );
  assert.equal(
    answer({
      id: "current-salary",
      label: "Current salary",
      type: "text"
    }),
    "Prefer not to disclose"
  );
});

test("salary range dropdowns pick the market-backed range", () => {
  assert.equal(
    answer({
      id: "base-salary",
      label: "Base salary expectations excluding super",
      type: "select",
      options: ["Select", "$120,000 - $150,000", "$150,000 - $200,000", "$200,000+"]
    }),
    "$150,000 - $200,000"
  );
});

test("prefer-not demographic options remain selectable answers", () => {
  assert.equal(
    answer({
      id: "gender",
      label: "Gender",
      type: "select",
      options: ["Select", "Male", "Female", "Prefer not to say"]
    }),
    "Prefer not to say"
  );
});
