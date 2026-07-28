import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

let chromium;
try {
  ({ chromium } = await import("../runner/node_modules/playwright/index.mjs"));
} catch {
  chromium = null;
}

test("Chrome companion refreshes stale LinkedIn bridges and recovers the official SDUI apply route", async () => {
  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  assert.match(background, /ensureCurrentLinkedInBridge/);
  assert.match(background, /current\?\.version === EXTENSION_VERSION/);
  assert.match(background, /openSDUIApplyFlow=true/);
  assert.match(background, /function linkedInApplyRoutes/);
  assert.match(background, /tryOfficialLinkedInApplyRoutes/);
  assert.match(background, /chrome\.tabs\.update\(tab\.id, \{ active: true, url: easyApplyRoute \}\)/);
  assert.match(background, /verifyLinkedInAppliedHistory/);
  assert.match(background, /linkedin_applied_history/);
  assert.match(background, /reconcileLinkedInAppliedJobs/);
  assert.match(background, /target: \{ tabId, allFrames: true \}/);
  assert.match(background, /CONTINUE_LINKEDIN_EASY_APPLY/);
  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  assert.match(bridge, /action_advanced/);
  assert.match(bridge, /transitionTimeoutMs = action\.kind === "submit" \? 18000 : 24000/);
  const manifest = JSON.parse(await readFile(new URL("../extension/manifest.json", import.meta.url), "utf8"));
  const linkedInScript = manifest.content_scripts.find((script) => script.js.includes("linkedin-bridge.js"));
  assert.equal(linkedInScript?.all_frames, true);
});

