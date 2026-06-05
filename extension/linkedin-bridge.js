function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function visible(element) {
  if (!element) return false;
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
}

function clean(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

function linkedinStatus() {
  const text = document.body?.innerText || "";
  const signedOut = /sign in|join linkedin|email or phone|password/i.test(text) && /linkedin/i.test(document.title || text);
  const easyApply = Boolean(findButton(/easy apply/i));
  return {
    signedIn: !signedOut,
    easyApplyVisible: easyApply,
    url: window.location.href,
    title: document.title
  };
}

function findButton(pattern) {
  return Array.from(document.querySelectorAll("button, [role='button']"))
    .filter(visible)
    .find((button) => pattern.test(clean(button.innerText || button.getAttribute("aria-label"))));
}

function findExternalApplyControl() {
  return Array.from(document.querySelectorAll("a[href], button, [role='button']"))
    .filter(visible)
    .find((control) => {
      const label = clean(control.innerText || control.getAttribute("aria-label") || control.getAttribute("title"));
      if (!/apply|company website|external/i.test(label)) return false;
      return !/easy apply/i.test(label);
    });
}

async function openExternalApply(job) {
  const control = findExternalApplyControl();
  if (!control) return null;
  const beforeUrl = window.location.href;
  const anchor = control.closest("a[href]") || (control.tagName === "A" ? control : null);
  const externalUrl = anchor?.href || "";
  control.click();
  await delay(2500);
  const reachedUrl = window.location.href;
  return {
    status: "continue_external_apply",
    message: "CareerPilot opened the external application portal for this LinkedIn job.",
    externalUrl: externalUrl || (reachedUrl !== beforeUrl ? reachedUrl : ""),
    evidence: {
      portal: "linkedin",
      url: beforeUrl,
      reachedUrl,
      externalUrl,
      companion: "chrome_extension",
      externalApplyAttempted: true,
      jobId: job.id,
      handoff: {
        kind: "portal_login",
        portal: "external",
        url: externalUrl || reachedUrl || beforeUrl,
        jobUrl: beforeUrl,
        reason: "CareerPilot opened the employer application page because this LinkedIn job does not have Easy Apply.",
        actionLabel: "Open employer portal"
      }
    }
  };
}

function fieldLabel(input) {
  const id = input.id;
  const labelledBy = input.getAttribute("aria-labelledby");
  const pieces = [
    input.getAttribute("aria-label"),
    input.getAttribute("placeholder"),
    input.name,
    id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.innerText : "",
    labelledBy ? labelledBy.split(/\s+/).map((part) => document.getElementById(part)?.innerText).join(" ") : "",
    input.closest("label")?.innerText,
    input.closest("[data-test-form-element]")?.innerText,
    input.closest(".jobs-easy-apply-form-section__grouping")?.innerText
  ];
  return clean(pieces.filter(Boolean).join(" ")).toLowerCase();
}

function valueForLabel(label, job) {
  const applicant = job.applicant || {};
  if (/first name/.test(label)) return applicant.firstName || applicant.fullName?.split(/\s+/)[0] || "";
  if (/last name/.test(label)) return applicant.lastName || applicant.fullName?.split(/\s+/).slice(1).join(" ") || "";
  if (/full name|legal name|name/.test(label)) return applicant.fullName || "";
  if (/email/.test(label)) return applicant.email || "";
  if (/phone|mobile|telephone/.test(label)) return applicant.phone || "";
  if (/city|location|address/.test(label)) return applicant.location || "";
  if (/linkedin/.test(label)) return applicant.linkedinUrl || "";
  if (/portfolio|website/.test(label)) return applicant.portfolioUrl || applicant.linkedinUrl || "";
  if (/github/.test(label)) return applicant.githubUrl || "";
  if (/salary|compensation|pay/.test(label)) return applicant.expectedSalary || job.unknownQuestionFallback || "*";
  if (/notice/.test(label)) return applicant.noticePeriod || job.unknownQuestionFallback || "*";
  if (/authorization|work permit|visa|sponsor/.test(label)) return applicant.workAuthorization || applicant.visaStatus || job.unknownQuestionFallback || "*";
  if (/current title|job title|headline/.test(label)) return applicant.currentTitle || "";
  if (/company/.test(label)) return job.company || "";
  return job.unknownQuestionFallback || "*";
}

function setNativeValue(input, value) {
  const prototype = Object.getPrototypeOf(input);
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
  if (descriptor?.set) descriptor.set.call(input, value);
  else input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function attachResume(job) {
  if (!job.resume?.pdfBase64) return false;
  const input = Array.from(document.querySelectorAll("input[type='file']")).find(visible) || document.querySelector("input[type='file']");
  if (!input) return false;
  try {
    const binary = atob(job.resume.pdfBase64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const file = new File([bytes], job.resume.fileName || "careerpilot-resume.pdf", { type: job.resume.mimeType || "application/pdf" });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await delay(900);
    return true;
  } catch {
    return false;
  }
}

async function fillVisibleFields(job) {
  const filled = [];
  const inputs = Array.from(document.querySelectorAll("input:not([type='hidden']):not([type='file']), textarea")).filter(visible);
  for (const input of inputs) {
    const type = (input.getAttribute("type") || "").toLowerCase();
    if (type === "checkbox" || type === "radio" || input.disabled || input.readOnly) continue;
    if (clean(input.value)) continue;
    const label = fieldLabel(input);
    const value = valueForLabel(label, job);
    if (!value) continue;
    setNativeValue(input, value);
    filled.push({ field: label.slice(0, 80), value: value.slice(0, 120) });
  }
  const attachedResume = await attachResume(job);
  return { filled, attachedResume };
}

function hasSecurityBlock() {
  const text = clean(document.body?.innerText || "");
  return /captcha|verification code|one-time password|otp|security check|verify your identity|unusual activity/i.test(text);
}

function hasSubmittedSignal() {
  const text = clean(document.body?.innerText || "");
  return /application submitted|your application was sent|application sent|applied successfully|you've applied/i.test(text);
}

function hasClosedApplicationSignal() {
  const text = clean(document.body?.innerText || "");
  return /no longer accepting|not accepting applications|applications are closed|posting has expired|job is no longer available|position has been filled|application deadline has passed|job posting is closed|this job has expired/i.test(text);
}

async function applyLinkedInJob(job) {
  if (!linkedinStatus().signedIn) {
    return {
      status: "needs_user_info",
      message: "LinkedIn needs the user to sign in before CareerPilot can continue.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", handoff: { kind: "portal_login" } }
    };
  }

  await delay(1200);
  if (hasClosedApplicationSignal()) {
    return {
      status: "failed",
      message: "This employer is no longer accepting applications for this job.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "applications_closed" }
    };
  }
  const easyApply = findButton(/easy apply/i);
  if (!easyApply) {
    const externalApply = await openExternalApply(job);
    if (externalApply) return externalApply;
    return {
      status: "needs_user_info",
      message: "CareerPilot opened LinkedIn, but could not find Easy Apply or an external Apply button on the page.",
      evidence: {
        portal: "linkedin",
        url: window.location.href,
        companion: "chrome_extension",
        handoff: {
          kind: "portal_login",
          portal: "linkedin",
          url: window.location.href,
          reason: "CareerPilot needs the user to review this LinkedIn page because no apply control was detected.",
          actionLabel: "Open LinkedIn job"
        }
      }
    };
  }
  easyApply.click();
  await delay(1400);

  const filledFields = [];
  let attachedResume = false;
  for (let step = 0; step < 10; step += 1) {
    if (hasSecurityBlock()) {
      return {
        status: "needs_user_info",
        message: "LinkedIn asked for a security check. CareerPilot paused for the user.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", filledFields }
      };
    }
    if (hasClosedApplicationSignal()) {
      return {
        status: "failed",
        message: "This employer is no longer accepting applications for this job.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "applications_closed", filledFields, attachedResume }
      };
    }

    const filled = await fillVisibleFields(job);
    filledFields.push(...filled.filled);
    attachedResume = attachedResume || filled.attachedResume;
    await delay(500);

    const submit = findButton(/submit application|submit/i);
    if (submit && !submit.disabled) {
      submit.click();
      await delay(1800);
      if (hasSubmittedSignal() || !document.querySelector(".jobs-easy-apply-modal, [role='dialog']")) {
        return {
          status: "submitted",
          confirmationNumber: `CP-LI-${Date.now()}`,
          message: "CareerPilot submitted the LinkedIn Easy Apply form through the Chrome companion.",
          evidence: {
            portal: "linkedin",
            url: window.location.href,
            companion: "chrome_extension",
            attachedResume,
            filledFields
          }
        };
      }
    }

    const next = findButton(/next|review/i);
    if (next && !next.disabled) {
      next.click();
      await delay(1200);
      continue;
    }

    return {
      status: "needs_user_info",
      message: "LinkedIn asked for a field CareerPilot could not confidently finish.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields }
    };
  }

  return {
    status: "needs_user_info",
    message: "LinkedIn Easy Apply had more steps than CareerPilot could safely complete in one pass.",
    evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields }
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "LINKEDIN_STATUS") {
    sendResponse(linkedinStatus());
    return undefined;
  }

  if (message?.type === "APPLY_LINKEDIN_JOB") {
    applyLinkedInJob(message.job || {})
      .then(sendResponse)
      .catch((error) =>
        sendResponse({
          status: "failed",
          message: error instanceof Error ? error.message : "CareerPilot could not complete LinkedIn Easy Apply.",
          evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
        })
      );
    return true;
  }

  return undefined;
});
