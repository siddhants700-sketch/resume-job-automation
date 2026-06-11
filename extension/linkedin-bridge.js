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

function controlText(control) {
  return clean([
    control.innerText,
    control.value,
    control.getAttribute("aria-label"),
    control.getAttribute("title"),
    control.getAttribute("data-control-name"),
    control.className && typeof control.className === "string" ? control.className : ""
  ].filter(Boolean).join(" "));
}

function disabled(control) {
  return Boolean(control.disabled || control.getAttribute("aria-disabled") === "true" || control.closest("[disabled], [aria-disabled='true']"));
}

function allControls(root = document) {
  return Array.from(root.querySelectorAll("button, [role='button'], a[href], input[type='button'], input[type='submit']"))
    .filter(visible);
}

function controls(root = document) {
  return allControls(root).filter((control) => !disabled(control));
}

function safeClick(element) {
  if (!element) return false;
  element.scrollIntoView({ block: "center", inline: "center" });
  if (typeof element.focus === "function") element.focus({ preventScroll: true });
  element.click();
  return true;
}

function closeMessagingOverlays() {
  const messagingRoots = Array.from(document.querySelectorAll(".msg-overlay-bubble-header, .msg-overlay-conversation-bubble, [class*='msg-overlay']"))
    .filter(visible);
  for (const root of messagingRoots) {
    const close = controls(root)
      .find((control) => /minimize|dismiss|close|collapse/i.test(controlText(control)));
    if (close) safeClick(close);
  }
}

async function waitUntil(check, timeoutMs = 25000, intervalMs = 350) {
  const deadline = Date.now() + timeoutMs;
  let result = check();
  while (!result && Date.now() < deadline) {
    await delay(intervalMs);
    result = check();
  }
  return result || null;
}

function linkedinStatus() {
  const text = document.body?.innerText || "";
  const signedOut = /sign in|join linkedin|email or phone|password/i.test(text) && /linkedin/i.test(document.title || text);
  const easyApply = Boolean(findEasyApplyButton());
  return {
    signedIn: !signedOut,
    easyApplyVisible: easyApply,
    url: window.location.href,
    title: document.title
  };
}

function findButton(pattern, root = document) {
  return controls(root).find((button) => pattern.test(controlText(button)));
}

function actionText(control) {
  return clean([
    control.innerText,
    control.value,
    control.getAttribute("aria-label"),
    control.getAttribute("title")
  ].filter(Boolean).join(" "));
}

function stepActionKind(control) {
  const label = actionText(control);
  if (/submit application|^submit\b/i.test(label)) return "submit";
  if (/review your application|^review\b/i.test(label)) return "review";
  if (/continue to next step|^next\b|^continue\b/i.test(label)) return "next";
  return "";
}

function findStepAction(root, includeDisabled = false) {
  const candidates = (includeDisabled ? allControls(root) : controls(root))
    .map((control) => ({ control, kind: stepActionKind(control) }))
    .filter((item) => item.kind);
  return candidates.find((item) => item.kind === "submit")
    || candidates.find((item) => item.kind === "review")
    || candidates.find((item) => item.kind === "next")
    || null;
}