test("LinkedIn bridge answers custom questions and advances every Easy Apply step", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>
      body, .artdeco-modal, .jobs-easy-apply-content, button, input, [role=option] { display:block; width:400px; min-height:24px; }
      [hidden] { display:none; }
    </style>
    <main><h1>Example role</h1></main>
    <div class="artdeco-modal" role="dialog" aria-modal="true">
      <div class="jobs-easy-apply-content">
        <h2>Additional questions</h2>
        <div data-test-form-element>
          <label id="auth-label">Are you legally authorized to work in the United States?</label>
          <button id="auth" role="combobox" aria-labelledby="auth-label" aria-haspopup="listbox" aria-controls="auth-options" aria-required="true">Select an option</button>
          <div id="auth-options" role="listbox" hidden>
            <button role="option" data-value="Yes">Yes</button>
            <button role="option" data-value="No">No</button>
          </div>
        </div>
      </div>
      <footer><button id="next" data-easy-apply-next-button disabled>Next</button></footer>
    </div>
  `);

  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(message, callback) {
          if (message?.type === "RESOLVE_ANSWERS") {
            callback({ answers: { "custom-0": "Yes" } });
            return;
          }
          callback({});
        },
        onMessage: {
          addListener(listener) {
            globalThis.__careerPilotListener = listener;
          }
        }
      }
    };

    const auth = document.getElementById("auth");
    const options = document.getElementById("auth-options");
    const next = document.getElementById("next");
    auth.addEventListener("click", () => { options.hidden = false; });
    options.addEventListener("click", (event) => {
      const option = event.target.closest("[role='option']");
      if (!option) return;
      auth.textContent = option.textContent;
      auth.setAttribute("aria-valuetext", option.textContent);
      options.hidden = true;
      setTimeout(() => { next.disabled = false; }, 1200);
    });
    next.addEventListener("click", () => {
      document.querySelector(".jobs-easy-apply-content").innerHTML = `
        <h2>Experience</h2>
        <div data-test-form-element>
          <label for="years">How many years of relevant experience do you have?</label>
          <input id="years" type="number" min="1" max="40" required>
        </div>`;
      next.outerHTML = '<button id="review" data-easy-apply-review-button>Review</button>';
      document.getElementById("review").addEventListener("click", () => {
        document.querySelector("footer").innerHTML = '<button id="submit" data-easy-apply-submit-button>Submit application</button>';
        document.getElementById("submit").addEventListener("click", () => {
          document.querySelector(".artdeco-modal").remove();
          document.body.insertAdjacentHTML("beforeend", "<p>Application submitted</p>");
        });
      });
    });
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const result = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({
      type: "CONTINUE_LINKEDIN_EASY_APPLY",
      job: {
        id: "fixture-job",
        company: "Example",
        applicant: {
          fullName: "Test Candidate",
          yearsOfExperience: 6,
          workAuthorization: "Authorized to work without sponsorship"
        },
        unknownQuestionFallback: "N/A"
      }
    }, {}, resolve);
  }));

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(result.evidence.actionTrace.map((entry) => entry.action), ["next", "review", "submit"]);
  assert.ok(result.evidence.filledFields.some((entry) => entry.value === "Yes"));
  assert.ok(result.evidence.filledFields.some((entry) => entry.value === "6"));
  await browser.close();
});

test("LinkedIn bridge follows the current persistent SDUI modal and accessible action labels", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>
      body, .jobs-easy-apply-modal, .jobs-easy-apply-content, footer, button, input, select, h2, h3 { display:block; width:600px; min-height:24px; }
      input[type=file] { display:none; }
    </style>
    <div class="artdeco-modal artdeco-modal--layer-default jobs-easy-apply-modal" role="dialog">
      <h2>Apply to Tichenor &amp; Associates</h2>
      <div class="jobs-easy-apply-content">
        <h3>Contact info</h3>
        <label>Email address*<select><option selected>candidate@example.com</option></select></label>
        <label>Phone country code*<select><option selected>United States (+1)</option></select></label>
        <label>Mobile phone number*<input value="3129346310"></label>
        <p>Submitting this application won't change your LinkedIn profile. Application powered by LinkedIn.</p>
      </div>
      <footer><button id="live-next" aria-label="Continue to next step">Next</button></footer>
    </div>
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.__careerPilotUploadedFile = "";
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({}); },
        onMessage: { addListener(listener) { globalThis.__careerPilotListener = listener; } }
      }
    };

    document.getElementById("live-next").addEventListener("click", () => {
      document.querySelector(".jobs-easy-apply-content").innerHTML = `
        <h3>Resume</h3>
        <p>Be sure to include an updated resume *</p>
        <input id="live-resume" name="file" type="file">`;
      document.querySelector("footer").innerHTML = '<button id="live-review" aria-label="Review your application">Review</button>';
      document.getElementById("live-resume").addEventListener("change", (event) => {
        globalThis.__careerPilotUploadedFile = event.target.files?.[0]?.name || "";
      });
      document.getElementById("live-review").addEventListener("click", () => {
        document.querySelector(".jobs-easy-apply-content").innerHTML = '<h3>Review your application</h3><p>Application powered by LinkedIn.</p>';
        document.querySelector("footer").innerHTML = '<button id="live-submit" aria-label="Submit application">Submit application</button>';
        document.getElementById("live-submit").addEventListener("click", () => {
          document.querySelector(".jobs-easy-apply-modal").remove();
          document.body.insertAdjacentHTML("beforeend", "<p>Application submitted</p>");
        });
      });
    });
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const result = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({
      type: "CONTINUE_LINKEDIN_EASY_APPLY",
      job: {
        id: "live-sdui-modal",
        company: "Tichenor & Associates",
        applicant: { phone: "3129346310" },
        resume: {
          pdfBase64: btoa("%PDF-1.4 CareerPilot live modal test"),
          fileName: "staff-auditor-tailored-resume.pdf",
          mimeType: "application/pdf"
        }
      }
    }, {}, resolve);
  }));

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.equal(result.evidence.attachedResume, true, JSON.stringify(result));
  assert.equal(await page.evaluate(() => globalThis.__careerPilotUploadedFile), "staff-auditor-tailored-resume.pdf");
  assert.deepEqual(result.evidence.actionTrace.map((entry) => entry.action), ["next", "review", "submit"]);
  await browser.close();
});

test("LinkedIn bridge cancels an active Easy Apply form before clicking Next", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, .artdeco-modal, button { display:block; width:400px; min-height:24px; }</style>
    <div class="artdeco-modal" role="dialog" aria-modal="true">
      <div class="jobs-easy-apply-content"><h2>Contact info</h2></div>
      <footer><button data-easy-apply-next-button disabled>Next</button></footer>
    </div>
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        onMessage: {
          addListener(listener) {
            globalThis.__careerPilotListener = listener;
          }
        }
      }
    };
  });
  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });

  const applyResult = page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({ type: "CONTINUE_LINKEDIN_EASY_APPLY", job: { id: "cancel-job" } }, {}, resolve);
  }));
  await page.waitForTimeout(100);
  const stopResult = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({ type: "STOP_LINKEDIN_APPLY" }, {}, resolve);
  }));
  const result = await applyResult;

  assert.equal(stopResult.stopped, true);
  assert.equal(result.status, "cancelled", JSON.stringify(result));
  await browser.close();
});

test("LinkedIn bridge finds a sparse primary Apply control before its label renders", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>
      body, main, section, button, .artdeco-modal { display:block; width:400px; min-height:24px; }
    </style>
    <main>
      <section class="job-details-jobs-unified-top-card__buttons">
        <button id="apply" class="jobs-apply-button artdeco-button--3" data-live-test-job-apply-button></button>
      </section>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({}); },
        onMessage: {
          addListener(listener) {
            globalThis.__careerPilotListener = listener;
          }
        }
      }
    };
    document.getElementById("apply").addEventListener("click", () => {
      document.body.insertAdjacentHTML("beforeend", `
        <div class="artdeco-modal jobs-easy-apply-modal" role="dialog" aria-modal="true">
          <div class="jobs-easy-apply-content"><h2>Review your application</h2></div>
          <footer><button id="submit" data-easy-apply-submit-button>Submit application</button></footer>
        </div>`);
      document.getElementById("submit").addEventListener("click", () => {
        document.querySelector(".artdeco-modal").remove();
        document.body.insertAdjacentHTML("beforeend", "<p>Application submitted</p>");
      });
    });
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const result = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({
      type: "APPLY_LINKEDIN_JOB",
      job: { id: "sparse-apply", title: "Auditor", company: "Example", applicant: {} }
    }, {}, resolve);
  }));

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(result.evidence.actionTrace.map((entry) => entry.action), ["submit"]);
  await browser.close();
});

test("LinkedIn bridge searches page-wide clickable Apply links without choosing a similar job", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, aside, a, [onclick], .artdeco-modal, button { display:block; width:400px; min-height:24px; }</style>
    <aside class="jobs-similar-jobs"><a id="wrong" href="#wrong">Easy Apply</a></aside>
    <main><div id="right" onclick="void 0">Apply now</div></main>
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.__wrongApplyClicked = false;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({}); },
        onMessage: {
          addListener(listener) { globalThis.__careerPilotListener = listener; }
        }
      }
    };
    document.getElementById("wrong").addEventListener("click", (event) => {
      event.preventDefault();
      globalThis.__wrongApplyClicked = true;
    });
    document.getElementById("right").addEventListener("click", () => {
      document.body.insertAdjacentHTML("beforeend", `
        <div class="artdeco-modal jobs-easy-apply-modal" role="dialog" aria-modal="true">
          <div class="jobs-easy-apply-content"><h2>Review your application</h2></div>
          <footer><button id="submit-page-wide" data-easy-apply-submit-button>Submit application</button></footer>
        </div>`);
      document.getElementById("submit-page-wide").addEventListener("click", () => {
        document.querySelector(".artdeco-modal").remove();
        document.body.insertAdjacentHTML("beforeend", "<p>Application submitted</p>");
      });
    });
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const result = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({
      type: "APPLY_LINKEDIN_JOB",
      job: { id: "page-wide-apply", title: "Auditor", company: "Example", applicant: {} }
    }, {}, resolve);
  }));

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.equal(await page.evaluate(() => globalThis.__wrongApplyClicked), false);
  await browser.close();
});

test("LinkedIn bridge recognizes the new Apply-to-company modal without legacy modal classes", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, #application-outlet, button, input, select, h2 { display:block; width:500px; min-height:24px; }</style>
    <div id="application-outlet">
      <h2>Apply to Tichenor &amp; Associates</h2>
      <div>0%</div>
      <h3>Contact info</h3>
      <label>Email address*<select><option selected>candidate@example.com</option></select></label>
      <label>Phone country code*<select><option selected>United States (+1)</option></select></label>
      <label>Mobile phone number*<input value="3129346310"></label>
      <p>Submitting this application won't change your LinkedIn profile. Application powered by LinkedIn.</p>
      <footer><button id="new-next">Next</button></footer>
    </div>
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({}); },
        onMessage: {
          addListener(listener) { globalThis.__careerPilotListener = listener; }
        }
      }
    };
    document.getElementById("new-next").addEventListener("click", () => {
      document.querySelector("#application-outlet footer").innerHTML = '<button id="new-submit">Submit application</button>';
      document.getElementById("new-submit").addEventListener("click", () => {
        document.getElementById("application-outlet").remove();
        document.body.insertAdjacentHTML("beforeend", "<p>Application submitted</p>");
      });
    });
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const state = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({ type: "LINKEDIN_EASY_APPLY_STATE" }, {}, resolve);
  }));
  assert.equal(state.open, true, JSON.stringify(state));
  assert.match(state.dialogText, /Apply to Tichenor/);

  const result = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({
      type: "CONTINUE_LINKEDIN_EASY_APPLY",
      job: { id: "new-modal", company: "Tichenor & Associates", applicant: {} }
    }, {}, resolve);
  }));
  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(result.evidence.actionTrace.map((entry) => entry.action), ["next", "submit"]);
  await browser.close();
});

test("LinkedIn bridge stays in form mode when LinkedIn replaces the modal after Next", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, section, button, input, h2 { display:block; width:500px; min-height:24px; }</style>
    <section id="application-step">
      <h2>Apply to Example Company</h2>
      <h3>Contact info</h3>
      <label>Mobile phone number*<input value="3129346310"></label>
      <p>Application powered by LinkedIn.</p>
      <button id="next-contact">Next</button>
    </section>
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({}); },
        onMessage: {
          addListener(listener) { globalThis.__careerPilotListener = listener; }
        }
      }
    };

    const replaceWithReview = () => {
      document.getElementById("review-resume").addEventListener("click", () => {
        document.getElementById("resume-step").outerHTML = `
          <section id="review-step">
            <h2>Review your application</h2>
            <button id="submit-replacement">Submit application</button>
          </section>`;
        document.getElementById("submit-replacement").addEventListener("click", () => {
          document.getElementById("review-step").remove();
          document.body.insertAdjacentHTML("beforeend", "<p>Application submitted</p>");
        });
      });
    };

    document.getElementById("next-contact").addEventListener("click", () => {
      document.getElementById("application-step").outerHTML = `
        <section id="resume-step">
          <h2>Resume</h2>
          <label>Current title<input value="Auditor"></label>
          <button id="review-resume">Review</button>
        </section>`;
      replaceWithReview();
    });
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const result = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({
      type: "CONTINUE_LINKEDIN_EASY_APPLY",
      job: { id: "replaced-modal", company: "Example Company", applicant: {} }
    }, {}, resolve);
  }));

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(result.evidence.actionTrace.map((entry) => entry.action), ["next", "review", "submit"]);
  await browser.close();
});

test("LinkedIn bridge finds a deeply nested live-style Apply modal and clicks Next", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const wrappers = Array.from({ length: 45 }, (_, index) => `<div class="layer-${index}">`).join("");
  const closers = "</div>".repeat(45);
  await page.setContent(`
    <style>body, div, button, input, select, h2 { display:block; width:500px; min-height:24px; }</style>
    ${wrappers}
      <h2>Apply to Tichenor &amp; Associates</h2>
      <h3>Contact info</h3>
      <label>Email address*<select><option selected>candidate@example.com</option></select></label>
      <label>Phone country code*<select><option selected>United States (+1)</option></select></label>
      <label>Mobile phone number*<input value="3129346310"></label>
      <p>Application powered by LinkedIn.</p>
      <button id="deep-next">Next</button>
    ${closers}
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({}); },
        onMessage: { addListener(listener) { globalThis.__careerPilotListener = listener; } }
      }
    };
    document.getElementById("deep-next").addEventListener("click", () => {
      document.querySelector(".layer-44").innerHTML = `
        <h2>Review your application</h2>
        <button id="deep-submit">Submit application</button>`;
      document.getElementById("deep-submit").addEventListener("click", () => {
        document.querySelector(".layer-0").remove();
        document.body.insertAdjacentHTML("beforeend", "<p>Application submitted</p>");
      });
    });
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const state = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({ type: "LINKEDIN_EASY_APPLY_STATE" }, {}, resolve);
  }));
  assert.equal(state.version, "0.5.16");
  assert.equal(state.open, true, JSON.stringify(state));
  assert.equal(state.action, "next", JSON.stringify(state));

  const result = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({
      type: "CONTINUE_LINKEDIN_EASY_APPLY",
      job: { id: "deep-modal", company: "Tichenor & Associates", applicant: {} }
    }, {}, resolve);
  }));
  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(result.evidence.actionTrace.map((entry) => entry.action), ["next", "submit"]);
  await browser.close();
});

