import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

let chromium;
try {
  ({ chromium } = await import("../runner/node_modules/playwright/index.mjs"));
} catch {
  chromium = null;
}

test("employer portal adapter creates an account with consent and generated credentials", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, form, label, input, button { display:block; width:500px; min-height:24px; }</style>
    <main>
      <h1>Create Account/Sign In</h1>
      <form>
        <label for="email">Email Address*</label><input id="email" autocomplete="email">
        <label for="password">Password*</label><input id="password" type="password" autocomplete="new-password">
        <label for="verify-password">Verify New Password*</label><input id="verify-password" type="password" autocomplete="new-password">
        <label for="privacy"><input id="privacy" type="checkbox">By creating an account you agree to our Privacy Notice.</label>
        <button id="create-account" type="button">Create Account</button>
      </form>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({ answers: {} }); }
      }
    };
    document.getElementById("create-account").addEventListener("click", () => {
      document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  assert.ok(start >= 0 && end > start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });

  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "IT Auditor",
    company: "Example Company",
    applicant: { email: "candidate@example.com" },
    portalCredentials: { password: "Cp!TemporaryPass4" },
    unknownQuestionFallback: "*"
  }));

  const filledFields = result.evidence?.filledFields || [];
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.ok(filledFields.some((field) => field.value === "candidate@example.com"), JSON.stringify(filledFields));
  assert.ok(filledFields.some((field) => /privacy notice/i.test(field.field) && field.value === "Checked"), JSON.stringify(filledFields));
});

test("Workday account creation leaves robot-only honeypots blank and clicks create account", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, form, label, input, button { display:block; width:500px; min-height:24px; }</style>
    <main>
      <h1>Create Account</h1>
      <p>Password Requirements: uppercase, lowercase, number, special character.</p>
      <label for="email">Email Address*</label><input id="email" autocomplete="email" required>
      <label for="password">Password*</label><input id="password" type="password" autocomplete="new-password" required>
      <label for="verify-password">Verify New Password*</label><input id="verify-password" type="password" autocomplete="new-password" required>
      <label for="website">Enter website. This input is for robots only, do not enter if you're human.</label>
      <input id="website">
      <button id="create-account" type="button">Create Account</button>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__created = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({ answers: {} }); }
      }
    };
    document.getElementById("create-account").addEventListener("click", () => {
      globalThis.__created = {
        email: document.getElementById("email").value,
        honeypot: document.getElementById("website").value
      };
      if (!globalThis.__created.honeypot) {
        document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
      }
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  assert.ok(start >= 0 && end > start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });

  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Technology Risk Manager",
    company: "AIG",
    applicant: {
      email: "candidate@example.com",
      linkedinUrl: "https://linkedin.com/in/example"
    },
    portalCredentials: { password: "Cp!TemporaryPass4" },
    unknownQuestionFallback: "*"
  }));
  const created = await page.evaluate(() => globalThis.__created);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(created, { email: "candidate@example.com", honeypot: "" });
});

test("Workday sign-in page enters Create Account before filling generated credentials", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, form, label, input, button { display:block; width:500px; min-height:24px; }</style>
    <main id="app">
      <h1>Sign In</h1>
      <label for="login-email">Email Address*</label><input id="login-email">
      <label for="login-password">Password*</label><input id="login-password" type="password">
      <button id="sign-in" type="button">Sign In</button>
      <p>Don't have an account yet?</p>
      <button id="create-link" type="button" data-automation-id="createAccountLink">Create Account</button>
      <label for="website">Enter website. This input is for robots only, do not enter if you're human.</label>
      <input id="website">
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__created = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({ answers: {} }); }
      }
    };
    document.getElementById("create-link").addEventListener("click", () => {
      document.getElementById("app").innerHTML = `
        <h1>Create Account</h1>
        <label for="email">Email Address*</label><input id="email" autocomplete="email" required>
        <label for="password">Password*</label><input id="password" type="password" autocomplete="new-password" required>
        <label for="verify-password">Verify New Password*</label><input id="verify-password" type="password" autocomplete="new-password" required>
        <label for="website2">Enter website. This input is for robots only, do not enter if you're human.</label>
        <input id="website2">
        <button id="create-account" type="button">Create Account</button>
      `;
      document.getElementById("create-account").addEventListener("click", () => {
        globalThis.__created = {
          email: document.getElementById("email").value,
          loginEmail: document.getElementById("login-email")?.value || "",
          honeypot: document.getElementById("website2").value
        };
        if (!globalThis.__created.honeypot) {
          document.getElementById("app").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
        }
      });
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  assert.ok(start >= 0 && end > start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });

  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Internal Audit Manager",
    company: "Commonwealth Bank",
    applicant: { email: "candidate@example.com" },
    portalCredentials: { password: "Cp!TemporaryPass4" },
    unknownQuestionFallback: "*"
  }));
  const created = await page.evaluate(() => globalThis.__created);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(created, { email: "candidate@example.com", loginEmail: "", honeypot: "" });
});

test("application questions prefer usable AI answers before deterministic fallback", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, form, label, textarea, button { display:block; width:650px; min-height:24px; margin:8px; }</style>
    <main>
      <h1>Application Questions</h1>
      <form>
        <label for="salary">What are your Salary expectations for this Position? Include relevant currency (e.g. USD, EUR, JPY) *</label>
        <textarea id="salary" required></textarea>
        <button id="continue" type="button">Save and Continue</button>
      </form>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__submittedSalary = "";
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) {
          callback({ answers: { q0: "SGD 175,000 per annum, negotiable based on total compensation and benefits." } });
        }
      }
    };
    document.getElementById("continue").addEventListener("click", () => {
      globalThis.__submittedSalary = document.getElementById("salary").value;
      document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  assert.ok(start >= 0 && end > start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });

  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Technology Risk Manager / Assistant Vice President",
    company: "AIG",
    location: "Singapore",
    description: "Technology Risk, IT Audit, governance, controls, and information security risk management.",
    applicant: { country: "Singapore", location: "Singapore", currentTitle: "Technology Risk Manager" },
    unknownQuestionFallback: "*"
  }));
  const salary = await page.evaluate(() => globalThis.__submittedSalary);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.equal(salary, "SGD 175,000 per annum, negotiable based on total compensation and benefits.");
});