function activeEasyApplyDialog() {
  const modalSelector = "[role='dialog'], [aria-modal='true'], .jobs-easy-apply-modal, .jobs-easy-apply-content, .jobs-easy-apply-modal-content, .artdeco-modal, .artdeco-modal__content, .artdeco-modal-overlay, [data-test-modal], [data-test-easy-apply-modal]";
  const candidates = new Set(Array.from(document.querySelectorAll(modalSelector)).filter(visible));

  for (const control of allControls(document)) {
    if (!stepActionKind(control)) continue;
    const container = control.closest(modalSelector) || control.closest("form") || control.parentElement;
    if (container && visible(container)) candidates.add(container);
  }

  const scored = Array.from(candidates)
    .map((dialog) => {
      const text = clean(dialog.innerText || "");
      const classes = typeof dialog.className === "string" ? dialog.className : "";
      const fingerprint = `${classes} ${dialog.getAttribute("data-test-modal") || ""} ${dialog.getAttribute("aria-label") || ""} ${text}`.toLowerCase();
      let score = 0;
      if (/jobs-easy-apply|easy-apply/.test(fingerprint)) score += 100;
      if (dialog.getAttribute("aria-modal") === "true" || dialog.getAttribute("role") === "dialog") score += 20;
      if (/easy apply|submit application|review your application|contact info|resume|additional questions|work authorization|phone country|email address|application/i.test(text)) score += 40;
      if (findStepAction(dialog, true)) score += 60;
      if (dialog.querySelector("input, textarea, select")) score += 10;
      if (/messaging|conversation|chat|msg-overlay|message thread|your messages|inmail/i.test(fingerprint)) score -= 120;
      return { dialog, score };
    })
    .filter((item) => item.score >= 40)
    .sort((left, right) => right.score - left.score);
  return scored[0]?.dialog || null;
}

function easyApplyDiagnostics() {
  const dialog = activeEasyApplyDialog();
  const action = dialog ? findStepAction(dialog, true) : null;
  return {
    open: Boolean(dialog),
    action: action?.kind || "",
    actionLabel: action ? actionText(action.control).slice(0, 160) : "",
    dialogClass: dialog && typeof dialog.className === "string" ? dialog.className.slice(0, 240) : "",
    dialogText: dialog ? clean(dialog.innerText || dialog.textContent || "").slice(0, 500) : ""
  };
}

function easyApplySignature(root) {
  if (!root) return "";
  const headings = Array.from(root.querySelectorAll("h1, h2, h3, legend, [role='heading']"))
    .filter(visible)
    .map((element) => clean(element.innerText || element.textContent || ""))
    .filter(Boolean)
    .join(" | ");
  const actions = allControls(root)
    .map(actionText)
    .filter((label) => /submit application|review your application|continue to next step|^submit$|^review$|^next$|^continue$/i.test(label))
    .join(" | ");
  const progress = Array.from(root.querySelectorAll("[role='progressbar'], progress"))
    .map((element) => `${element.getAttribute("aria-valuenow") || ""}:${element.getAttribute("value") || ""}`)
    .join(" | ");
  return clean(`${headings} ${actions} ${progress} ${root.innerText || ""}`).slice(0, 2400);
}

function findEasyApplyButton() {
  const candidates = [
    ...Array.from(document.querySelectorAll("button.jobs-apply-button, button[aria-label*='Easy Apply' i], button[data-control-name*='easy_apply' i], button[data-control-name*='apply' i]")),
    ...controls(document)
  ];
  return candidates
    .filter(visible)
    .filter((button) => !disabled(button))
    .find((button) => /(^|\b)easy apply(\b|$)/i.test(controlText(button)));
}

function findExternalApplyControl() {
  return controls(document)
    .find((control) => {
      const label = controlText(control);
      if (!/apply|company website|external/i.test(label)) return false;
      return !/easy apply/i.test(label);
    });
}