test("LinkedIn bridge uses AI form planning and uploads the tailored resume before advancing", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>
      body, #application-shell, #application-header, #application-fields, #application-actions, button, input, h2 { display:block; width:600px; min-height:24px; }
      input[type=file] { display:none; }
    </style>
    <div id="application-shell">
      <div id="application-header"><h2>Apply to Example Company</h2></div>
      <div id="application-fields">
        <h3>Contact info</h3>
        <label>Mobile phone number*<input value="3129346310"></label>
        <p>Application powered by LinkedIn.</p>
      </div>
      <div id="application-actions"><button id="planned-next">Next</button></div>
    </div>
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.__careerPilotAiRequests = [];
    globalThis.__careerPilotUploadedFile = "";
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(message, callback) {
          if (message?.type === "RESOLVE_ANSWERS") {
            globalThis.__careerPilotAiRequests.push(message.payload.questions);
            const actionQuestion = message.payload.questions.find((question) => question.id === "__careerpilot_step_action");
            callback({ answers: actionQuestion ? { __careerpilot_step_action: actionQuestion.options[0] } : {} });
            return;
          }
          callback({});
        },
        onMessage: { addListener(listener) { globalThis.__careerPilotListener = listener; } }
      }
    };

    document.getElementById("planned-next").addEventListener("click", () => {
      document.getElementById("application-fields").innerHTML = `
        <h3>Resume</h3>
        <p>Upload resume for this application.</p>
        <input id="tailored-resume" type="file" required>`;
      document.getElementById("application-actions").innerHTML = '<button id="planned-review">Review</button>';
      document.getElementById("tailored-resume").addEventListener("change", (event) => {
        globalThis.__careerPilotUploadedFile = event.target.files?.[0]?.name || "";
      });
      document.getElementById("planned-review").addEventListener("click", () => {
        document.getElementById("application-fields").innerHTML = '<h3>Review your application</h3>';
        document.getElementById("application-actions").innerHTML = '<button id="planned-submit">Submit application</button>';
        document.getElementById("planned-submit").addEventListener("click", () => {
          document.getElementById("application-shell").remove();
          document.body.insertAdjacentHTML("beforeend", "<p>Application submitted</p>");
        });
      });
    });
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const result = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({
      type: "CONTINUE_LINKEDIN_EASY_APPLY",
      job: {
        id: "ai-planned-application",
        title: "Staff Auditor",
        company: "Example Company",
        applicant: { phone: "3129346310" },
        resume: {
          pdfBase64: btoa("%PDF-1.4 CareerPilot test resume"),
          fileName: "staff-auditor-tailored-resume.pdf",
          mimeType: "application/pdf"
        }
      }
    }, {}, resolve);
  }));

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.equal(result.evidence.attachedResume, true, JSON.stringify(result));
  assert.equal(await page.evaluate(() => globalThis.__careerPilotUploadedFile), "staff-auditor-tailored-resume.pdf");
  assert.ok((await page.evaluate(() => globalThis.__careerPilotAiRequests)).some((questions) => questions.some((question) => question.id === "__careerpilot_step_action")));
  assert.deepEqual(result.evidence.actionTrace.map((entry) => entry.action), ["next", "review", "submit"]);
  await browser.close();
});