test("Workday application questions use structured answers instead of resume-summary filler", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, form, label, input, textarea, select, button, fieldset { display:block; width:650px; min-height:24px; margin:8px; }</style>
    <main>
      <h1>Application Questions</h1>
      <form>
        <label for="salary">What are your Salary expectations for this Position? Include relevant currency (e.g. USD, EUR, JPY) *</label>
        <textarea id="salary" required></textarea>

        <fieldset id="auth">
          <legend>Are you legally authorized to work in the country to which you are applying? *</legend>
          <label><input type="radio" name="auth" value="Yes">Yes</label>
          <label><input type="radio" name="auth" value="No">No</label>
        </fieldset>

        <fieldset id="sponsor">
          <legend>Will you now or in the future require sponsorship for employment visa status? *</legend>
          <label><input type="radio" name="sponsor" value="Yes">Yes</label>
          <label><input type="radio" name="sponsor" value="No">No</label>
        </fieldset>

        <label for="notice">Notice Period *</label>
        <input id="notice" required>

        <label for="education">Highest level of education completed *</label>
        <select id="education" required>
          <option value="">Select One</option>
          <option>Bachelor's Degree</option>
          <option>Master's Degree</option>
        </select>

        <fieldset id="pwc">
          <legend>Have you worked for Pricewaterhouse Coopers (PwC)? *</legend>
          <label><input type="radio" name="pwc" value="Yes">Yes</label>
          <label><input type="radio" name="pwc" value="No">No</label>
        </fieldset>

        <fieldset id="returner">
          <legend>Are you a Career Returner? A Career Returner applies to any individual who has taken career break for 12 months plus *</legend>
          <label><input type="radio" name="returner" value="Yes">Yes</label>
          <label><input type="radio" name="returner" value="No">No</label>
        </fieldset>

        <button id="continue" type="button">Save and Continue</button>
      </form>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__submittedValues = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) {
          callback({
            answers: {
              q0: "Information Security and IT Audit professional with over 6 years of experience supporting global audits.",
              q1: "Information Security and IT Audit professional with over 6 years of experience supporting global audits.",
              q2: "Information Security and IT Audit professional with over 6 years of experience supporting global audits.",
              q3: "Information Security and IT Audit professional with over 6 years of experience supporting global audits."
            }
          });
        }
      }
    };
    document.getElementById("continue").addEventListener("click", () => {
      globalThis.__submittedValues = {
        salary: document.getElementById("salary").value,
        auth: document.querySelector("input[name='auth']:checked")?.value || "",
        sponsor: document.querySelector("input[name='sponsor']:checked")?.value || "",
        notice: document.getElementById("notice").value,
        education: document.getElementById("education").selectedOptions[0]?.textContent || "",
        pwc: document.querySelector("input[name='pwc']:checked")?.value || "",
        returner: document.querySelector("input[name='returner']:checked")?.value || ""
      };
      document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  assert.ok(start >= 0 && end > start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });

  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Technology Risk Manager / Assistant Vice President",
    company: "AIG",
    location: "Singapore",
    description: "Technology Risk, IT Audit, governance, controls, and information security risk management.",
    applicant: {
      fullName: "Siddhant Singh",
      email: "candidate@example.com",
      country: "Singapore",
      location: "Singapore",
      currentEmployer: "PwC Singapore",
      currentTitle: "Technology Risk Manager",
      employmentCompanies: ["PwC Singapore", "EY India"],
      education: [{ degree: "Bachelor of Engineering", school: "University of Mumbai", field: "Information Technology" }],
      highestEducation: "Bachelor of Engineering in Information Technology",
      workAuthorization: "Authorized to work",
      visaStatus: "I do not require sponsorship",
      noticePeriod: "30 days negotiable",
      defaultMissingLegalYes: true
    },
    unknownQuestionFallback: "*"
  }));
  const values = await page.evaluate(() => globalThis.__submittedValues);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.match(values.salary, /^SGD 150,000 per annum/i, JSON.stringify(values));
  assert.doesNotMatch(values.salary, /Information Security and IT Audit professional/i, JSON.stringify(values));
  assert.equal(values.auth, "Yes", JSON.stringify(values));
  assert.equal(values.sponsor, "No", JSON.stringify(values));
  assert.equal(values.notice, "30 days negotiable", JSON.stringify(values));
  assert.equal(values.education, "Bachelor's Degree", JSON.stringify(values));
  assert.equal(values.pwc, "Yes", JSON.stringify(values));
  assert.equal(values.returner, "No", JSON.stringify(values));
});

test("Australia portal questions do not claim work authorization without a saved right-to-work fact", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, form, label, input, button, fieldset { display:block; width:650px; min-height:24px; margin:8px; }</style>
    <main>
      <h1>Application Questions</h1>
      <form>
        <fieldset id="auth">
          <legend>Are you legally authorized to work in Australia? *</legend>
          <label><input type="radio" required name="auth" value="Yes">Yes</label>
          <label><input type="radio" required name="auth" value="No">No</label>
        </fieldset>
        <fieldset id="sponsor">
          <legend>Will you now or in the future require sponsorship for employment visa status? *</legend>
          <label><input type="radio" required name="sponsor" value="Yes">Yes</label>
          <label><input type="radio" required name="sponsor" value="No">No</label>
        </fieldset>
        <button id="continue" type="button">Save and Continue</button>
      </form>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__submittedValues = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) {
          callback({ answers: {} });
        }
      }
    };
    document.getElementById("continue").addEventListener("click", () => {
      globalThis.__submittedValues = {
        auth: document.querySelector("input[name='auth']:checked")?.value || "",
        sponsor: document.querySelector("input[name='sponsor']:checked")?.value || ""
      };
      document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  assert.ok(start >= 0 && end > start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });

  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Technology Risk Manager",
    company: "Example Australia",
    location: "Sydney, Australia",
    description: "Technology risk, IT audit, governance, controls, and information security risk management.",
    applicant: {
      fullName: "Siddhant Singh",
      email: "candidate@example.com",
      country: "Singapore",
      location: "Singapore",
      currentTitle: "Technology Risk Manager",
      workAuthorization: "",
      visaStatus: ""
    },
    unknownQuestionFallback: "*"
  }));
  const values = await page.evaluate(() => globalThis.__submittedValues);
  await browser.close();

  assert.equal(result.status, "needs_user_info", JSON.stringify(result));
  assert.equal(values, null);
});

test("employer portal adapter reinjects after multi-page navigation", async () => {
  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  assert.match(background, /for \(let navigationPass = 0; navigationPass < 14; navigationPass \+= 1\)/);
  assert.match(background, /await waitForTab\(targetTab\.id\)/);
  assert.match(background, /execution\?\.result\?\.continueNavigation/);
  assert.match(background, /if \(shouldContinue \|\| afterUrl !== beforeUrl \|\| navigationPass < 3\) continue/);
  assert.match(background, /target: \{ tabId, allFrames: true \}/);
  assert.match(background, /evidence\?\.reason === "submit_step_not_found"/);
  assert.match(background, /const normalizedTargetUrl = reusableExternalPortalUrl\(targetTab\?\.url \|\| fallbackUrl \|\| ""\)/);
  assert.match(background, /result\?\.status === "continue_external_apply" \|\| result\?\.status === "apply_click_no_effect"\) && confirmedExternalUrl/);
  assert.match(background, /result\?\.status === "linkedin_easy_apply_opened"/);
  assert.match(background, /earlyExternalTab/);
});

test("employer portal frame discovery prefers the embedded application form", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <main><h1>Company careers</h1><p>Welcome to our opportunities page.</p></main>
    <iframe srcdoc="
      <style>body, label, input, button { display:block; width:400px; min-height:24px; }</style>
      <h1>Apply for IT Auditor</h1>
      <label for='name'>Full Name</label><input id='name'>
      <label for='email'>Email</label><input id='email'>
      <label for='resume'>Resume</label><input id='resume' type='file'>
      <button>Next</button>
    "></iframe>
  `);
  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("function inspectPortalFrame()");
  const end = background.indexOf("\nasync function inspectPortalFrames", start);
  assert.ok(start >= 0 && end > start);
  const frames = page.frames();
  const diagnostics = [];
  for (const frame of frames) {
    await frame.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.inspectPortalFrame = inspectPortalFrame;` });
    diagnostics.push(await frame.evaluate(() => globalThis.inspectPortalFrame()));
  }
  await browser.close();

  assert.equal(diagnostics.length, 2);
  assert.ok(diagnostics[1].score > diagnostics[0].score, JSON.stringify(diagnostics));
  assert.equal(diagnostics[1].fieldCount, 3);
  assert.ok(diagnostics[1].controls.includes("Next"));
});