async function openExternalApply(job, controlOverride = null) {
  const control = controlOverride || findExternalApplyControl();
  if (!control) return null;
  const beforeUrl = window.location.href;
  const anchor = control.closest("a[href]") || (control.tagName === "A" ? control : null);
  const externalUrl = anchor?.href || "";
  safeClick(control);
  const modalOrBlock = await waitUntil(
    () => activeEasyApplyDialog() || hasSecurityBlock() || hasClosedApplicationSignal() || hasSubmittedSignal(),
    20000,
    350
  );
  if (activeEasyApplyDialog()) return { status: "linkedin_easy_apply_opened" };
  if (modalOrBlock && hasSecurityBlock()) {
    return {
      status: "needs_user_info",
      message: "LinkedIn asked for a security check. CareerPilot paused for the user.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
    };
  }
  if (modalOrBlock && hasClosedApplicationSignal()) {
    return {
      status: "failed",
      message: "This employer is no longer accepting applications for this job.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "applications_closed" }
    };
  }
  if (modalOrBlock && hasSubmittedSignal()) {
    return {
      status: "submitted",
      confirmationNumber: `CP-LI-ALREADY-${Date.now()}`,
      message: "LinkedIn already shows this job as applied.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
    };
  }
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

function choiceForQuestion(question, options, job) {
  const text = clean(question).toLowerCase();
  const applicant = job.applicant || {};
  const optionTexts = options.map((option) => clean(option.label || option.value || option.textContent || "").toLowerCase());
  const findOption = (pattern) => options.find((option, index) => pattern.test(optionTexts[index]));
  const yes = findOption(/^yes\b|^y$/i);
  const no = findOption(/^no\b|^n$/i);
  const positiveAuth = /citizen|permanent|green card|authorized|do not require|no sponsorship|without sponsorship|not require/i.test(`${applicant.workAuthorization || ""} ${applicant.visaStatus || ""}`);
  const needsSponsor = /need|require|sponsor|h-?1b|visa/i.test(`${applicant.workAuthorization || ""} ${applicant.visaStatus || ""}`) && !positiveAuth;

  if (/sponsor|visa sponsorship|require.*sponsorship/.test(text)) return needsSponsor ? yes || findOption(/sponsor/i) : no || findOption(/no/i);
  if (/authorized|legally.*work|work.*authorization|eligible.*work/.test(text)) return positiveAuth || !needsSponsor ? yes || findOption(/authorized|yes/i) : no || findOption(/no/i);
  if (/current.*employee|previous.*employee|worked.*for/.test(text)) return no || findOption(/no/i);
  if (/relocat|commute|travel/.test(text)) return applicant.openToRelocation === false ? no || findOption(/no/i) : yes || findOption(/yes/i);
  if (/agree|acknowledge|certify|consent|terms|privacy/.test(text)) return yes || findOption(/agree|acknowledge|certify|consent|accept|yes/i) || options[0];
  if (yes) return yes;
  return options.find((option, index) => option.value && !/select|choose|prefer not|decline/i.test(optionTexts[index])) || options[0] || null;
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
  const root = activeEasyApplyDialog() || document;
  const input = Array.from(root.querySelectorAll("input[type='file']")).find(visible) || root.querySelector("input[type='file']");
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
  const root = activeEasyApplyDialog() || document;
  const inputs = Array.from(root.querySelectorAll("input:not([type='hidden']):not([type='file']), textarea")).filter(visible);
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

  const selects = Array.from(root.querySelectorAll("select")).filter(visible);
  for (const select of selects) {
    if (select.value) continue;
    const label = fieldLabel(select);
    const options = Array.from(select.options).filter((option) => option.value && !option.disabled);
    const selected = choiceForQuestion(label, options, job);
    if (!selected) continue;
    select.value = selected.value;
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
    filled.push({ field: label.slice(0, 80), value: clean(selected.textContent || selected.value).slice(0, 120) });
  }

  const radioGroups = new Map();
  Array.from(root.querySelectorAll("input[type='radio']")).filter(visible).forEach((radio) => {
    const name = radio.name || radio.getAttribute("aria-label") || radio.id || Math.random().toString(36);
    radioGroups.set(name, [...(radioGroups.get(name) || []), radio]);
  });
  for (const radios of radioGroups.values()) {
    if (radios.some((radio) => radio.checked)) continue;
    const questionRoot = radios[0].closest("fieldset, [data-test-form-element], .jobs-easy-apply-form-section__grouping, .fb-dash-form-element, .artdeco-card") || radios[0].parentElement || root;
    const question = clean(questionRoot.innerText || radios.map(fieldLabel).join(" "));
    const options = radios.map((radio) => ({
      input: radio,
      label: fieldLabel(radio) || clean(radio.closest("label")?.innerText || radio.value),
      value: radio.value
    }));
    const selected = choiceForQuestion(question, options, job);
    if (!selected?.input || disabled(selected.input)) continue;
    safeClick(selected.input.closest("label") || selected.input);
    filled.push({ field: question.slice(0, 80), value: clean(selected.label || selected.value).slice(0, 120) });
  }

  const requiredCheckboxes = Array.from(root.querySelectorAll("input[type='checkbox'][required], input[type='checkbox'][aria-required='true']")).filter(visible);
  for (const checkbox of requiredCheckboxes) {
    if (checkbox.checked || disabled(checkbox)) continue;
    const label = fieldLabel(checkbox);
    if (!/agree|acknowledge|certify|consent|terms|privacy|confirm|understand/.test(label)) continue;
    safeClick(checkbox.closest("label") || checkbox);
    filled.push({ field: label.slice(0, 80), value: "Checked" });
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
  return /application submitted|application has been submitted|your application was sent|application sent|applied successfully|you've applied/i.test(text);
}

function hasAppliedJobSignal() {
  if (hasSubmittedSignal()) return true;
  const jobDetails = document.querySelector(".jobs-unified-top-card, .jobs-details__main-content, .job-view-layout, main");
  if (!jobDetails) return false;
  return Array.from(jobDetails.querySelectorAll("button, [role='button'], span, div"))
    .filter(visible)
    .some((element) => /^(applied|application submitted)$/i.test(clean(element.innerText || element.textContent || element.getAttribute("aria-label") || "")));
}

function hasClosedApplicationSignal() {
  const text = clean(document.body?.innerText || "");
  return /no longer accepting|not accepting applications|applications are closed|posting has expired|job is no longer available|position has been filled|application deadline has passed|job posting is closed|this job has expired/i.test(text);
}

function requiredBlockers(root = activeEasyApplyDialog() || document) {
  const blockers = Array.from(root.querySelectorAll("input[required], textarea[required], select[required], [aria-required='true']"))
    .filter(visible)
    .map((input) => {
      const tag = input.tagName.toLowerCase();
      const type = (input.getAttribute("type") || "").toLowerCase();
      const label = fieldLabel(input) || "required field";
      if (type === "radio") {
        const name = input.getAttribute("name");
        const group = name
          ? Array.from(root.querySelectorAll(`input[type='radio'][name="${CSS.escape(name)}"]`))
          : [input];
        return group.some((radio) => radio.checked) ? "" : label;
      }
      if (type === "checkbox" && !input.checked) return label;
      if (type === "file" && !input.files?.length) return label;
      if (tag === "select" && !input.value) return label;
      if (type !== "checkbox" && type !== "radio" && type !== "file" && !clean(input.value)) return label;
      return "";
    })
    .filter(Boolean);
  return Array.from(new Set(blockers)).slice(0, 10);
}

async function waitForLinkedInJobAction() {
  closeMessagingOverlays();
  window.scrollTo({ top: 0, behavior: "instant" });
  return waitUntil(() => {
    if (hasClosedApplicationSignal()) return { kind: "closed" };
    if (hasSubmittedSignal() || /already applied|you applied/i.test(clean(document.body?.innerText || ""))) return { kind: "submitted" };
    const easyApply = findEasyApplyButton();
    if (easyApply) return { kind: "easy_apply", element: easyApply };
    const externalApply = findExternalApplyControl();
    if (externalApply) return { kind: "external_apply", element: externalApply };
    return null;
  }, 30000, 500);
}

async function clickStepAndVerify(action, root) {
  const beforeSignature = easyApplySignature(root);
  const maxAttempts = action.kind === "submit" ? 1 : 2;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const currentRoot = activeEasyApplyDialog() || root;
    const currentAction = findStepAction(currentRoot);
    if (!currentAction || currentAction.kind !== action.kind || disabled(currentAction.control)) {
      return { changed: false, reason: "action_not_available" };
    }

    safeClick(currentAction.control);
    const transition = await waitUntil(() => {
      if (hasSecurityBlock()) return { kind: "security" };
      if (hasClosedApplicationSignal()) return { kind: "closed" };
      if (hasAppliedJobSignal()) return { kind: "submitted" };
      const nextRoot = activeEasyApplyDialog();
      if (!nextRoot) return null;
      const nextSignature = easyApplySignature(nextRoot);
      if (nextRoot !== currentRoot || (nextSignature && nextSignature !== beforeSignature)) {
        return { kind: "step_changed", root: nextRoot };
      }
      return null;
    }, 12000, 350);

    if (transition) return { changed: true, transition };
    await delay(700);
  }

  return { changed: false, reason: "page_did_not_change" };
}

async function completeLinkedInEasyApply(job) {
  const initialDialog = await waitUntil(() => activeEasyApplyDialog() || hasSecurityBlock() || hasClosedApplicationSignal() || hasAppliedJobSignal(), 15000, 350);
  if (hasSecurityBlock()) {
    return {
      status: "needs_user_info",
      message: "LinkedIn asked for a security check. CareerPilot paused for the user.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
    };
  }
  if (hasClosedApplicationSignal()) {
    return {
      status: "failed",
      message: "This employer is no longer accepting applications for this job.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "applications_closed" }
    };
  }
  if (hasAppliedJobSignal() && !activeEasyApplyDialog()) {
    return {
      status: "submitted",
      confirmationNumber: `CP-LI-${Date.now()}`,
      message: "LinkedIn shows this application as submitted.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
    };
  }
  if (!initialDialog || !activeEasyApplyDialog()) {
    return {
      status: "linkedin_easy_apply_not_found",
      message: "CareerPilot could not find the open LinkedIn Easy Apply form.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", diagnostics: easyApplyDiagnostics() }
    };
  }

  const filledFields = [];
  const actionTrace = [];
  let attachedResume = false;

  for (let step = 0; step < 12; step += 1) {
    const dialog = await waitUntil(() => activeEasyApplyDialog() || hasSecurityBlock() || hasClosedApplicationSignal() || hasAppliedJobSignal(), 12000, 300);
    if (hasSecurityBlock()) {
      return {
        status: "needs_user_info",
        message: "LinkedIn asked for a security check. CareerPilot paused for the user.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", filledFields, actionTrace }
      };
    }
    if (hasClosedApplicationSignal()) {
      return {
        status: "failed",
        message: "This employer is no longer accepting applications for this job.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "applications_closed", filledFields, attachedResume, actionTrace }
      };
    }
    if (hasAppliedJobSignal() && !activeEasyApplyDialog()) {
      return {
        status: "submitted",
        confirmationNumber: `CP-LI-${Date.now()}`,
        message: "CareerPilot submitted the LinkedIn Easy Apply form through the Chrome companion.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, actionTrace }
      };
    }
    if (!dialog || !activeEasyApplyDialog()) {
      return {
        status: "needs_user_info",
        message: "LinkedIn closed or replaced the Easy Apply form before CareerPilot could verify submission.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, actionTrace }
      };
    }

    const root = activeEasyApplyDialog();
    const filled = await fillVisibleFields(job);
    filledFields.push(...filled.filled);
    attachedResume = attachedResume || filled.attachedResume;
    await delay(1000);

    const currentRoot = activeEasyApplyDialog() || root;
    const action = findStepAction(currentRoot);
    if (!action) {
      const disabledAction = findStepAction(currentRoot, true);
      const blockers = requiredBlockers(currentRoot);
      return {
        status: "needs_user_info",
        message: blockers.length
          ? `LinkedIn still has ${blockers.length} required field${blockers.length === 1 ? "" : "s"} that need user input.`
          : disabledAction
            ? `LinkedIn kept the ${disabledAction.kind === "next" ? "Next" : disabledAction.kind === "review" ? "Review" : "Submit"} button disabled after CareerPilot filled the visible fields.`
            : "LinkedIn asked for a field CareerPilot could not confidently finish.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, blockers, actionTrace }
      };
    }

    if (action.kind === "submit") {
      const blockers = requiredBlockers(currentRoot);
      if (blockers.length) {
        return {
          status: "needs_user_info",
          message: `LinkedIn still has ${blockers.length} required field${blockers.length === 1 ? "" : "s"} that need user input.`,
          evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, blockers, actionTrace }
        };
      }
    }

    actionTrace.push({ step: step + 1, action: action.kind, label: actionText(action.control).slice(0, 120) });
    const result = await clickStepAndVerify(action, currentRoot);
    if (result.transition?.kind === "security") continue;
    if (result.transition?.kind === "closed") continue;
    if (result.transition?.kind === "submitted" || (action.kind === "submit" && hasAppliedJobSignal())) {
      return {
        status: "submitted",
        confirmationNumber: `CP-LI-${Date.now()}`,
        message: "CareerPilot submitted the LinkedIn Easy Apply form through the Chrome companion.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, actionTrace }
      };
    }
    if (!result.changed) {
      return {
        status: "needs_user_info",
        message: `CareerPilot clicked ${action.kind === "next" ? "Next" : action.kind === "review" ? "Review" : "Submit"}, but LinkedIn did not advance the form.`,
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, actionTrace, reason: result.reason }
      };
    }
  }

  return {
    status: "needs_user_info",
    message: "LinkedIn Easy Apply had more steps than CareerPilot could complete in one pass.",
    evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, actionTrace }
  };
}