test("LinkedIn bridge unwraps company portal links before LinkedIn safety redirects", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const employerUrl = "https://jobs.colgate.com/job/Mumbai-Expert-IT-Audit-Compliance/1398363600/";
  const redirectUrl = `https://www.linkedin.com/safety/go/?url=${encodeURIComponent(employerUrl)}`;
  await page.setContent(`
    <style>body, main, a { display:block; width:600px; min-height:30px; }</style>
    <main class="jobs-details">
      <h1>Expert, IT Audit Compliance</h1>
      <a id="company-apply" href="${redirectUrl}">Apply</a>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.__companyApplyClicks = 0;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({}); },
        onMessage: { addListener(listener) { globalThis.__careerPilotListener = listener; } }
      }
    };
    document.getElementById("company-apply").addEventListener("click", (event) => {
      event.preventDefault();
      globalThis.__companyApplyClicks += 1;
    });
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const result = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({
      type: "APPLY_LINKEDIN_JOB",
      job: { id: "colgate-external", title: "Expert, IT Audit Compliance", company: "Colgate-Palmolive" }
    }, {}, resolve);
  }));

  assert.equal(result.status, "continue_external_apply", JSON.stringify(result));
  assert.equal(result.externalUrl, employerUrl);
  assert.equal(await page.evaluate(() => globalThis.__companyApplyClicks), 0);
  await browser.close();
});

test("LinkedIn bridge ignores the external completion prompt as Easy Apply", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, .artdeco-modal, button { display:block; width:600px; min-height:30px; }</style>
    <main class="jobs-details">
      <h1>Technology Risk Manager</h1>
      <div class="artdeco-modal" role="dialog" aria-modal="true">
        <h2>Did you finish applying?</h2>
        <p>You'll find this job under In progress in your job tracker until you confirm.</p>
        <button>Yes</button>
        <button>No</button>
      </div>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({}); },
        onMessage: { addListener(listener) { globalThis.__careerPilotListener = listener; } }
      }
    };
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const state = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({ type: "LINKEDIN_EASY_APPLY_STATE" }, {}, resolve);
  }));

  assert.equal(state.open, false, JSON.stringify(state));
  assert.equal(state.action, "", JSON.stringify(state));
  await browser.close();
});

test("LinkedIn bridge clicks nested tracked Apply controls on the current job", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, button, .artdeco-modal { display:block; width:600px; min-height:30px; }</style>
    <main class="jobs-details">
      <section class="job-details-jobs-unified-top-card__buttons">
        <button id="tracked-apply" class="artdeco-button jobs-apply-button" data-tracking-control-name="jobs_top_card_apply">
          <span><span aria-label="Apply on company website"><svg data-test-icon="link-external-small"></svg></span></span>
        </button>
      </section>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__careerPilotListener = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({}); },
        onMessage: { addListener(listener) { globalThis.__careerPilotListener = listener; } }
      }
    };
    document.getElementById("tracked-apply").addEventListener("click", () => {
      document.body.insertAdjacentHTML("beforeend", `
        <div class="artdeco-modal jobs-easy-apply-modal" role="dialog" aria-modal="true">
          <div class="jobs-easy-apply-content"><h2>Review your application</h2></div>
          <footer><button id="tracked-submit" data-easy-apply-submit-button>Submit application</button></footer>
        </div>`);
      document.getElementById("tracked-submit").addEventListener("click", () => {
        document.querySelector(".artdeco-modal").remove();
        document.body.insertAdjacentHTML("beforeend", "<p>Application submitted</p>");
      });
    });
  });

  const bridge = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: bridge });
  const result = await page.evaluate(() => new Promise((resolve) => {
    globalThis.__careerPilotListener({
      type: "APPLY_LINKEDIN_JOB",
      job: { id: "tracked-apply", title: "Auditor", company: "Example", applicant: {} }
    }, {}, resolve);
  }));

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(result.evidence.actionTrace.map((entry) => entry.action), ["submit"]);
  await browser.close();
});