test("SuccessFactors adapter fills account fields, accepts privacy, and creates the account", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.route("https://career4.successfactors.com/**", async (route) => {
    await route.fulfill({
      contentType: "text/html",
      body: `
        <style>body, main, label, input, select, button, a, [role=dialog] { display:block; width:500px; min-height:24px; }</style>
        <main>
          <h1>Career Opportunities: Create an Account</h1>
          <label for="fbclc_userName">Email Address: *</label><input id="fbclc_userName" name="fbclc_userName">
          <label for="fbclc_emailConf">Retype Email Address: *</label><input id="fbclc_emailConf" name="fbclc_emailConf">
          <label for="fbclc_pwd">Choose Password: *</label><input id="fbclc_pwd" name="fbclc_pwd" type="password">
          <label for="fbclc_pwdConf">Retype Password: *</label><input id="fbclc_pwdConf" name="fbclc_pwdConf" type="password">
          <label for="fbclc_fName">First Name: *</label><input id="fbclc_fName" name="fbclc_fName">
          <label for="fbclc_lName">Last Name: *</label><input id="fbclc_lName" name="fbclc_lName">
          <label for="fbclc_country">Country/Region of Residence: *</label>
          <select id="fbclc_country" name="fbclc_country" aria-label="Country/Region of Residence">
            <option value="">- Select -</option><option value="US">United States</option><option value="SG">Singapore</option>
          </select>
          <input id="fbclc_dpcsId" type="hidden" value="">
          <a href="/career?company=colgate">Already have an account? Sign in</a>
          <a id="dataPrivacyId" role="button">I acknowledge that I have received, reviewed and understood this Career Site Privacy Policy.</a>
          <div id="privacy-dialog" role="dialog" style="display:none"><button id="privacy-accept">Accept</button></div>
          <button id="fbclc_createAccountButton">Create Account</button>
        </main>`
    });
  });
  await page.goto("https://career4.successfactors.com/career?company=colgate&login_ns=register");
  await page.evaluate(() => {
    globalThis.__createdAccount = 0;
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    document.getElementById("dataPrivacyId").addEventListener("click", () => {
      document.getElementById("privacy-dialog").style.display = "block";
    });
    document.getElementById("privacy-accept").addEventListener("click", () => {
      document.getElementById("fbclc_dpcsId").value = "accepted";
      document.getElementById("privacy-dialog").style.display = "none";
    });
    document.getElementById("fbclc_createAccountButton").addEventListener("click", (event) => {
      event.preventDefault();
      globalThis.__createdAccount += 1;
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Expert, IT Audit Compliance",
    company: "Colgate-Palmolive",
    applicant: {
      fullName: "Siddhant Singh",
      firstName: "Siddhant",
      lastName: "Singh",
      email: "siddhants700@gmail.com",
      country: "United States"
    },
    portalCredentials: { password: "Cp!TemporaryPass4" },
    unknownQuestionFallback: "*"
  }));

  const values = await page.evaluate(() => ({
    email: document.getElementById("fbclc_userName").value,
    emailConfirmation: document.getElementById("fbclc_emailConf").value,
    firstName: document.getElementById("fbclc_fName").value,
    lastName: document.getElementById("fbclc_lName").value,
    country: document.getElementById("fbclc_country").value,
    privacy: document.getElementById("fbclc_dpcsId").value,
    created: globalThis.__createdAccount
  }));
  await browser.close();

  assert.equal(result.continueNavigation, true, JSON.stringify(result));
  assert.deepEqual(values, {
    email: "siddhants700@gmail.com",
    emailConfirmation: "siddhants700@gmail.com",
    firstName: "Siddhant",
    lastName: "Singh",
    country: "US",
    privacy: "accepted",
    created: 1
  });
});

test("SuccessFactors adapter recovers when the portal account already exists", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.route("https://career4.successfactors.com/**", async (route) => {
    await route.fulfill({ contentType: "text/html", body: "<main></main>" });
  });
  await page.goto("https://career4.successfactors.com/career?company=colgate&login_ns=register");
  await page.setContent(`
    <style>body, main, label, input, button, a { display:block; width:500px; min-height:24px; }</style>
    <main>
      <h1>Career Opportunities: Create an Account</h1>
      <p role="alert">An account already exists for this email address. Please sign in.</p>
      <label for="fbclc_userName">Email Address: *</label><input id="fbclc_userName" name="fbclc_userName" value="siddhants700@gmail.com">
      <button id="sign-in" type="button">Please sign in</button>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__signInClicked = 0;
    globalThis.__loginClicked = 0;
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    document.getElementById("sign-in").addEventListener("click", () => {
      globalThis.__signInClicked += 1;
      document.querySelector("main").innerHTML = `
        <h1>Career Opportunities: Sign In</h1>
        <label for="login-email">Email Address</label><input id="login-email">
        <label for="login-password">Password</label><input id="login-password" type="password">
        <button id="login-button" type="button">Sign In</button>`;
      document.getElementById("login-button").addEventListener("click", () => {
        globalThis.__loginClicked += 1;
      });
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Expert, IT Audit Compliance",
    company: "Colgate-Palmolive",
    applicant: { email: "siddhants700@gmail.com" },
    portalCredentials: { password: "Cp!TemporaryPass4" },
    unknownQuestionFallback: "*"
  }));
  const loginResult = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Expert, IT Audit Compliance",
    company: "Colgate-Palmolive",
    applicant: { email: "siddhants700@gmail.com" },
    portalCredentials: { password: "Cp!TemporaryPass4" },
    unknownQuestionFallback: "*"
  }));
  const state = await page.evaluate(() => ({
    signInClicked: globalThis.__signInClicked,
    loginClicked: globalThis.__loginClicked,
    email: document.getElementById("login-email").value,
    password: document.getElementById("login-password").value
  }));
  await browser.close();

  assert.equal(result.continueNavigation, true, JSON.stringify(result));
  assert.equal(result.reason, "successfactors_existing_account");
  assert.equal(loginResult.continueNavigation, true, JSON.stringify(loginResult));
  assert.equal(loginResult.reason, "successfactors_login_submitted");
  assert.deepEqual(state, {
    signInClicked: 1,
    loginClicked: 1,
    email: "siddhants700@gmail.com",
    password: "Cp!TemporaryPass4"
  });
});

test("SuccessFactors adapter retries registration with a user-owned portal alias", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.route("https://career4.successfactors.com/**", async (route) => {
    await route.fulfill({ contentType: "text/html", body: "<main></main>" });
  });
  await page.goto("https://career4.successfactors.com/career?company=colgate&login_ns=register");
  await page.setContent(`
    <style>body, main, label, input, button, a, [role=dialog] { display:block; width:500px; min-height:24px; }</style>
    <main>
      <h1>Career Opportunities: Create an Account</h1>
      <p id="account-error" role="alert">An account already exists for this email address.</p>
      <label for="email">Email Address*</label><input id="email">
      <label for="confirm-email">Retype Email Address*</label><input id="confirm-email">
      <label for="password">Password*</label><input id="password" type="password">
      <label for="confirm-password">Retype Password*</label><input id="confirm-password" type="password">
      <input id="fbclc_dpcsId" type="hidden" value="accepted">
      <button id="create-account" type="button">Create Account</button>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__createdAlias = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(message, callback) {
          if (message.type === "RESOLVE_PORTAL_ACCOUNT") {
            callback({
              available: true,
              credentials: { email: "siddhants700+careerpilot-colgate-123abc@gmail.com", password: "Cp!AliasPassword4" },
              emailed: true
            });
            return;
          }
          callback({ answers: {} });
        }
      }
    };
    document.getElementById("create-account").addEventListener("click", () => {
      globalThis.__createdAlias = {
        email: document.getElementById("email").value,
        emailConfirmation: document.getElementById("confirm-email").value,
        password: document.getElementById("password").value,
        passwordConfirmation: document.getElementById("confirm-password").value
      };
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const first = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Expert, IT Audit Compliance",
    company: "Colgate-Palmolive",
    applicant: { email: "siddhants700@gmail.com" },
    portalCredentials: { password: "Cp!PrimaryPassword4" },
    unknownQuestionFallback: "*"
  }));
  const created = await page.evaluate(() => globalThis.__createdAlias);
  await browser.close();

  assert.equal(first.continueNavigation, true, JSON.stringify(first));
  assert.equal(first.reason, "successfactors_account_submitted");
  assert.ok(first.pageState, JSON.stringify(first));
  assert.deepEqual(created, {
    email: "siddhants700+careerpilot-colgate-123abc@gmail.com",
    emailConfirmation: "siddhants700+careerpilot-colgate-123abc@gmail.com",
    password: "Cp!AliasPassword4",
    passwordConfirmation: "Cp!AliasPassword4"
  });
});

