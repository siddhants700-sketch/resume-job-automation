import assert from "node:assert/strict";
import test from "node:test";
import { searchJobs, type JobSearchInput } from "../src/lib/job-search";
import type { AtsProfile } from "../src/lib/ats";

const profile: AtsProfile = {
  profile: {
    current_title: "Information Security & IT Audit Manager",
    years_of_experience: 6,
    summary: "Big 4 IT audit, technology risk, SOX, ITGC and cybersecurity assurance."
  },
  skills: [
    { name: "IT Audit" },
    { name: "Technology Risk" },
    { name: "SOX" },
    { name: "ITGC" }
  ],
  workExperience: [
    {
      job_title: "Information Security & IT Audit Manager",
      responsibilities: ["IT audit and technology risk assurance"],
      achievements: ["Led SOX ITGC testing"],
      tools_used: ["SAP", "ServiceNow"]
    }
  ],
  education: [{ degree: "Bachelor of Engineering", field_of_study: "Information Technology" }],
  certifications: []
};

const input: JobSearchInput = {
  target_job_title: "IT Audit Manager",
  location: "Australia",
  keywords: ["IT Audit", "Technology Risk"],
  excluded_keywords: [],
  requested_count: 1
};

function response(body: string, contentType = "text/html") {
  return new Response(body, { status: 200, headers: { "content-type": contentType } });
}

test("LinkedIn Easy Apply filtered guest results stay visible when detail markup hides the marker", async () => {
  const originalFetch = globalThis.fetch;
  const savedEnv = {
    serp: process.env.SERPAPI_API_KEY,
    googleKey: process.env.GOOGLE_CUSTOM_SEARCH_API_KEY,
    googleCx: process.env.GOOGLE_CUSTOM_SEARCH_CX,
    bing: process.env.BING_SEARCH_API_KEY,
    linkedinEndpoint: process.env.LINKEDIN_JOBS_API_URL
  };
  delete process.env.SERPAPI_API_KEY;
  delete process.env.GOOGLE_CUSTOM_SEARCH_API_KEY;
  delete process.env.GOOGLE_CUSTOM_SEARCH_CX;
  delete process.env.BING_SEARCH_API_KEY;
  delete process.env.LINKEDIN_JOBS_API_URL;

  globalThis.fetch = (async (resource: string | URL | Request) => {
    const url = new URL(typeof resource === "string" || resource instanceof URL ? resource.toString() : resource.url);
    if (url.hostname === "remoteok.com") return response("[]", "application/json");
    if (url.hostname === "remotive.com") return response('{"jobs":[]}', "application/json");
    if (url.hostname === "www.arbeitnow.com") return response('{"data":[]}', "application/json");
    if (url.hostname === "jobicy.com") return response('{"jobs":[]}', "application/json");
    if (url.hostname === "www.themuse.com") return response('{"results":[]}', "application/json");
    if (url.hostname === "www.google.com") return response("");
    if (url.pathname.includes("/jobs-guest/jobs/api/jobPosting/")) {
      return response("<main><h1>IT Audit Manager</h1><button>Apply</button></main>");
    }
    if (url.pathname.includes("/jobs-guest/jobs/api/seeMoreJobPostings/search")) {
      if (url.searchParams.get("f_AL") !== "true") return response("");
      return response(`
        <li>
          <div class="base-search-card job-search-card" data-entity-urn="urn:li:jobPosting:4460000000">
            <a class="base-card__full-link" href="https://au.linkedin.com/jobs/view/it-audit-manager-at-auditco-4460000000?position=1">
              <span class="sr-only">IT Audit Manager</span>
            </a>
            <h3 class="base-search-card__title">IT Audit Manager</h3>
            <h4 class="base-search-card__subtitle">AuditCo</h4>
            <span class="job-search-card__location">Sydney, New South Wales, Australia</span>
            <time datetime="2026-08-28">Today</time>
          </div>
        </li>
      `);
    }
    return response("[]", "application/json");
  }) as typeof fetch;

  try {
    const jobs = await searchJobs(input, profile);
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].source, "LinkedIn Easy Apply");
    assert.equal(jobs[0].application_method, "easy_apply");
  } finally {
    globalThis.fetch = originalFetch;
    process.env.SERPAPI_API_KEY = savedEnv.serp;
    process.env.GOOGLE_CUSTOM_SEARCH_API_KEY = savedEnv.googleKey;
    process.env.GOOGLE_CUSTOM_SEARCH_CX = savedEnv.googleCx;
    process.env.BING_SEARCH_API_KEY = savedEnv.bing;
    process.env.LINKEDIN_JOBS_API_URL = savedEnv.linkedinEndpoint;
  }
});
