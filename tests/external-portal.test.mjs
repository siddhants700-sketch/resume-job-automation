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

test("employer portal adapter reinjects after multi-page navigation", async () => {
  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  assert.match(background, /for \(let navigationPass = 0; navigationPass < 14; navigationPass \+= 1\)/);
  assert.match(background, /await waitForTab\(targetTab\.id\)/);
  assert.match(background, /if \(afterUrl !== beforeUrl \|\| navigationPass < 2\) continue/);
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