test("SuccessFactors adapter reuses a saved employer login before creating a regional account", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.route("https://career4.successfactors.com/**", async (route) => {
    await route.fulfill({ contentType: "text/html", body: "<main></main>" });
  });
  await page.goto("https://career4.successfactors.com/career?company=colgate&login_ns=register");
  await page.setContent(`
    <style>body, main, label, input, button { display:block; width:500px; min-height:24px; }</style>
    <main>
      <h1>Career Opportunities: Create an Account</h1>
      <p role="alert">An account already exists for this email address.</p>
      <button id="sign-in" type="button">Sign In</button>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__portalRequests = [];
    globalThis.__loginValues = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(message, callback) {
          if (message.type === "RESOLVE_PORTAL_ACCOUNT") {
            globalThis.__portalRequests.push(message.payload);
            callback({
              available: true,
              reused: true,
              scopeMatched: false,
              canCreateScoped: true,
              credentials: { email: "siddhants700+careerpilot-colgate-123abc@gmail.com", password: "Cp!SavedPassword4" }
            });
            return;
          }
          callback({ answers: {} });
        }
      }
    };
    document.getElementById("sign-in").addEventListener("click", () => {
      document.querySelector("main").innerHTML = `
        <h1>Career Opportunities: Sign In</h1>
        <label for="login-email">Email Address</label><input id="login-email">
        <label for="login-password">Password</label><input id="login-password" type="password">
        <button id="login-button" type="button">Sign In</button>`;
      document.getElementById("login-button").addEventListener("click", () => {
        globalThis.__loginValues = {
          email: document.getElementById("login-email").value,
          password: document.getElementById("login-password").value
        };
      });
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const job = {
    title: "Expert, IT Audit Compliance",
    company: "Colgate-Palmolive",
    location: "Singapore",
    applicant: { email: "siddhants700@gmail.com", country: "Singapore" },
    portalCredentials: { password: "Cp!PrimaryPassword4" },
    unknownQuestionFallback: "*"
  };
  const first = await page.evaluate((input) => globalThis.runGenericPortalApply(input), job);
  const second = await page.evaluate((input) => globalThis.runGenericPortalApply(input), job);
  const state = await page.evaluate(() => ({ requests: globalThis.__portalRequests, login: globalThis.__loginValues }));
  await browser.close();

  assert.equal(first.continueNavigation, true, JSON.stringify(first));
  assert.equal(first.reason, "successfactors_saved_account");
  assert.equal(second.continueNavigation, true, JSON.stringify(second));
  assert.equal(second.reason, "successfactors_login_submitted");
  assert.equal(state.requests.length, 1);
  assert.equal(state.requests[0].forceScoped, false);
  assert.equal(state.requests[0].aliasStyle, "dot");
  assert.deepEqual(state.login, {
    email: "siddhants700+careerpilot-colgate-123abc@gmail.com",
    password: "Cp!SavedPassword4"
  });
});

test("SuccessFactors adapter registers a prepared alias when its saved login was never created", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.route("https://career4.successfactors.com/**", async (route) => {
    await route.fulfill({ contentType: "text/html", body: "<main></main>" });
  });
  await page.goto("https://career4.successfactors.com/career?company=colgate&login_ns=register");
  await page.setContent(`
    <style>body, main, label, input, button { display:block; width:500px; min-height:24px; }</style>
    <main>
      <h1>Career Opportunities: Create an Account</h1>
      <p role="alert">An account already exists for this email address.</p>
      <button id="sign-in" type="button">Sign In</button>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__portalRequests = [];
    globalThis.__regionalCreated = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(message, callback) {
          if (message.type === "RESOLVE_PORTAL_ACCOUNT") {
            globalThis.__portalRequests.push(message.payload);
            callback(message.payload.forceScoped ? {
              available: true,
              reused: false,
              scopeMatched: false,
              canCreateScoped: true,
              credentials: { email: "siddhants700+careerpilot-colgate-sg456@gmail.com", password: "Cp!SingaporePassword4" }
            } : {
              available: true,
              reused: true,
              scopeMatched: false,
              canCreateScoped: true,
              credentials: { email: "siddhants700+careerpilot-colgate-123abc@gmail.com", password: "Cp!SavedPassword4" }
            });
            return;
          }
          callback({ answers: {} });
        }
      }
    };
    const showLogin = () => {
      document.querySelector("main").innerHTML = `
        <h1>Career Opportunities: Sign In</h1>
        <label for="login-email">Email Address</label><input id="login-email">
        <label for="login-password">Password</label><input id="login-password" type="password">
        <button id="login-button" type="button">Sign In</button>
        <button id="create-button" type="button">Create Account</button>`;
      document.getElementById("login-button").addEventListener("click", () => {
        const alert = document.createElement("p");
        alert.setAttribute("role", "alert");
        alert.textContent = "Invalid username or password. We could not sign you in.";
        document.querySelector("main").appendChild(alert);
      });
      document.getElementById("create-button").addEventListener("click", () => {
        document.querySelector("main").innerHTML = `
          <h1>Career Opportunities: Create an Account</h1>
          <label for="email">Email Address*</label><input id="email">
          <label for="confirm-email">Retype Email Address*</label><input id="confirm-email">
          <label for="password">Password*</label><input id="password" type="password">
          <label for="confirm-password">Retype Password*</label><input id="confirm-password" type="password">
          <input id="fbclc_dpcsId" type="hidden" value="accepted">
          <button id="finish-create" type="button">Create Account</button>`;
        document.getElementById("finish-create").addEventListener("click", () => {
          globalThis.__regionalCreated = {
            email: document.getElementById("email").value,
            password: document.getElementById("password").value
          };
        });
      });
    };
    document.getElementById("sign-in").addEventListener("click", showLogin);
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const job = {
    title: "Expert, IT Audit Compliance",
    company: "Colgate-Palmolive",
    location: "Singapore",
    applicant: { email: "siddhants700@gmail.com", country: "Singapore" },
    portalCredentials: { password: "Cp!PrimaryPassword4" },
    unknownQuestionFallback: "*"
  };
  const first = await page.evaluate((input) => globalThis.runGenericPortalApply(input), job);
  const second = await page.evaluate((input) => globalThis.runGenericPortalApply(input), job);
  const third = await page.evaluate((input) => globalThis.runGenericPortalApply(input), job);
  const state = await page.evaluate(() => ({ requests: globalThis.__portalRequests, created: globalThis.__regionalCreated }));
  await browser.close();

  assert.equal(first.reason, "successfactors_saved_account");
  assert.equal(second.reason, "successfactors_saved_account_registration");
  assert.equal(third.reason, "successfactors_account_submitted");
  assert.deepEqual(state.requests.map((request) => request.forceScoped), [false]);
  assert.deepEqual(state.requests.map((request) => request.aliasStyle), ["dot"]);
  assert.deepEqual(state.created, {
    email: "siddhants700+careerpilot-colgate-123abc@gmail.com",
    password: "Cp!SavedPassword4"
  });
});