async function applyLinkedInJob(job) {
  if (!linkedinStatus().signedIn) {
    return {
      status: "needs_user_info",
      message: "LinkedIn needs the user to sign in before CareerPilot can continue.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", handoff: { kind: "portal_login" } }
    };
  }

  const action = await waitForLinkedInJobAction();
  if (action?.kind === "closed") {
    return {
      status: "failed",
      message: "This employer is no longer accepting applications for this job.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "applications_closed" }
    };
  }
  if (action?.kind === "submitted") {
    return {
      status: "submitted",
      confirmationNumber: `CP-LI-ALREADY-${Date.now()}`,
      message: "LinkedIn already shows this job as applied.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
    };
  }
  let applyControlOpenedEasyApplyModal = false;
  if (action?.kind === "external_apply") {
    const externalApply = await openExternalApply(job, action.element);
    if (externalApply?.status === "linkedin_easy_apply_opened") {
      applyControlOpenedEasyApplyModal = true;
    } else if (externalApply) {
      return externalApply;
    }
  }
  if (!applyControlOpenedEasyApplyModal) {
    const easyApply = action?.kind === "easy_apply" ? action.element : findEasyApplyButton();
    if (!easyApply) {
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
    safeClick(easyApply);
    const openedDialog = await waitUntil(() => activeEasyApplyDialog() || hasSecurityBlock() || hasClosedApplicationSignal() || hasSubmittedSignal(), 15000, 350);
    if (!openedDialog && !activeEasyApplyDialog()) {
      return {
        status: "needs_user_info",
        message: "CareerPilot clicked Easy Apply, but LinkedIn did not open the application form.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", action: "easy_apply_clicked_no_modal" }
      };
    }
  }
  return completeLinkedInEasyApply(job);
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

  if (message?.type === "CONTINUE_LINKEDIN_EASY_APPLY") {
    completeLinkedInEasyApply(message.job || {})
      .then(sendResponse)
      .catch((error) =>
        sendResponse({
          status: "failed",
          message: error instanceof Error ? error.message : "CareerPilot could not continue LinkedIn Easy Apply.",
          evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
        })
      );
    return true;
  }

  if (message?.type === "LINKEDIN_EASY_APPLY_STATE") {
    sendResponse(easyApplyDiagnostics());
    return undefined;
  }

  return undefined;
});