test("SuccessFactors adapter requests one-time sign-in when an existing password differs", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.route("https://career4.successfactors.com/**", async (route) => {
    await route.fulfill({
      contentType: "text/html",
      body: `
        <style>body, main, label, input, button { display:block; width:500px; min-height:24px; }</style>
        <main>
          <h1>Career Opportunities: Sign In</h1>
          <p role="alert">Invalid username or password. We could not sign you in.</p>
          <label for="username">Email Address</label><input id="username">
          <label for="password">Password</label><input id="password" type="password">
          <button type="button">Sign In</button>
        </main>`
    });
  });
  await page.goto("https://career4.successfactors.com/career?company=colgate&loginFlowRequired=true");
  await page.evaluate(() => {
    sessionStorage.setItem("careerpilot:successfactors:mode", "login");
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Expert, IT Audit Compliance",
    company: "Colgate-Palmolive",
    applicant: { email: "siddhants700@gmail.com" },
    portalCredentials: { password: "Cp!TemporaryPass4" },
    unknownQuestionFallback: "*"
  }));
  await browser.close();

  assert.equal(result.status, "needs_user_info", JSON.stringify(result));
  assert.equal(result.evidence?.reason, "existing_portal_password_not_accepted");
  assert.match(result.message, /sign in once/i);
});

test("external portal adapter has a semantic planner for unknown pages", async () => {
  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  assert.match(background, /function portalAgentSnapshot\(\)/);
  assert.match(background, /async function dismissNonApplicationPrompts\(\)/);
  assert.match(background, /id: "__portal_action__"/);
  assert.match(background, /id: "__portal_plan__"/);
  assert.match(background, /applyPortalPlan\("after_fill"\)/);
  assert.match(background, /planPortalAction\("after_fill"\)/);
  assert.match(background, /continueControlFromPlan\(aiPlan\)/);
  assert.match(background, /captcha_required/);
});

test("Macquarie-style portal accepts cookies and starts the From Device application path", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>
      body, main, section, label, input, button { display:block; width:520px; min-height:24px; }
      #cookie-banner { position:fixed; inset:0; background:#fff; z-index:10; }
      #application-form { display:none; }
    </style>
    <main>
      <h1>Choose your application method</h1>
      <section>
        <h2>Apply using your existing account</h2>
        <label for="username">Email address</label><input id="username" autocomplete="email">
        <label for="password">Password</label><input id="password" type="password">
        <button id="login" type="button">Login</button>
      </section>
      <section>
        <h2>Create a new account to apply by submitting your resume or applying with Seek</h2>
        <a id="from-device" href="#" role="button">From Device</a>
      </section>
      <form id="application-form">
        <label for="full-name">Full Name*</label><input id="full-name" required>
        <label for="email">Email Address*</label><input id="email" required>
        <label for="resume">Upload CV file*</label><input id="resume" type="file" required>
        <label><input id="privacy" type="checkbox" required>I agree to the privacy policy for this application.</label>
        <button id="apply" type="submit">Submit Application</button>
      </form>
    </main>
    <aside id="cookie-banner" class="cookie-banner">
      <p>We use strictly necessary, performance cookies, functional cookies and targeting cookies.</p>
      <a id="accept-cookies" href="#" role="button">Accept all cookies</a>
    </aside>
  `);
  await page.evaluate(() => {
    globalThis.__state = {
      acceptedCookies: false,
      fromDeviceClicked: false,
      submitted: null
    };
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    document.getElementById("accept-cookies").addEventListener("click", (event) => {
      event.preventDefault();
      globalThis.__state.acceptedCookies = true;
      document.getElementById("cookie-banner").remove();
    });
    document.getElementById("from-device").addEventListener("click", (event) => {
      event.preventDefault();
      globalThis.__state.fromDeviceClicked = true;
      document.getElementById("application-form").style.display = "block";
      document.getElementById("from-device").setAttribute("aria-disabled", "true");
    });
    document.getElementById("application-form").addEventListener("submit", (event) => {
      event.preventDefault();
      globalThis.__state.submitted = {
        name: document.getElementById("full-name").value,
        email: document.getElementById("email").value,
        resumeCount: document.getElementById("resume").files.length,
        privacy: document.getElementById("privacy").checked
      };
      document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you. We received your application.</p>";
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Internal Audit Manager - Cybersecurity",
    company: "Macquarie Group",
    applicant: {
      fullName: "Siddhant Singh",
      email: "siddhantsingh@myyahoo.com"
    },
    portalCredentials: { password: "Cp!TemporaryPass4" },
    resume: {
      fileName: "siddhant-singh-macquarie.pdf",
      mimeType: "application/pdf",
      pdfBase64: "JVBERi0xLjQKJSVFT0YK"
    },
    unknownQuestionFallback: "*"
  }));
  const state = await page.evaluate(() => globalThis.__state);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.equal(state.acceptedCookies, true);
  assert.equal(state.fromDeviceClicked, true);
  assert.deepEqual(state.submitted, {
    name: "Siddhant Singh",
    email: "siddhantsingh@myyahoo.com",
    resumeCount: 1,
    privacy: true
  });
});

test("Aplitrak-style portal fills contact fields, uploads resume, accepts terms, and clicks Apply Now", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, form, label, input, textarea { display:block; width:500px; min-height:24px; }</style>
    <main>
      <h1>Technology Risk & Governance Manager (Bank|Up to $12k)</h1>
      <form>
        <label>Name:</label><input id="applicant_name" name="applicant_name">
        <label>Email:</label><input id="from_email" name="from_email">
        <label for="phone">Phone:</label><input id="phone" name="phone">
        <label>CV / Resume:</label><input id="file" name="thefilename" type="file">
        <label>Cover Letter (optional):</label><textarea name="cover_letter"></textarea>
        <label><input id="terms" name="apply_conditions" type="checkbox">I have read and understand the collection, use and disclosure practices and accept the terms and conditions as stated therein.</label>
        <input id="submit_btn" type="submit" value="Apply Now">
      </form>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__applicationValues = null;
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    document.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      const values = {
        name: document.getElementById("applicant_name").value,
        email: document.getElementById("from_email").value,
        phone: document.getElementById("phone").value,
        resumeCount: document.getElementById("file").files.length,
        terms: document.getElementById("terms").checked
      };
      globalThis.__applicationValues = values;
      if (Object.values(values).every(Boolean)) {
        document.querySelector("main").innerHTML = "<h1>Thank you</h1><p>Your application has been sent.</p>";
      }
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Technology Risk & Governance Manager",
    company: "Adecco",
    applicant: {
      fullName: "Siddhant Singh",
      firstName: "Siddhant",
      lastName: "Singh",
      email: "siddhants700@gmail.com",
      phone: "+1 3129346310"
    },
    resume: {
      fileName: "siddhant-singh-adecco.pdf",
      mimeType: "application/pdf",
      pdfBase64: "JVBERi0xLjQKJSVFT0YK"
    },
    unknownQuestionFallback: "*"
  }));
  const values = await page.evaluate(() => globalThis.__applicationValues);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(values, {
    name: "Siddhant Singh",
    email: "siddhants700@gmail.com",
    phone: "+1 3129346310",
    resumeCount: 1,
    terms: true
  });
});

test("X0PA/Singpass portal pauses on identity gate instead of reporting unverifiable submit", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, button, label, [role=dialog] { display:block; width:520px; min-height:24px; }</style>
    <main>
      <h1>Manager (IT Audit)</h1>
      <button id="apply-now" type="button">Apply Now</button>
      <section id="gate" role="dialog" style="display:none">
        <h2>Are you a current DSO employee</h2>
        <label><input type="radio" name="employee"> Yes</label>
        <label><input type="radio" name="employee"> No</label>
        <h2>Apply Now</h2>
        <p>Sign-in with Singpass to get started</p>
        <label><input type="checkbox"> I don't have Singpass</label>
      </section>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    document.getElementById("apply-now").addEventListener("click", () => {
      document.getElementById("gate").style.display = "block";
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Manager (IT Audit)",
    company: "DSO National Laboratories",
    applicant: { fullName: "Siddhant Singh", email: "candidate@example.com" },
    resume: {
      fileName: "siddhant-singh-dso.pdf",
      mimeType: "application/pdf",
      pdfBase64: "JVBERi0xLjQKJSVFT0YK"
    },
    unknownQuestionFallback: "*"
  }));
  await browser.close();

  assert.equal(result.status, "needs_user_info", JSON.stringify(result));
  assert.equal(result.evidence?.reason, "portal_identity_gate", JSON.stringify(result));
  assert.match(result.message, /Singpass/i);
});

test("Greenhouse passive reCAPTCHA footer does not pause as a security challenge", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, label, input, select, button { display:block; width:520px; min-height:24px; }</style>
    <main>
      <h1>IT Auditor - SOC</h1>
      <p>This role supports SOC assessment work as a client-facing assessor.</p>
      <form>
        <label for="first">First Name*</label><input id="first" required>
        <label for="last">Last Name*</label><input id="last" required>
        <label for="email">Email*</label><input id="email" required>
        <label for="auth">Are you legally authorized to work in India?*</label>
        <select id="auth" required><option value="">Select...</option><option>Yes</option><option>No</option></select>
        <button type="submit">Submit application</button>
      </form>
      <footer>protected by reCAPTCHA</footer>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    document.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "IT Auditor - SOC",
    company: "A-LIGN External",
    applicant: {
      workAuthorization: "Authorized to work in India",
      firstName: "Siddhant",
      lastName: "Singh",
      email: "siddhantsingh@myyahoo.com"
    },
    unknownQuestionFallback: "*"
  }));
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.doesNotMatch(result.message, /sign-in|verification|security/i);
  assert.match(JSON.stringify(result.evidence?.filledFields || []), /legally authorized/i);
});

test("visible CAPTCHA challenge pauses for user handoff without attempting bypass", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, .captcha-panel, button { display:block; width:520px; min-height:24px; }</style>
    <main>
      <h1>Application Security Check</h1>
      <section class="captcha-panel" data-sitekey="test-site-key">
        <h2>Complete CAPTCHA verification</h2>
        <p>Please verify that you are human before continuing this application.</p>
      </section>
      <button id="submit" type="button">Submit application</button>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__clicked = false;
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    document.getElementById("submit").addEventListener("click", () => {
      globalThis.__clicked = true;
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "IT Audit Manager",
    company: "Example",
    applicant: { fullName: "Siddhant Singh", email: "candidate@example.com" },
    unknownQuestionFallback: "*"
  }));
  const clicked = await page.evaluate(() => globalThis.__clicked);
  await browser.close();

  assert.equal(result.status, "needs_user_info", JSON.stringify(result));
  assert.equal(result.evidence?.reason, "captcha_required", JSON.stringify(result));
  assert.equal(result.evidence?.handoff?.kind, "portal_login", JSON.stringify(result));
  assert.equal(clicked, false);
});

test("Greenhouse does not infer work rights from a blanket default Yes preference", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, label, input, select, button { display:block; width:520px; min-height:24px; }</style>
    <main>
      <h1>IT Auditor - SOC</h1>
      <form>
        <label for="first">First Name*</label><input id="first" required>
        <label for="last">Last Name*</label><input id="last" required>
        <label for="email">Email*</label><input id="email" required>
        <label for="auth">Are you legally authorized to work in India?*</label>
        <select id="auth" required><option value="">Select...</option><option>Yes</option><option>No</option></select>
        <label for="essential">After reviewing the job description, are you able to perform the essential functions of this position, with or without reasonable accommodation?*</label>
        <select id="essential" required><option value="">Select...</option><option>Yes</option><option>No</option></select>
        <button type="submit">Submit application</button>
      </form>
      <footer>protected by reCAPTCHA</footer>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__submittedValues = null;
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    document.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      globalThis.__submittedValues = {
        first: document.getElementById("first").value,
        last: document.getElementById("last").value,
        email: document.getElementById("email").value,
        auth: document.getElementById("auth").value,
        essential: document.getElementById("essential").value
      };
      if (Object.values(globalThis.__submittedValues).every(Boolean)) {
        document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
      }
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "IT Auditor - SOC",
    company: "A-LIGN External",
    applicant: {
      firstName: "Siddhant",
      lastName: "Singh",
      email: "siddhantsingh@myyahoo.com",
      defaultMissingLegalYes: true
    },
    unknownQuestionFallback: "*"
  }));
  const values = await page.evaluate(() => globalThis.__submittedValues);
  await browser.close();

  assert.equal(result.status, "needs_user_info", JSON.stringify(result));
  assert.equal(values, null);
});

test("Greenhouse ARIA comboboxes are selected as real options before submit", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>
      body, main, label, input, button, .field, .select-control, [role=option] { display:block; width:520px; min-height:24px; }
      [hidden] { display:none; }
    </style>
    <main>
      <h1>IT Auditor - SOC</h1>
      <form>
        <label for="first">First Name*</label><input id="first" required>
        <label for="last">Last Name*</label><input id="last" required>
        <label for="email">Email*</label><input id="email" required>
        <section class="field">
          <label for="location">Location (City)*</label>
          <div class="select-control" data-select-root="location"><input id="location" role="combobox" aria-required="true" aria-autocomplete="list"></div>
          <div data-options-for="location" role="listbox" hidden><button type="button" role="option">Singapore</button></div>
        </section>
        <section class="field">
          <label for="auth">Are you legally authorized to work in India?*</label>
          <div class="select-control" data-select-root="auth"><input id="auth" role="combobox" aria-required="true" aria-autocomplete="list"></div>
          <div data-options-for="auth" role="listbox" hidden><button type="button" role="option">Yes</button><button type="button" role="option">No</button></div>
        </section>
        <section class="field">
          <label for="essential">After reviewing the job description, are you able to perform the essential functions of this position, with or without reasonable accommodation?*</label>
          <div class="select-control" data-select-root="essential"><input id="essential" role="combobox" aria-required="true" aria-autocomplete="list"></div>
          <div data-options-for="essential" role="listbox" hidden><button type="button" role="option">Yes</button><button type="button" role="option">No</button></div>
        </section>
        <button type="submit">Submit application</button>
      </form>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__submittedValues = null;
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    const openOptions = (input) => {
      const options = document.querySelector(`[data-options-for="${input.id}"]`);
      if (options) options.hidden = false;
    };
    for (const input of document.querySelectorAll("[role='combobox']")) {
      input.addEventListener("click", () => openOptions(input));
      input.addEventListener("focus", () => openOptions(input));
      input.addEventListener("input", () => openOptions(input));
    }
    for (const option of document.querySelectorAll("[role='option']")) {
      option.addEventListener("click", () => {
        const list = option.closest("[data-options-for]");
        const id = list.dataset.optionsFor;
        const input = document.getElementById(id);
        const root = document.querySelector(`[data-select-root="${id}"]`);
        input.dataset.selected = option.textContent.trim();
        input.value = "";
        root.querySelector("[data-token]")?.remove();
        root.querySelector("[aria-label='Clear selections']")?.remove();
        root.insertAdjacentHTML("afterbegin", `<span data-token>${option.textContent.trim()}</span><button type="button" aria-label="Clear selections">x</button>`);
        list.hidden = true;
      });
    }
    const finish = (event) => {
      event.preventDefault();
      globalThis.__submittedValues = {
        first: document.getElementById("first").value,
        last: document.getElementById("last").value,
        email: document.getElementById("email").value,
        location: document.getElementById("location").dataset.selected || "",
        auth: document.getElementById("auth").dataset.selected || "",
        essential: document.getElementById("essential").dataset.selected || ""
      };
      if (Object.values(globalThis.__submittedValues).every(Boolean)) {
        document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
      }
    };
    document.querySelector("form").addEventListener("submit", finish);
    document.querySelector("button[type='submit']").addEventListener("click", finish);
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "IT Auditor - SOC",
    company: "A-LIGN External",
    applicant: {
      workAuthorization: "Authorized to work in India",
      firstName: "Siddhant",
      lastName: "Singh",
      email: "siddhantsingh@myyahoo.com",
      location: "Singapore",
      defaultMissingLegalYes: true
    },
    unknownQuestionFallback: "*"
  }));
  const values = await page.evaluate(() => globalThis.__submittedValues);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(values, {
    first: "Siddhant",
    last: "Singh",
    email: "siddhantsingh@myyahoo.com",
    location: "Singapore",
    auth: "Yes",
    essential: "Yes"
  });
});

test("Workday-style job detail activates the Apply anchor before filling the form", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, label, input, a { display:block; width:500px; min-height:24px; }</style>
    <main id="app">
      <h1>Technology Risk Manager / Assistant Vice President</h1>
      <button id="workday-apply" type="button">Apply</button>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__applicationValues = null;
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    document.getElementById("workday-apply").addEventListener("click", () => {
      document.getElementById("app").insertAdjacentHTML("beforeend", `
        <section aria-label="Application choices">
          <a href="#resume-autofill" role="button">Autofill with Resume</a>
          <a id="apply-manually" href="#apply-start" role="button" data-automation-id="applyManually">Apply Manually</a>
        </section>
      `);
      document.getElementById("apply-manually").addEventListener("click", (event) => {
        event.preventDefault();
      });
    });
    window.addEventListener("hashchange", () => {
      if (window.location.hash !== "#apply-start") return;
      document.getElementById("app").innerHTML = `
        <h1>Apply for Technology Risk Manager</h1>
        <form id="application">
          <label for="name">Full Name</label><input id="name" required>
          <label for="email">Email</label><input id="email" type="email" required>
          <label for="resume">Resume</label><input id="resume" type="file" required>
          <input id="submit" type="submit" value="Submit Application">
        </form>`;
      document.getElementById("application").addEventListener("submit", (event) => {
        event.preventDefault();
        globalThis.__applicationValues = {
          name: document.getElementById("name").value,
          email: document.getElementById("email").value,
          resumeCount: document.getElementById("resume").files.length
        };
        document.getElementById("app").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
      });
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Technology Risk Manager",
    company: "AIG",
    applicant: {
      fullName: "Siddhant Singh",
      email: "siddhants700@gmail.com"
    },
    resume: {
      fileName: "siddhant-singh-aig.pdf",
      mimeType: "application/pdf",
      pdfBase64: "JVBERi0xLjQKJSVFT0YK"
    },
    unknownQuestionFallback: "*"
  }));
  const values = await page.evaluate(() => globalThis.__applicationValues);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.equal(new URL(result.evidence.reachedUrl).hash, "#apply-start");
  assert.deepEqual(values, {
    name: "Siddhant Singh",
    email: "siddhants700@gmail.com",
    resumeCount: 1
  });
});

test("Deloitte-style Apply now anchor with trailing glyph starts the application", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, label, input, a { display:block; width:500px; min-height:24px; }</style>
    <main id="app">
      <h1>Manager | Control Assurance - IT Audit | Brisbane</h1>
      <a id="apply-now" href="#apply-form">Apply now »</a>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__applicationValues = null;
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    document.getElementById("apply-now").addEventListener("click", (event) => {
      event.preventDefault();
      window.history.pushState({}, "", "#apply-form");
      document.getElementById("app").innerHTML = `
        <h1>Apply now</h1>
        <form id="application">
          <label for="name">Full Name</label><input id="name" required>
          <label for="email">Email</label><input id="email" type="email" required>
          <label for="resume">Resume</label><input id="resume" type="file" required>
          <input id="submit" type="submit" value="Submit Application">
        </form>`;
      document.getElementById("application").addEventListener("submit", (event) => {
        event.preventDefault();
        globalThis.__applicationValues = {
          name: document.getElementById("name").value,
          email: document.getElementById("email").value,
          resumeCount: document.getElementById("resume").files.length
        };
        document.getElementById("app").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
      });
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Manager | Control Assurance - IT Audit | Brisbane",
    company: "Deloitte",
    applicant: {
      fullName: "Siddhant Singh",
      email: "siddhants700@gmail.com"
    },
    resume: {
      fileName: "siddhant-singh-deloitte.pdf",
      mimeType: "application/pdf",
      pdfBase64: "JVBERi0xLjQKJSVFT0YK"
    },
    unknownQuestionFallback: "*"
  }));
  const values = await page.evaluate(() => globalThis.__applicationValues);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.equal(new URL(result.evidence.reachedUrl).hash, "#apply-form");
  assert.deepEqual(values, {
    name: "Siddhant Singh",
    email: "siddhants700@gmail.com",
    resumeCount: 1
  });
});

test("AI portal plan can execute field, upload, checkbox, and final control actions on unfamiliar forms", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, label, input, button { display:block; width:500px; min-height:24px; }</style>
    <main>
      <h1>Candidate packet</h1>
      <label>Candidate</label><input id="odd-name">
      <label>Reach me</label><input id="odd-email">
      <label>Attachment</label><input id="odd-file" type="file">
      <label><input id="odd-consent" type="checkbox">I consent to the privacy policy for this application.</label>
      <button id="finish" type="button">Finish</button>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__finished = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(message, callback) {
          const questions = message.payload?.questions || [];
          if (questions.some((question) => question.id === "__portal_plan__")) {
            callback({
              answers: {
                __portal_plan__: JSON.stringify({
                  actions: [
                    { kind: "fill", target: "f0", value: "Siddhant Singh" },
                    { kind: "fill", target: "f1", value: "siddhants700@gmail.com" },
                    { kind: "upload_resume", target: "f2" },
                    { kind: "check", target: "f3", value: true }
                  ],
                  nextAction: "submit_application",
                  control: "c0"
                })
              }
            });
            return;
          }
          callback({ answers: {} });
        }
      }
    };
    document.getElementById("finish").addEventListener("click", () => {
      globalThis.__finished = {
        name: document.getElementById("odd-name").value,
        email: document.getElementById("odd-email").value,
        resumeCount: document.getElementById("odd-file").files.length,
        consent: document.getElementById("odd-consent").checked
      };
      document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Successfully submitted.</p>";
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Unfamiliar Portal Role",
    company: "Example",
    applicant: {},
    resume: {
      fileName: "siddhant-singh-example.pdf",
      mimeType: "application/pdf",
      pdfBase64: "JVBERi0xLjQKJSVFT0YK"
    },
    unknownQuestionFallback: "*"
  }));
  const finished = await page.evaluate(() => globalThis.__finished);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(finished, {
    name: "Siddhant Singh",
    email: "siddhants700@gmail.com",
    resumeCount: 1,
    consent: true
  });
});

test("AI portal plan can click a safe continue control and finish a multi-step form", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, main, label, input, button { display:block; width:500px; min-height:24px; }</style>
    <main id="app">
      <h1>Candidate details</h1>
      <label>Candidate</label><input id="candidate">
      <label>Reach me</label><input id="contact">
      <button id="next" type="button">Next</button>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.__planCalls = 0;
    globalThis.__submitted = null;
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(message, callback) {
          const questions = message.payload?.questions || [];
          if (questions.some((question) => question.id === "__portal_plan__")) {
            globalThis.__planCalls += 1;
            if (document.getElementById("candidate")) {
              callback({
                answers: {
                  __portal_plan__: JSON.stringify({
                    actions: [
                      { kind: "fill", target: "f0", value: "Siddhant Singh" },
                      { kind: "fill", target: "f1", value: "siddhant@example.com" }
                    ],
                    nextAction: "continue_application",
                    control: "c0"
                  })
                }
              });
              return;
            }
            callback({
              answers: {
                __portal_plan__: JSON.stringify({
                  actions: [
                    { kind: "upload_resume", target: "f0" },
                    { kind: "check", target: "f1", value: true }
                  ],
                  nextAction: "submit_application",
                  control: "c0"
                })
              }
            });
            return;
          }
          callback({ answers: {} });
        }
      }
    };
    document.getElementById("next").addEventListener("click", () => {
      document.getElementById("app").innerHTML = `
        <h1>Documents</h1>
        <label>Resume attachment</label><input id="resume" type="file">
        <label><input id="consent" type="checkbox">I consent to the privacy policy for this application.</label>
        <button id="submit" type="button">Submit application</button>
      `;
      document.getElementById("submit").addEventListener("click", () => {
        globalThis.__submitted = {
          resumeCount: document.getElementById("resume").files.length,
          consent: document.getElementById("consent").checked
        };
        document.getElementById("app").innerHTML = "<h1>Application submitted</h1><p>Successfully submitted.</p>";
      });
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Unfamiliar Multi-Step Role",
    company: "Example",
    applicant: {},
    resume: {
      fileName: "siddhant-singh-example.pdf",
      mimeType: "application/pdf",
      pdfBase64: "JVBERi0xLjQKJSVFT0YK"
    },
    unknownQuestionFallback: "*"
  }));
  const submitted = await page.evaluate(() => globalThis.__submitted);
  const planCalls = await page.evaluate(() => globalThis.__planCalls);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.ok(planCalls >= 2, String(planCalls));
  assert.deepEqual(submitted, {
    resumeCount: 1,
    consent: true
  });
});

test("extension does not reuse expired SuccessFactors session urls", async () => {
  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("function isExternalApplyUrl(url)");
  const end = background.indexOf("\nfunction waitForExternalApplicationTab", start);
  assert.ok(start >= 0 && end > start);
  const helpers = new Function(`${background.slice(start, end)}\nreturn { reusableExternalPortalUrl };`)();

  assert.equal(
    helpers.reusableExternalPortalUrl("https://career4.successfactors.com/career?_s.crb=expired-session"),
    ""
  );
  assert.equal(
    helpers.reusableExternalPortalUrl("https://jobs.colgate.com/job/Mumbai-Expert-IT-Audit-Compliance/173877-en_US/"),
    "https://jobs.colgate.com/job/Mumbai-Expert-IT-Audit-Compliance/173877-en_US/"
  );
  assert.equal(
    helpers.reusableExternalPortalUrl("https://aig.wd1.myworkdayjobs.com/aig/job/Singapore/Technology-Risk-Manager---Assistant-Vice-President_JR2602084?source=LinkedIn"),
    "https://aig.wd1.myworkdayjobs.com/en-US/aig/job/Singapore/Technology-Risk-Manager---Assistant-Vice-President_JR2602084?source=LinkedIn"
  );
});

test("SuccessFactors application fills profile fields, uploads the generated resume, and clicks Apply", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.route("https://career4.successfactors.com/**", async (route) => {
    await route.fulfill({
      contentType: "text/html",
      body: `
        <style>
          body, main, section, label, input:not([type=file]), select, button { display:block; width:500px; min-height:24px; }
          input[type=file] { display:none; }
        </style>
        <main>
          <h1>Career Opportunities: Apply for Expert, IT Audit Compliance</h1>
          <button id="expand" type="button">Expand all sections</button>
          <section><h2>My Documents</h2>
            <label for="resumeFile">* Resume or CV</label>
            <input id="resumeFile" name="resumeUpload" type="file" accept=".pdf,.docx">
            <button type="button">Upload a Resume</button>
          </section>
          <section><h2>Profile Information</h2>
            <label for="firstName">* Preferred First Name</label><input id="firstName">
            <label for="lastName">* Preferred Last Name</label><input id="lastName">
            <label for="phone">* Phone</label><input id="phone">
            <label for="email">* Email</label><input id="email">
            <label for="country">* Country</label><select id="country"><option value="">No Selection</option><option value="SG">Singapore</option></select>
            <label for="language">* Preferred Language</label><select id="language"><option value="">No Selection</option><option value="en_US">English</option></select>
            <label for="previousEmployee">If you have been previously employed by our company, please select.</label><select id="previousEmployee"><option value="">No Selection</option><option value="yes">Yes</option><option value="no">No</option></select>
            <label for="currentEmployer">* Company Name of Current or Last Employer</label><input id="currentEmployer">
            <label for="currentTitle">* Title of Current or Last Job</label><input id="currentTitle">
          </section>
          <div id="errors" role="alert"></div>
          <button id="apply" type="button">Apply</button>
        </main>`
    });
  });
  await page.goto("https://career4.successfactors.com/portalcareer?_s.crb=test");
  await page.evaluate(() => {
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
    globalThis.__applicationValues = null;
    document.getElementById("apply").addEventListener("click", () => {
      const values = {
        firstName: document.getElementById("firstName").value,
        lastName: document.getElementById("lastName").value,
        phone: document.getElementById("phone").value,
        email: document.getElementById("email").value,
        country: document.getElementById("country").value,
        language: document.getElementById("language").value,
        previousEmployee: document.getElementById("previousEmployee").value,
        currentEmployer: document.getElementById("currentEmployer").value,
        currentTitle: document.getElementById("currentTitle").value,
        resumeCount: document.getElementById("resumeFile").files.length
      };
      globalThis.__applicationValues = values;
      if (Object.values(values).every(Boolean)) {
        document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you. We received your application.</p>";
      } else {
        document.getElementById("errors").textContent = "Please correct the following errors.";
      }
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "Expert, IT Audit Compliance",
    company: "Colgate-Palmolive",
    applicant: {
      fullName: "Siddhant Singh",
      firstName: "Siddhant",
      lastName: "Singh",
      email: "siddhants700@gmail.com",
      phone: "",
      country: "Singapore",
      currentEmployer: "PwC Singapore",
      currentTitle: "Manager, Technology Risk",
      employmentCompanies: ["PwC Singapore", "EY India"],
      preferredLanguage: "English"
    },
    resume: {
      fileName: "siddhant-singh-colgate.pdf",
      mimeType: "application/pdf",
      pdfBase64: "JVBERi0xLjQKJSVFT0YK",
      contact: { phone: "+1 3129346310" },
      currentEmployer: "PwC Singapore",
      currentTitle: "Manager, Technology Risk"
    },
    unknownQuestionFallback: "*"
  }));
  const values = await page.evaluate(() => globalThis.__applicationValues);
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(values, {
    firstName: "Siddhant",
    lastName: "Singh",
    phone: "+1 3129346310",
    email: "siddhants700@gmail.com",
    country: "SG",
    language: "en_US",
    previousEmployee: "no",
    currentEmployer: "PwC Singapore",
    currentTitle: "Manager, Technology Risk",
    resumeCount: 1
  });
});


test("Breezy Apply To Position opens the application before filling and submitting", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(`<main><h1>IT Audit Manager</h1><a href="#" id="entry">Apply To Position</a></main>`);
    await page.evaluate(() => {
      globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
      document.getElementById("entry").onclick = () => {
        document.querySelector("main").innerHTML = '<label>Full Name<input name="fullName" required></label><button id="submit">Submit Application</button>';
        document.getElementById("submit").onclick = () => {
          if (document.querySelector("input").value === "Test Candidate") document.querySelector("main").innerHTML = '<h1>Application submitted</h1>';
        };
      };
    });
    const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
    const start = background.indexOf("async function runGenericPortalApply(job)");
    const end = background.indexOf("\nasync function applyExternalPortal", start);
    await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });
    const result = await page.evaluate(() => globalThis.runGenericPortalApply({ title: "IT Audit Manager", company: "Example", applicant: { fullName: "Test Candidate" } }));
    assert.equal(result.status, "submitted", JSON.stringify(result));
  } finally { await browser.close(); }
});
