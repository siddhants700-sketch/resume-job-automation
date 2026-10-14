(() => {
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const CAREERPILOT_LINKEDIN_BRIDGE_VERSION = "0.5.40";
if (globalThis.__careerpilotLinkedInBridgeVersion === CAREERPILOT_LINKEDIN_BRIDGE_VERSION) return;
globalThis.__careerpilotLinkedInBridgeVersion = CAREERPILOT_LINKEDIN_BRIDGE_VERSION;
let careerPilotStopRequested = false;
let careerPilotEasyApplySessionActive = false;
let careerPilotLastApplicationRoot = null;

function cancellationResult() {
  return {
    status: "cancelled",
    message: "Batch stopped before CareerPilot submitted this application.",
    evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", stopped: true }
  };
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

function normText(text) {
  return clean(text).toLowerCase();
}

// Asks the background service worker (which holds the CareerPilot token) to
// resolve the best answers for fields the local heuristics are unsure about.
// Resolves to {} on any failure so form filling always continues.
function requestAiAnswers(job, questions) {
  return new Promise((resolve) => {
    if (!questions.length) {
      resolve({});
      return;
    }
    let settled = false;
    const finish = (answers = {}, confirmedAnswerIds = []) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      const verified = { ...answers };
      for (const question of questions) {
        if (confirmedAnswerIds.includes(question.id)) continue;
        if (/conflict.? of interest|relatives?|related to/i.test(question.label)) delete verified[question.id];
        if (/sponsor|employment visa|authori[sz]|legally.*work|eligible.*work|right to work|work permit/i.test(question.label)) {
          const options = (question.options || ["Yes", "No"]).map((value) => ({ label: value, value }));
          const choice = choiceForQuestion(question.label, options, job);
          if (choice) verified[question.id] = choice.value;
          else delete verified[question.id];
        }
      }
      resolve(verified);
    };
    const timeoutId = setTimeout(() => finish({}), 8000);
    try {
      chrome.runtime.sendMessage(
        {
          type: "RESOLVE_ANSWERS",
          payload: {
            job: { id: job.id, title: job.title, company: job.company, description: job.description },
            questions
          }
        },
        (response) => {
          if (chrome.runtime.lastError || !response) {
            finish({});
            return;
          }
          finish(response.answers && typeof response.answers === "object" ? response.answers : {}, Array.isArray(response.confirmedAnswerIds) ? response.confirmedAnswerIds : []);
        }
      );
    } catch {
      finish({});
    }
  });
}

function controlText(control) {
  return clean([
    control.innerText,
    control.textContent,
    control.value,
    control.getAttribute("aria-label"),
    control.getAttribute("title"),
    control.getAttribute("data-control-name"),
    control.getAttribute("data-tracking-control-name"),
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

function retryActionClick(element) {
  if (!element) return false;
  element.scrollIntoView({ block: "center", inline: "center" });
  if (typeof element.focus === "function") element.focus({ preventScroll: true });
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
    const EventType = type.startsWith("pointer") && typeof PointerEvent === "function" ? PointerEvent : MouseEvent;
    element.dispatchEvent(new EventType(type, { bubbles: true, cancelable: true, view: window, button: 0 }));
  }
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
  let result = await check();
  while (!result && Date.now() < deadline) {
    await delay(intervalMs);
    result = await check();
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

function descendantActionText(control) {
  if (!control?.querySelectorAll) return "";
  return Array.from(control.querySelectorAll("[aria-label], [title], [data-control-name], [data-tracking-control-name], [data-test], span, div, strong"))
    .slice(0, 24)
    .map((element) => clean([
      element.getAttribute("aria-label"),
      element.getAttribute("title"),
      element.getAttribute("data-control-name"),
      element.getAttribute("data-tracking-control-name"),
      element.getAttribute("data-test"),
      element.innerText,
      element.textContent
    ].filter(Boolean).join(" ")))
    .filter(Boolean)
    .join(" ");
}

function actionText(control) {
  return clean([
    control.innerText,
    control.textContent,
    control.value,
    control.getAttribute("aria-label"),
    control.getAttribute("title"),
    control.getAttribute("data-control-name"),
    control.getAttribute("data-tracking-control-name"),
    control.getAttribute("data-test"),
    descendantActionText(control),
    control.getAttribute("data-easy-apply-next-button") !== null ? "next" : "",
    control.getAttribute("data-easy-apply-review-button") !== null ? "review" : "",
    control.getAttribute("data-easy-apply-submit-button") !== null ? "submit application" : ""
  ].filter(Boolean).join(" "));
}

function stepActionKind(control) {
  const label = actionText(control);
  if (/submit application|^submit\b/i.test(label)) return "submit";
  if (/review your application|^review\b/i.test(label)) return "review";
  if (/continue to next step|save and continue|^next\b|^continue\b/i.test(label)) return "next";
  return "";
}

function applicationActionRoots(root) {
  const roots = new Set();
  if (root) roots.add(root);
  const container = applicationRootFromSeed(root)
    || root?.closest?.("[role='dialog'], [aria-modal='true'], .artdeco-modal, .jobs-easy-apply-modal, form");
  if (container) roots.add(container);
  return Array.from(roots);
}

function findStepAction(root, includeDisabled = false) {
  const candidates = applicationActionRoots(root)
    .flatMap((candidateRoot) => includeDisabled ? allControls(candidateRoot) : controls(candidateRoot))
    .filter((control, index, list) => list.indexOf(control) === index)
    .map((control) => ({ control, kind: stepActionKind(control) }))
    .filter((item) => item.kind);
  return candidates.find((item) => item.kind === "submit")
    || candidates.find((item) => item.kind === "review")
    || candidates.find((item) => item.kind === "next")
    || null;
}

function applicationMarkerText() {
  return clean(document.body?.innerText || document.body?.textContent || "");
}

function hasApplicationSessionMarkers() {
  const text = applicationMarkerText();
  if (isExternalCompletionPrompt(text)) return false;
  return /application powered by linkedin|submitting this application|apply to\s+.{2,120}/i.test(text)
    && /contact info|phone country code|mobile phone number|resume|additional questions|review your application|screening questions/i.test(text);
}

function isExternalCompletionPrompt(text) {
  return /did you finish applying|job moved to in progress|clicked apply|under in progress in your job tracker/i.test(text)
    && /\b(yes|no)\b/i.test(text)
    && !/application powered by linkedin|submitting this application|contact info|phone country code|mobile phone number|upload resume|review your application/i.test(text);
}

function isExternalProfileSharePrompt(text) {
  return /share your profile/i.test(text)
    && /share your full profile|increase your chance of being viewed/i.test(text)
    && /\bcontinue\b/i.test(text)
    && !/application powered by linkedin|submitting this application|contact info|phone country code|mobile phone number|upload resume|review your application/i.test(text);
}

function activeExternalHandoffDialog() {
  return Array.from(document.querySelectorAll("dialog, [role='dialog'], [aria-modal='true'], .artdeco-modal, .artdeco-modal-overlay, #artdeco-modal-outlet > div"))
    .filter(visible)
    .find((dialog) => isExternalProfileSharePrompt(clean(dialog.innerText || dialog.textContent || ""))) || null;
}

function externalDestinationFromDialog(dialog) {
  if (!dialog) return "";
  for (const link of Array.from(dialog.querySelectorAll("a[href]")).filter(visible)) {
    const label = actionText(link);
    const externalUrl = externalDestinationFromUrl(link.href);
    if (externalUrl && /\bcontinue\b|apply|company|website/i.test(label)) return externalUrl;
  }
  return "";
}

function globalApplicationStepAction(includeDisabled = false) {
  if (!careerPilotEasyApplySessionActive || !hasApplicationSessionMarkers()) return null;
  const candidates = (includeDisabled ? allControls(document) : controls(document))
    .map((control) => ({ control, kind: stepActionKind(control) }))
    .filter((item) => item.kind)
    .map((item) => {
      const label = actionText(item.control);
      const container = item.control.closest("[role='dialog'], [aria-modal='true'], .artdeco-modal, [class*='easy-apply'], form") || item.control.parentElement;
      const containerText = clean(container?.innerText || container?.textContent || "");
      const rect = item.control.getBoundingClientRect();
      let score = 0;
      if (/^(next|continue|review|review your application|submit|submit application)$/i.test(label)) score += 160;
      if (/application powered by linkedin|submitting this application|apply to\s+.{2,120}|contact info|resume|additional questions|review your application/i.test(containerText)) score += 140;
      if (rect.left > window.innerWidth * 0.45) score += 30;
      if (rect.top > window.innerHeight * 0.35) score += 20;
      if (item.control.closest("header, nav, [class*='msg-overlay'], [class*='messaging']")) score -= 240;
      return { ...item, score };
    })
    .filter((item) => item.score >= 120)
    .sort((left, right) => right.score - left.score);
  return candidates[0] || null;
}

function anchoredApplicationRoot() {
  if (!careerPilotEasyApplySessionActive || !hasApplicationSessionMarkers()) return null;
  const heading = Array.from(document.querySelectorAll("h1, h2, h3, [role='heading'], div, span"))
    .filter(visible)
    .find((element) => /^apply to\s+.{2,120}$/i.test(clean(element.innerText || element.textContent || "")));
  const action = globalApplicationStepAction(true)?.control;
  if (!heading || !action) return null;

  let node = heading;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.contains(action)) {
      const rect = node.getBoundingClientRect();
      const hasFields = Boolean(node.querySelector("input:not([type='hidden']), textarea, select, [role='combobox'], input[type='file']"));
      if (visible(node) && hasFields && rect.width < window.innerWidth * 0.98 && rect.height < window.innerHeight * 0.98) return node;
    }
    node = node.parentElement;
  }
  return null;
}

function activeApplicationRoot() {
  return activeEasyApplyDialog()
    || anchoredApplicationRoot()
    || (globalApplicationStepAction(true) ? document : null);
}

async function chooseApplicationActionWithAi(job, root) {
  const globalAction = globalApplicationStepAction(true);
  const actions = root === document
    ? globalAction ? [{ ...globalAction, label: actionText(globalAction.control) }] : []
    : applicationActionRoots(root)
      .flatMap((candidateRoot) => allControls(candidateRoot))
      .map((control) => ({ control, kind: stepActionKind(control), label: actionText(control) }))
      .filter((item) => item.kind && item.label)
      .filter((item, index, list) => list.findIndex((candidate) => candidate.control === item.control) === index);
  if (globalAction && !actions.some((item) => item.control === globalAction.control)) actions.push({ ...globalAction, label: actionText(globalAction.control) });
  if (!actions.length) return null;

  const optionLabels = actions.map((item) => item.label).filter((label, index, list) => list.indexOf(label) === index);
  const stepText = clean((root === document ? applicationMarkerText() : root?.innerText || root?.textContent || "")).slice(0, 1800);
  const answers = await requestAiAnswers(job, [{
    id: "__careerpilot_step_action",
    label: `Choose the correct action to continue this LinkedIn job application. The visible application step says: ${stepText}`,
    type: "select",
    options: optionLabels
  }]);
  const chosenLabel = answers.__careerpilot_step_action;
  const chosen = actions.find((item) => !disabled(item.control) && normText(item.label) === normText(chosenLabel))
    || actions.find((item) => normText(item.label).includes(normText(chosenLabel)) || normText(chosenLabel).includes(normText(item.label)));
  return chosen && !disabled(chosen.control) ? chosen : actions.find((item) => !disabled(item.control)) || null;
}

function applicationRootFromSeed(seed) {
  let node = seed?.nodeType === Node.ELEMENT_NODE ? seed : seed?.parentElement;
  let bestMatch = null;
  for (let depth = 0; node && node !== document.body && node !== document.documentElement && depth < 80; depth += 1, node = node.parentElement) {
    const text = clean(node.innerText || node.textContent || "");
    const headings = Array.from(node.querySelectorAll("h1, h2, h3, [role='heading']"))
      .filter(visible)
      .map((heading) => clean(heading.innerText || heading.textContent || ""));
    const hasFields = Boolean(node.querySelector("input:not([type='hidden']), textarea, select, [role='combobox']"));
    const hasStep = allControls(node).some((control) => Boolean(stepActionKind(control)));
    const looksLikeApplication = headings.some((heading) => /^apply to\b/i.test(heading))
      || /application powered by linkedin|submitting this application|contact info|phone country code|mobile phone number|additional questions|review your application|upload resume|your resume|work experience|education|screening questions/i.test(text)
      || /jobs-easy-apply|easy-apply/i.test(typeof node.className === "string" ? node.className : "");
    const isKnownApplicationStep = careerPilotEasyApplySessionActive
      && hasStep
      && (hasFields || /resume|additional questions|review your application|contact info|work experience|education|screening questions/i.test(text));
    if (hasStep && ((hasFields && looksLikeApplication) || isKnownApplicationStep)) {
      if (!bestMatch && visible(node)) bestMatch = node;
      if (visible(node) && (node.getAttribute("role") === "dialog" || node.getAttribute("aria-modal") === "true")) return node;
    }
  }
  return bestMatch && visible(bestMatch) ? bestMatch : null;
}

function authoritativeEasyApplyDialog() {
  const candidates = Array.from(document.querySelectorAll(".jobs-easy-apply-modal[role='dialog'], .jobs-easy-apply-modal"))
    .filter(visible);
  return candidates.find((dialog) => {
    const text = clean(dialog.innerText || dialog.textContent || "");
    return /application powered by linkedin|submitting this application/i.test(text)
      && Boolean(findStepAction(dialog, true));
  }) || null;
}

function activeEasyApplyDialog() {
  // LinkedIn's current SDUI flow keeps this outer dialog mounted while it
  // replaces the Contact, Resume, Questions, and Review contents. Prefer it
  // over nested content nodes so a step transition cannot invalidate the root.
  const authoritative = authoritativeEasyApplyDialog();
  if (authoritative) {
    careerPilotEasyApplySessionActive = true;
    careerPilotLastApplicationRoot = authoritative;
    return authoritative;
  }

  const modalSelector = "dialog, [role='dialog'], [aria-modal='true'], .jobs-easy-apply-modal, .jobs-easy-apply-content, .jobs-easy-apply-modal-content, .artdeco-modal, .artdeco-modal__content, .artdeco-modal-overlay, #artdeco-modal-outlet > div, [data-test-modal], [data-test-easy-apply-modal], [class*='easy-apply']";
  const candidates = new Set(Array.from(document.querySelectorAll(modalSelector)).filter(visible));

  for (const control of allControls(document)) {
    if (!stepActionKind(control)) continue;
    const container = applicationRootFromSeed(control) || control.closest(modalSelector) || control.closest("form");
    if (container && visible(container)) candidates.add(container);
  }

  for (const heading of Array.from(document.querySelectorAll("h1, h2, h3, [role='heading']")).filter(visible)) {
    if (!/^apply to\b/i.test(clean(heading.innerText || heading.textContent || ""))) continue;
    const container = applicationRootFromSeed(heading) || heading.closest(modalSelector) || heading.parentElement;
    if (container && visible(container)) candidates.add(container);
  }

  for (const field of Array.from(document.querySelectorAll("input:not([type='hidden']), textarea, select, [role='combobox']")).filter(visible)) {
    const container = applicationRootFromSeed(field);
    if (container && visible(container)) candidates.add(container);
  }

  const scored = Array.from(candidates)
    .filter((dialog) => dialog !== document.body && dialog !== document.documentElement)
    .map((dialog) => {
      const text = clean(dialog.innerText || dialog.textContent || "");
      if (isExternalCompletionPrompt(text)) return { dialog, score: -999, area: Number.MAX_SAFE_INTEGER };
      if (isExternalProfileSharePrompt(text)) return { dialog, score: -999, area: Number.MAX_SAFE_INTEGER };
      const heading = clean(dialog.querySelector("h1, h2, h3, [role='heading']")?.innerText || "");
      const classes = typeof dialog.className === "string" ? dialog.className : "";
      const fingerprint = `${classes} ${dialog.getAttribute("data-test-modal") || ""} ${dialog.getAttribute("aria-label") || ""} ${text}`.toLowerCase();
      let score = 0;
      if (/jobs-easy-apply|easy-apply/.test(fingerprint)) score += 100;
      if (/^apply to\b/i.test(heading)) score += 120;
      if (/application powered by linkedin|submitting this application/i.test(text)) score += 80;
      if (dialog.getAttribute("aria-modal") === "true" || dialog.getAttribute("role") === "dialog") score += 20;
      if (/easy apply|submit application|review your application|contact info|resume|additional questions|work authorization|phone country|email address|application/i.test(text)) score += 40;
      if (findStepAction(dialog, true)) score += 60;
      const fieldCount = dialog.querySelectorAll("input:not([type='hidden']), textarea, select, [role='combobox']").length;
      if (fieldCount) score += Math.min(40, 10 + fieldCount * 5);
      if (dialog.querySelector("[role='progressbar'], progress")) score += 20;
      if (/messaging|conversation|chat|msg-overlay|message thread|your messages|inmail/i.test(fingerprint)) score -= 120;
      const rect = dialog.getBoundingClientRect();
      return { dialog, score, area: Math.max(1, rect.width * rect.height) };
    })
    .filter((item) => item.score >= 40)
    .sort((left, right) => right.score - left.score || left.area - right.area);
  const selected = scored[0]?.dialog || null;
  if (selected) {
    careerPilotEasyApplySessionActive = true;
    careerPilotLastApplicationRoot = selected;
  }
  return selected;
}

function easyApplyDiagnostics() {
  const dialog = activeApplicationRoot();
  const action = dialog ? (findStepAction(dialog, true) || globalApplicationStepAction(true)) : null;
  return {
    version: CAREERPILOT_LINKEDIN_BRIDGE_VERSION,
    open: Boolean(dialog),
    action: action?.kind || "",
    actionLabel: action ? actionText(action.control).slice(0, 160) : "",
    dialogClass: dialog && dialog !== document && typeof dialog.className === "string" ? dialog.className.slice(0, 240) : dialog === document ? "document-session-fallback" : "",
    dialogText: dialog ? clean(dialog === document ? applicationMarkerText() : dialog.innerText || dialog.textContent || "").slice(0, 500) : ""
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

const applyContainerSelectors = [
  ".jobs-apply-button--top-card",
  ".jobs-s-apply",
  ".job-details-jobs-unified-top-card__buttons",
  ".job-details-jobs-unified-top-card__content--two-pane",
  ".jobs-unified-top-card",
  ".job-details-jobs-unified-top-card__container",
  ".jobs-details__main-content",
  ".top-card-layout__cta-container",
  ".jobs-details",
  "main"
];

const directApplyControlSelector = [
  "button.jobs-apply-button",
  "a.jobs-apply-button",
  "[data-live-test-job-apply-button]",
  "[data-control-name*='jobdetails_topcard_inapply' i]",
  "[data-control-name*='easy_apply' i]",
  "[data-control-name*='apply' i]",
  "[data-tracking-control-name*='apply' i]",
  "button[data-tracking-control-name*='apply' i]",
  "a[data-tracking-control-name*='apply' i]",
  "button[data-test*='apply' i]",
  "a[data-test*='apply' i]",
  "button[aria-label*='Easy Apply' i]",
  "button[aria-label*='Apply on' i]",
  "button[aria-label^='Apply to' i]",
  "a[aria-label*='Easy Apply' i]",
  "a[aria-label*='Apply on' i]",
  "a[href*='openSDUIApplyFlow=true']",
  "a[href*='/jobs/view/'][href*='/apply/']",
  "[role='button'][aria-label*='apply' i]",
  "[role='link'][aria-label*='apply' i]",
  "[tabindex='0'][aria-label*='apply' i]"
].join(", ");

function hasApplyWord(label) {
  const text = normText(label);
  if (/\bapplied\b/.test(text)) return false;
  return /\bapply\b/.test(text)
    || /\b(start|begin|continue|complete)\s+(an\s+|your\s+|the\s+)?application\b/.test(text)
    || /\bapplication\s+(start|continue|submit)\b/.test(text);
}

function classifyApplyControl(control) {
  const label = actionText(control);
  const className = typeof control.className === "string" ? control.className : "";
  const controlName = control.getAttribute("data-control-name") || "";
  const trackingControlName = control.getAttribute("data-tracking-control-name") || "";
  const dataTest = `${control.getAttribute("data-live-test-job-apply-button") || ""} ${control.getAttribute("data-test") || ""}`;
  const isPrimaryApplyButton = /jobs-apply-button|jobs-s-apply|job-apply-button/i.test(`${className} ${control.id || ""} ${dataTest}`);
  const anchor = control.closest("a[href]") || (control.tagName === "A" ? control : null);
  const href = anchor?.href || "";
  const fingerprint = `${label} ${controlName} ${trackingControlName} ${className} ${dataTest} ${href}`;

  if (/\/jobs\/view\//i.test(href) && !/openSDUIApplyFlow=true|\/apply\/?/i.test(href)) return "";
  if (/save|share|message|follow|report|dismiss|alert/i.test(label) && !hasApplyWord(label)) return "";
  if (href && externalDestinationFromUrl(href)) return "external";
  if (/external[_-]*apply|offsite[_-]*apply|company[_-]*apply|apply[_-]*on[_-]*company|company (web)?site|company portal|employer site|external/i.test(fingerprint) && hasApplyWord(fingerprint)) return "external";
  if (/openSDUIApplyFlow=true/i.test(href) || /easy[\s_-]*apply|topcard_inapply/i.test(fingerprint)) return "easy";
  if (hasApplyWord(label) && /company (web)?site|company portal|employer site|external/i.test(label)) return "external";
  if (control.querySelector("svg[data-test-icon*='link-external'], use[href*='link-external']")) {
    return hasApplyWord(fingerprint) || isPrimaryApplyButton ? "external" : "";
  }
  if (href && !/(^|\.)linkedin\.com$/i.test(new URL(href, window.location.href).hostname.replace(/^www\./, ""))) {
    return hasApplyWord(fingerprint) || isPrimaryApplyButton ? "external" : "";
  }
  if (/^apply(\s+now)?$/i.test(label) || hasApplyWord(label) || (hasApplyWord(fingerprint) && isPrimaryApplyButton)) return "ambiguous";
  // LinkedIn sometimes renders the primary apply control before its visible
  // text and accessible label arrive. The class/data marker is still stable.
  if (isPrimaryApplyButton) return "ambiguous";
  return "";
}

function controlsWithin(container) {
  const inner = controls(container);
  const containerIsControl = container.matches?.("button, [role='button'], a[href], input[type='button'], input[type='submit']");
  return containerIsControl && visible(container) && !disabled(container) ? [container, ...inner] : inner;
}

function directApplyControls(root = document) {
  const candidates = Array.from(root.querySelectorAll(directApplyControlSelector));
  if (root.matches?.(directApplyControlSelector)) candidates.unshift(root);
  return candidates
    .filter((control, index, list) => list.indexOf(control) === index)
    .filter(visible)
    .filter((control) => !disabled(control));
}

const currentJobContainerSelector = [
  ".jobs-apply-button--top-card",
  ".jobs-s-apply",
  ".job-details-jobs-unified-top-card__buttons",
  ".job-details-jobs-unified-top-card__content--two-pane",
  ".jobs-unified-top-card",
  ".job-details-jobs-unified-top-card__container",
  ".jobs-details__main-content",
  ".top-card-layout__cta-container",
  ".jobs-details"
].join(", ");

const unrelatedJobContainerSelector = [
  ".job-card-container",
  ".jobs-search-results__list-item",
  ".jobs-search-results-list",
  ".scaffold-layout__list",
  ".jobs-similar-jobs",
  "[data-view-name*='similar' i]",
  "[data-view-name*='recommended' i]",
  "aside",
  "nav"
].join(", ");

function applyCandidateScore(item) {
  const { control, kind } = item;
  const label = actionText(control);
  const className = typeof control.className === "string" ? control.className : "";
  const href = control.closest("a[href]")?.href || (control.tagName === "A" ? control.href || "" : "");
  let score = kind === "easy" ? 30 : kind === "ambiguous" ? 20 : 10;
  if (control.closest(currentJobContainerSelector)) score += 140;
  if (/jobs-apply-button|jobs-s-apply|job-apply-button/i.test(`${className} ${control.id || ""}`)) score += 80;
  if (/openSDUIApplyFlow=true/i.test(href)) score += 70;
  if (/^easy apply$/i.test(label)) score += 35;
  else if (/^apply(?: now)?$/i.test(label)) score += 30;
  else if (hasApplyWord(label)) score += 15;
  if (control.closest(unrelatedJobContainerSelector) && !control.closest(currentJobContainerSelector)) score -= 180;
  return score;
}

function bestApplyCandidate(candidates) {
  return candidates
    .map((item) => ({ ...item, score: applyCandidateScore(item) }))
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score)[0]
    || null;
}

function pageWideApplyControls() {
  const clickableSelector = "a[href], button, [role='button'], [role='link'], [onclick], [tabindex]:not([tabindex='-1'])";
  const controlsByText = Array.from(document.querySelectorAll("a, button, [role='button'], [role='link'], [onclick], [tabindex], span, div"))
    .filter(visible)
    .filter((element) => hasApplyWord(actionText(element)))
    .map((element) => element.matches(clickableSelector) ? element : element.closest(clickableSelector))
    .filter(Boolean);
  return controlsByText
    .filter((control, index, list) => list.indexOf(control) === index)
    .filter(visible)
    .filter((control) => !disabled(control));
}

function findApplyControl() {
  // Mirror LinkedIn automation projects that first try the stable apply class,
  // data-control marker, and openSDUIApplyFlow link before relying on text.
  const directCandidates = directApplyControls(document)
    .map((control) => ({ control, kind: classifyApplyControl(control) }))
    .filter((item) => item.kind);
  const directMatch = bestApplyCandidate(directCandidates);
  if (directMatch) return directMatch;

  for (const selector of applyContainerSelectors) {
    for (const container of Array.from(document.querySelectorAll(selector)).filter(visible)) {
      const candidates = [...directApplyControls(container), ...controlsWithin(container)]
        .filter((control, index, list) => list.indexOf(control) === index)
        .map((control) => ({ control, kind: classifyApplyControl(control) }))
        .filter((item) => item.kind);
      if (!candidates.length) continue;
      return bestApplyCandidate(candidates);
    }
  }

  // Loose fallback for DOM variants the strict classifier misses inside known
  // job-detail containers.
  for (const selector of applyContainerSelectors.slice(0, 7)) {
    for (const container of Array.from(document.querySelectorAll(selector)).filter(visible)) {
      const candidate = controlsWithin(container).find((control) => {
        const label = actionText(control);
        if (!hasApplyWord(label)) return false;
        if (/save|share|message|follow|report|dismiss|alert|settings|how you/i.test(label)) return false;
        const href = control.tagName === "A" ? control.href || "" : "";
        return !/\/jobs\/view\//i.test(href);
      });
      if (candidate) return { control: candidate, kind: "ambiguous" };
    }
  }

  // Last resort: search every clickable link/control on the page for Apply,
  // then score it. Current-job controls outrank recommended-job cards, sidebars,
  // and navigation so CareerPilot does not apply to the wrong listing.
  const pageCandidates = pageWideApplyControls()
    .map((control) => ({ control, kind: classifyApplyControl(control) || "ambiguous" }))
    .filter((item) => hasApplyWord(actionText(item.control)));
  return bestApplyCandidate(pageCandidates);
}

function applyButtonDiagnostics() {
  const labels = controls(document)
    .map((control) => actionText(control).slice(0, 60))
    .filter(Boolean)
    .slice(0, 14);
  return {
    url: window.location.href,
    title: String(document.title || "").slice(0, 120),
    topCardPresent: applyContainerSelectors.slice(0, 7).some((selector) => document.querySelector(selector)),
    dialogOpen: Boolean(activeEasyApplyDialog()),
    signedIn: linkedinStatus().signedIn,
    controlLabels: labels,
    pageWideApplyLabels: pageWideApplyControls().slice(0, 12).map((control) => actionText(control).slice(0, 100)),
    directCandidates: directApplyControls(document).slice(0, 12).map((control) => ({
      tag: control.tagName.toLowerCase(),
      label: actionText(control).slice(0, 100),
      className: typeof control.className === "string" ? control.className.slice(0, 140) : "",
      controlName: control.getAttribute("data-control-name") || "",
      trackingControlName: control.getAttribute("data-tracking-control-name") || "",
      href: control.closest("a[href]")?.href?.slice(0, 180) || ""
    }))
  };
}

function findEasyApplyButton() {
  const apply = findApplyControl();
  return apply?.kind === "easy" ? apply.control : null;
}

function externalDestinationFromUrl(value) {
  try {
    const parsed = new URL(String(value || ""), window.location.href);
    const hostname = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (!/(^|\.)linkedin\.com$/.test(hostname)) return parsed.href;
    const destination = parsed.searchParams.get("url") || parsed.searchParams.get("destination");
    if (!destination) return "";
    const target = new URL(destination);
    const targetHostname = target.hostname.replace(/^www\./, "").toLowerCase();
    return /(^|\.)linkedin\.com$/.test(targetHostname) ? "" : target.href;
  } catch {
    return "";
  }
}

function linkedinJobIdFromUrl(value) {
  try {
    const parsed = new URL(String(value || ""), window.location.href);
    const hostname = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (!/(^|\.)linkedin\.com$/.test(hostname)) return "";
    return parsed.searchParams.get("currentJobId")?.match(/\d{6,}/)?.[0]
      || parsed.pathname.match(/\/jobs\/view\/(?:[^/?#]*?-)?(\d{6,})(?:\/|$)/i)?.[1]
      || "";
  } catch {
    return "";
  }
}

function sameLinkedInJobUrl(left, right) {
  const leftId = linkedinJobIdFromUrl(left);
  const rightId = linkedinJobIdFromUrl(right);
  return Boolean(leftId && rightId && leftId === rightId);
}

async function clickApplyAndObserve(job, control, applyKind) {
  const beforeUrl = window.location.href;
  const anchor = control.closest("a[href]") || (control.tagName === "A" ? control : null);
  const rawAnchorUrl = anchor?.href || "";
  const directExternalUrl = externalDestinationFromUrl(rawAnchorUrl);
  const officialEasyApplyRoute = /linkedin\.com\/jobs\/view\/.*\/apply\/?[^#]*openSDUIApplyFlow=true/i.test(rawAnchorUrl)
    ? rawAnchorUrl
    : "";

  if (applyKind === "external" && directExternalUrl) {
    return {
      status: "continue_external_apply",
      message: "CareerPilot found the employer application portal for this LinkedIn job.",
      externalUrl: directExternalUrl,
      evidence: {
        portal: "linkedin",
        url: beforeUrl,
        reachedUrl: beforeUrl,
        externalUrl: directExternalUrl,
        applyKind,
        companion: "chrome_extension",
        externalApplyAttempted: false,
        jobId: job.id
      }
    };
  }

  if (applyKind === "easy" && officialEasyApplyRoute) {
    return {
      status: "apply_click_no_effect",
      message: "CareerPilot found LinkedIn's official Easy Apply route and will open it directly.",
      externalUrl: officialEasyApplyRoute,
      evidence: {
        portal: "linkedin",
        url: beforeUrl,
        reachedUrl: beforeUrl,
        externalUrl: officialEasyApplyRoute,
        applyKind,
        companion: "chrome_extension",
        externalApplyAttempted: false,
        reason: "linkedin_easy_apply_route_available",
        jobId: job.id
      }
    };
  }

  retryActionClick(control);

  const outcome = await waitUntil(() => {
    if (careerPilotStopRequested) return { kind: "cancelled" };
    const externalDialog = activeExternalHandoffDialog();
    if (externalDialog) return { kind: "external_dialog", dialog: externalDialog };
    if (activeEasyApplyDialog()) return { kind: "dialog" };
    if (hasSecurityBlock()) return { kind: "security" };
    if (hasClosedApplicationSignal()) return { kind: "closed" };
    if (hasSubmittedSignal()) return { kind: "submitted" };
    if (window.location.href !== beforeUrl) {
      const reachedUrl = window.location.href;
      if (applyKind !== "external" && sameLinkedInJobUrl(beforeUrl, reachedUrl)) return null;
      return { kind: "navigated" };
    }
    return null;
  }, applyKind === "external" ? 12000 : 20000, 350);

  if (outcome?.kind === "dialog") {
    const dialog = activeEasyApplyDialog();
    const dialogText = clean(dialog?.innerText || dialog?.textContent || "");
    if (directExternalUrl || isExternalCompletionPrompt(dialogText)) {
      return {
        status: "continue_external_apply",
        message: "CareerPilot opened the external application portal for this LinkedIn job.",
        externalUrl: directExternalUrl || rawAnchorUrl,
        evidence: {
          portal: "linkedin",
          url: beforeUrl,
          reachedUrl: window.location.href,
          externalUrl: directExternalUrl || rawAnchorUrl,
          applyKind,
          companion: "chrome_extension",
          externalApplyAttempted: true,
          reason: "linkedin_external_completion_prompt",
          jobId: job.id
        }
      };
    }
    return { status: "linkedin_easy_apply_opened" };
  }
  if (outcome?.kind === "external_dialog") {
    const externalUrl = externalDestinationFromDialog(outcome.dialog) || directExternalUrl || rawAnchorUrl;
    return {
      status: "continue_external_apply",
      message: "CareerPilot found LinkedIn's external application handoff for this job.",
      externalUrl,
      evidence: {
        portal: "linkedin",
        url: beforeUrl,
        reachedUrl: window.location.href,
        externalUrl,
        applyKind,
        companion: "chrome_extension",
        externalApplyAttempted: true,
        reason: "linkedin_external_profile_share_prompt",
        jobId: job.id
      }
    };
  }
  if (outcome?.kind === "cancelled") return cancellationResult();
  if (outcome?.kind === "security") {
    return {
      status: "needs_user_info",
      message: "LinkedIn asked for a security check. CareerPilot paused for the user.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
    };
  }
  if (outcome?.kind === "closed") {
    return {
      status: "failed",
      message: "This employer is no longer accepting applications for this job.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "applications_closed" }
    };
  }
  if (outcome?.kind === "submitted") {
    return {
      status: "submitted",
      confirmationNumber: `CP-LI-ALREADY-${Date.now()}`,
      message: "LinkedIn already shows this job as applied.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
    };
  }

  const reachedUrl = window.location.href;
  const sameLinkedInJob = sameLinkedInJobUrl(beforeUrl, reachedUrl);
  const externalUrl = directExternalUrl || rawAnchorUrl || (!sameLinkedInJob && reachedUrl !== beforeUrl ? reachedUrl : "");
  const evidence = {
    portal: "linkedin",
    url: beforeUrl,
    reachedUrl,
    externalUrl,
    applyKind,
    companion: "chrome_extension",
    externalApplyAttempted: true,
    jobId: job.id,
    reason: sameLinkedInJob && applyKind !== "external" ? "linkedin_same_job_tracking_navigation" : "linkedin_apply_click_no_form"
  };

  if (applyKind === "external" || outcome?.kind === "navigated") {
    evidence.handoff = {
      kind: "portal_login",
      portal: "external",
      url: externalUrl || reachedUrl || beforeUrl,
      jobUrl: beforeUrl,
      reason: "CareerPilot opened the employer application page because this LinkedIn job does not have Easy Apply.",
      actionLabel: "Open employer portal"
    };
    return {
      status: "continue_external_apply",
      message: "CareerPilot opened the external application portal for this LinkedIn job.",
      externalUrl,
      evidence
    };
  }
  return {
    status: "apply_click_no_effect",
    message: "CareerPilot clicked Apply on LinkedIn, but no application form or employer site opened on this page.",
    externalUrl,
    evidence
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
    input.closest(".jobs-easy-apply-form-section__grouping")?.innerText,
    input.closest(".fb-dash-form-element")?.innerText,
    input.closest("fieldset")?.querySelector("legend")?.innerText
  ];
  return clean(pieces.filter(Boolean).join(" ")).toLowerCase();
}

function fallbackAnswerForLabel(label, job) {
  const answers = Array.isArray(job.fallbackAnswers) ? job.fallbackAnswers : [];
  const aliases = {
    total_experience: /experience|years/i,
    expected_salary: /salary|compensation|pay/i,
    notice_period: /notice|available|start date/i,
    location: /city|location|address|country|state|province/i,
    current_title: /current title|job title|headline/i,
    remote_preference: /remote|hybrid|onsite/i,
    willing_to_relocate: /relocat|commute/i,
    degree: /degree|qualification/i,
    school: /school|university|college/i,
    field_of_study: /field of study|major/i,
    graduation_year: /graduat|completion year/i
  };
  const match = answers.find((answer) => aliases[answer.field]?.test(label));
  return clean(match?.value || "");
}

function valueForLabel(label, job, input = null) {
  const applicant = job.applicant || {};
  const type = clean(input?.getAttribute?.("type") || "text").toLowerCase();
  const specificFallback = fallbackAnswerForLabel(label, job);
  if (/first name/.test(label)) return applicant.firstName || applicant.fullName?.split(/\s+/)[0] || "";
  if (/last name/.test(label)) return applicant.lastName || applicant.fullName?.split(/\s+/).slice(1).join(" ") || "";
  if (/full name|legal name|your name|candidate name|signature/.test(label)) return applicant.fullName || "";
  if (/email/.test(label)) return applicant.email || "";
  if (/phone|mobile|telephone/.test(label)) return applicant.phone || "";
  if (/how many|years?.*experience|experience.*years?/.test(label)) return String(applicant.yearsOfExperience ?? (specificFallback || "1"));
  if (/city|location|address/.test(label)) return applicant.location || "";
  if (/linkedin/.test(label)) return applicant.linkedinUrl || "";
  if (/portfolio|website/.test(label)) return applicant.portfolioUrl || applicant.linkedinUrl || "";
  if (/github/.test(label)) return applicant.githubUrl || "";
  if (/salary|compensation|pay/.test(label)) return applicant.expectedSalary || specificFallback || (type === "number" ? "0" : "Negotiable");
  if (/notice|available.*start|start date/.test(label)) return applicant.noticePeriod || specificFallback || (type === "number" ? "2" : "Available upon request");
  if (/conflict.? of interest|relatives?|related to/.test(label)) return "";
  if (/authorization|work permit|visa|sponsor/.test(label)) {
    const choice = choiceForQuestion(label, [{ label: "Yes", value: "Yes" }, { label: "No", value: "No" }], job);
    return choice?.value || "";
  }
  if (/current title|job title|headline/.test(label)) return applicant.currentTitle || "";
  if (/company/.test(label)) return job.company || "";
  if (/^name\b|\bname \*/.test(label)) return applicant.fullName || "";
  if (specificFallback) return specificFallback;
  if (type === "number" || type === "range") {
    const minimum = Number(input?.getAttribute?.("min"));
    return String(Number.isFinite(minimum) ? minimum : 1);
  }
  if (type === "url") return applicant.portfolioUrl || applicant.linkedinUrl || applicant.githubUrl || "";
  if (type === "email") return applicant.email || "";
  if (type === "tel") return applicant.phone || "";
  return clean(job.unknownQuestionFallback || "") || "N/A";
}

function matchOptionElement(optionEls, answer) {
  if (!answer) return null;
  const target = normText(answer);
  if (!target) return null;
  const text = (option) => normText(option.textContent || option.value);
  return (
    optionEls.find((option) => text(option) === target) ||
    optionEls.find((option) => text(option).startsWith(target) || target.startsWith(text(option))) ||
    optionEls.find((option) => text(option).includes(target) || target.includes(text(option))) ||
    null
  );
}

function matchRadioOption(options, answer) {
  if (!answer) return null;
  const target = normText(answer);
  if (!target) return null;
  const text = (option) => normText(option.label || option.value);
  return (
    options.find((option) => text(option) === target) ||
    options.find((option) => text(option).startsWith(target) || target.startsWith(text(option))) ||
    options.find((option) => text(option).includes(target) || target.includes(text(option))) ||
    null
  );
}

function choiceForQuestion(question, options, job) {
  const text = clean(question).toLowerCase();
  const applicant = job.applicant || {};
  const optionTexts = options.map((option) => clean(option.label || option.value || option.textContent || "").toLowerCase());
  const findOption = (pattern) => options.find((option, index) => pattern.test(optionTexts[index]));
  const findTextOption = (target) => {
    const normalizedTarget = clean(target).toLowerCase();
    if (!normalizedTarget) return null;
    return options.find((_option, index) => {
      const optionText = optionTexts[index].replace(/^[-–—]\s*/, "");
      return optionText && (normalizedTarget.includes(optionText) || optionText.includes(normalizedTarget));
    }) || null;
  };
  const yes = findOption(/^yes\b|^y$/i);
  const no = findOption(/^no\b|^n$/i);
  const authText = clean(`${applicant.workAuthorization || ""} ${applicant.visaStatus || ""}`).toLowerCase();
  const noSponsor = /(?:do not|does not|will not|not|never) require (?:\w+ )*sponsorship|no sponsorship|without sponsorship/.test(authText);
  const needsSponsor = !noSponsor && /(?:need|require)(?:s)? (?:\w+ )*sponsorship/.test(authText);
  const denied = /not (?:legally )?authori[sz]ed|no (?:current )?(?:work rights|right to work)/.test(authText);
  const positiveAuth = !denied && (/^yes$/i.test(clean(applicant.workAuthorization || "")) || /(?:legally )?authori[sz]ed|citizen|permanent resident|green card/.test(authText));
  if (/conflict.? of interest|relatives?|related to/.test(text)) return null;
  if (/sponsor|employment visa/.test(text)) return needsSponsor ? yes : noSponsor ? no : null;
  if (/authorized|authorised|legally.*work|work.*authorization|eligible.*work/.test(text)) return positiveAuth ? yes : denied ? no : null;
  if (/phone country|country code/.test(text)) {
    const phonePrefix = clean(applicant.phone || "").match(/^\+\d{1,4}/)?.[0] || "";
    return (phonePrefix ? findTextOption(phonePrefix) || findOption(new RegExp(phonePrefix.replace("+", "\\+"))) : null) || options[0] || null;
  }
  if (/country|state|province|city|location/.test(text)) {
    const locationParts = clean(applicant.location || "").split(",").map((part) => part.trim()).filter(Boolean).reverse();
    for (const part of locationParts) {
      const match = findTextOption(part);
      if (match) return match;
    }
  }
  if (/how many|years?.*experience|experience.*years?/.test(text)) {
    const years = Number(applicant.yearsOfExperience);
    if (Number.isFinite(years)) {
      const exact = options.find((_option, index) => {
        const numbers = optionTexts[index].match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
        if (!numbers.length) return false;
        if (/more|over|above|\+/.test(optionTexts[index])) return years >= numbers[0];
        if (/less|under|below/.test(optionTexts[index])) return years <= numbers[0];
        if (numbers.length >= 2) return years >= numbers[0] && years <= numbers[1];
        return years === numbers[0];
      });
      if (exact) return exact;
    }
  }
  if (/current.*employee|previous.*employee|worked.*for/.test(text)) return no || findOption(/no/i);
  if (/relocat|commute|travel/.test(text)) return applicant.openToRelocation === false ? no || findOption(/no/i) : yes || findOption(/yes/i);
  if (/agree|acknowledge|certify|consent|terms|privacy/.test(text)) return yes || findOption(/agree|acknowledge|certify|consent|accept|yes/i) || options[0];
  if (/gender|race|ethnic|veteran|disability|demographic|sexual orientation/.test(text)) {
    return findOption(/prefer not|decline|do not wish|don't wish|not disclose/i) || null;
  }
  return null;
}

function setNativeValue(input, value) {
  const prototype = Object.getPrototypeOf(input);
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
  if (descriptor?.set) descriptor.set.call(input, value);
  else input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  input.dispatchEvent(new Event("blur", { bubbles: true }));
}

function normalizeFieldValue(input, value) {
  const type = clean(input?.getAttribute?.("type") || "text").toLowerCase();
  if (type !== "number" && type !== "range") return clean(value);
  const numeric = Number.parseFloat(String(value).replace(/[^0-9.-]+/g, ""));
  const minimum = Number.parseFloat(input.getAttribute("min") || "");
  const maximum = Number.parseFloat(input.getAttribute("max") || "");
  let normalized = Number.isFinite(numeric) ? numeric : Number.isFinite(minimum) ? minimum : 1;
  if (Number.isFinite(minimum)) normalized = Math.max(minimum, normalized);
  if (Number.isFinite(maximum)) normalized = Math.min(maximum, normalized);
  return String(normalized);
}

function isRequiredControl(control) {
  return Boolean(
    control.required ||
    control.getAttribute("aria-required") === "true" ||
    /\*/.test(fieldLabel(control))
  );
}

function looksLikeTypeahead(control, label = "") {
  const descriptor = clean([
    control.getAttribute("role"),
    control.getAttribute("aria-autocomplete"),
    control.getAttribute("aria-controls"),
    control.getAttribute("aria-owns"),
    control.getAttribute("aria-haspopup"),
    typeof control.className === "string" ? control.className : ""
  ].filter(Boolean).join(" ")).toLowerCase();
  if (/combobox|list|typeahead|autocomplete/.test(descriptor)) return true;
  return /location|city|state|province|country/.test(label) && Boolean(control.getAttribute("aria-controls") || control.getAttribute("aria-owns"));
}

function questionRootFor(control, fallbackRoot) {
  return control.closest("[data-test-form-element], .jobs-easy-apply-form-section__grouping, .fb-dash-form-element, fieldset, [data-test-text-entity-list-form-component], [data-test-single-line-text-form-component]")
    || control.parentElement
    || fallbackRoot;
}

function questionTextFor(control, fallbackRoot) {
  const questionRoot = questionRootFor(control, fallbackRoot);
  const labelledBy = control.getAttribute("aria-labelledby");
  const labelledText = labelledBy
    ? labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.innerText || "").join(" ")
    : "";
  return clean([
    questionRoot?.querySelector("legend")?.innerText,
    questionRoot?.querySelector("label")?.innerText,
    labelledText,
    control.getAttribute("aria-label"),
    questionRoot?.innerText
  ].filter(Boolean).join(" "));
}

function customChoiceAlreadySelected(control) {
  const value = clean(control.value || control.getAttribute("data-value") || control.getAttribute("aria-valuetext") || control.innerText || "");
  return Boolean(value && !/select|choose|please select|pick one/i.test(value));
}

async function chooseTypeaheadValue(control, value, question, job) {
  if (!value) return "";
  safeClick(control);
  setNativeValue(control, value);
  control.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown", bubbles: true }));
  await delay(450);

  const optionElements = await waitUntil(() => {
    const listboxId = control.getAttribute("aria-controls") || control.getAttribute("aria-owns");
    const listbox = listboxId ? document.getElementById(listboxId) : null;
    const candidates = Array.from((listbox || document).querySelectorAll("[role='option'], [data-test-dropdown-option], .artdeco-typeahead__result, .basic-typeahead__selectable"))
      .filter(visible);
    return candidates.length ? candidates : null;
  }, 2500, 150);

  if (optionElements?.length) {
    const options = optionElements.map((element) => ({
      element,
      label: clean(element.innerText || element.textContent || element.getAttribute("aria-label") || ""),
      value: element.getAttribute("data-value") || element.getAttribute("value") || clean(element.innerText || element.textContent || "")
    }));
    const matchedElement = matchOptionElement(optionElements, value);
    const selected = (matchedElement ? options.find((option) => option.element === matchedElement) : null)
      || choiceForQuestion(question, options, job);
    if (selected?.element) {
      safeClick(selected.element);
      await delay(500);
      return clean(selected.label || selected.value || control.value).slice(0, 120);
    }
  }

  control.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true }));
  await delay(350);
  return customChoiceAlreadySelected(control) ? clean(control.value || value).slice(0, 120) : "";
}

async function fillCustomChoices(root, job) {
  const filled = [];
  const customControls = Array.from(root.querySelectorAll("[role='combobox'], input[aria-autocomplete='list'], button[aria-haspopup='listbox'], [aria-haspopup='listbox']"))
    .filter(visible)
    .filter((control, index, list) => list.indexOf(control) === index);

  for (const control of customControls) {
    if (disabled(control) || customChoiceAlreadySelected(control)) continue;
    const question = questionTextFor(control, root);

    if (control.tagName === "INPUT" && clean(control.getAttribute("aria-autocomplete"))) {
      const typedValue = valueForLabel(question.toLowerCase(), job, control);
      if (typedValue) {
        setNativeValue(control, typedValue);
        control.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown", bubbles: true }));
        await delay(500);
      }
    }

    safeClick(control);
    const optionElements = await waitUntil(() => {
      const listboxId = control.getAttribute("aria-controls") || control.getAttribute("aria-owns");
      const listbox = listboxId ? document.getElementById(listboxId) : null;
      const candidates = Array.from((listbox || document).querySelectorAll("[role='option'], [data-test-dropdown-option], .artdeco-typeahead__result, .basic-typeahead__selectable"))
        .filter(visible);
      return candidates.length ? candidates : null;
    }, 2500, 150);
    if (!optionElements?.length) continue;

    const options = optionElements.map((element) => ({
      element,
      label: clean(element.innerText || element.textContent || element.getAttribute("aria-label") || ""),
      value: element.getAttribute("data-value") || element.getAttribute("value") || clean(element.innerText || element.textContent || "")
    }));
    const answerId = `custom-${filled.length}`;
    const answers = await requestAiAnswers(job, [{
      id: answerId,
      label: question,
      type: "select",
      options: options.map((option) => option.label || option.value)
    }]);
    const matchedElement = matchOptionElement(optionElements, answers[answerId]);
    const selected = (matchedElement ? options.find((option) => option.element === matchedElement) : null) || choiceForQuestion(question, options, job);
    if (!selected?.element) continue;
    safeClick(selected.element);
    filled.push({ field: question.slice(0, 80), value: clean(selected.label || selected.value).slice(0, 120) });
    await delay(350);
  }
  return filled;
}

// Keep the upload stable when the same form is revisited or rerendered.
const careerPilotResumeUploads = new WeakMap();
async function attachResume(job) {
  if (!job.resume?.pdfBase64) return false;
  const root = activeApplicationRoot() || document;
  const inputs = Array.from(root.querySelectorAll("input[type='file']"));
  const input = inputs.find((field) => /resume|\bcv\b/i.test(fieldLabel(field) + " " + field.name + " " + field.id))
    || inputs.find((field) => !/cover|photo|picture|transcript/i.test(fieldLabel(field) + " " + field.name + " " + field.id));
  if (!input) return false;
  const fileName = job.resume.fileName || "careerpilot-resume.pdf";
  if (careerPilotResumeUploads.get(input) === job.resume.pdfBase64) return true;
  try {
    const binary = atob(job.resume.pdfBase64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const file = new File([bytes], fileName, { type: job.resume.mimeType || "application/pdf" });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    const started = Date.now();
    const result = await waitUntil(() => {
      const current = activeApplicationRoot() || root;
      const errors = validationMessages(current).filter((text) => /upload|resume|file|format|size/i.test(text));
      if (errors.length) return { ok: false };
      const busy = Array.from(current.querySelectorAll("[role='progressbar'], [aria-busy='true']")).some(visible)
        || /uploading|processing (?:your )?(?:resume|file)/i.test(current.innerText || "");
      if (busy || Date.now() - started < 1200) return null;
      const selected = input.isConnected && input.files?.[0]?.name === fileName;
      const receipt = (current.innerText || "").includes(fileName);
      return selected || receipt ? { ok: true } : null;
    }, 20000, 250);
    if (!result?.ok) return false;
    careerPilotResumeUploads.set(input, job.resume.pdfBase64);
    return true;
  } catch {
    return false;
  }
}

function isConfidentTextValue(value, job) {
  const fallback = job.unknownQuestionFallback || "*";
  return Boolean(value) && value !== fallback && value !== "*" && !/^n\/?a$/i.test(value);
}

async function fillVisibleFields(job) {
  const filled = [];
  const root = activeApplicationRoot() || document;
  // Fields the heuristics cannot confidently answer get batched to the AI
  // resolver; each carries an apply() closure run once an answer is available.
  const pending = [];

  const inputs = Array.from(root.querySelectorAll("input:not([type='hidden']):not([type='file']), textarea")).filter(visible);
  for (const input of inputs) {
    const type = (input.getAttribute("type") || "").toLowerCase();
    if (type === "checkbox" || type === "radio" || input.disabled || input.readOnly) continue;
    if (clean(input.value)) continue;
    const label = fieldLabel(input);
    const value = normalizeFieldValue(input, valueForLabel(label, job, input));
    if (looksLikeTypeahead(input, label) && isConfidentTextValue(value, job)) {
      const selected = await chooseTypeaheadValue(input, value, label, job);
      if (selected) filled.push({ field: label.slice(0, 80), value: selected });
      continue;
    }
    if (isConfidentTextValue(value, job)) {
      setNativeValue(input, value);
      filled.push({ field: label.slice(0, 80), value: value.slice(0, 120) });
      continue;
    }
    const required = isRequiredControl(input);
    pending.push({
      id: `q${pending.length}`,
      label,
      type: input.tagName.toLowerCase() === "textarea" ? "textarea" : type === "number" || type === "range" ? "number" : "text",
      options: undefined,
      apply: (answer) => {
        const next = normalizeFieldValue(input, answer || value);
        if (!next || (!required && !isConfidentTextValue(next, job))) return null;
        setNativeValue(input, next);
        return String(next).slice(0, 120);
      }
    });
  }

  const selects = Array.from(root.querySelectorAll("select")).filter(visible);
  for (const select of selects) {
    const selectedText = clean(select.selectedOptions?.[0]?.textContent || select.value || "");
    if (select.value && !/select|choose|please select/i.test(selectedText)) continue;
    const label = fieldLabel(select);
    const optionEls = Array.from(select.options).filter((option) => option.value && !option.disabled);
    if (!optionEls.length) continue;
    pending.push({
      id: `q${pending.length}`,
      label,
      type: "select",
      options: optionEls.map((option) => clean(option.textContent || option.value)),
      apply: (answer) => {
        const chosen = matchOptionElement(optionEls, answer) || choiceForQuestion(label, optionEls, job);
        if (!chosen) return null;
        select.value = chosen.value;
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
        return clean(chosen.textContent || chosen.value).slice(0, 120);
      }
    });
  }

  filled.push(...await fillCustomChoices(root, job));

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
    pending.push({
      id: `q${pending.length}`,
      label: question,
      type: "radio",
      options: options.map((option) => option.label || option.value),
      apply: (answer) => {
        const chosen = matchRadioOption(options, answer) || choiceForQuestion(question, options, job);
        if (!chosen?.input || disabled(chosen.input)) return null;
        safeClick(chosen.input.closest("label") || chosen.input);
        return clean(chosen.label || chosen.value).slice(0, 120);
      }
    });
  }

  if (pending.length) {
    const answers = await requestAiAnswers(job, pending.map(({ id, label, type, options }) => ({ id, label, type, options })));
    for (const item of pending) {
      const applied = item.apply(answers[item.id]);
      if (applied) filled.push({ field: item.label.slice(0, 80), value: applied });
    }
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
    .some((element) => /^(applied\b|application submitted)/i.test(clean(element.innerText || element.textContent || element.getAttribute("aria-label") || "")));
}

function hasClosedApplicationSignal() {
  const text = clean(document.body?.innerText || "");
  return /no longer accepting|not accepting applications|applications are closed|posting has expired|job is no longer available|position has been filled|application deadline has passed|job posting is closed|this job has expired/i.test(text);
}

function requiredBlockers(root = activeApplicationRoot() || document) {
  const blockers = Array.from(root.querySelectorAll("input[required], textarea[required], select[required], [aria-required='true']"))
    .filter(visible)
    .map((input) => {
      const tag = input.tagName.toLowerCase();
      const type = (input.getAttribute("type") || "").toLowerCase();
      const label = fieldLabel(input) || "required field";
      if (input.getAttribute("role") === "combobox" || input.getAttribute("aria-haspopup") === "listbox") {
        return customChoiceAlreadySelected(input) ? "" : label;
      }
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
  const customBlockers = Array.from(root.querySelectorAll("[role='combobox'][aria-required='true'], input[aria-autocomplete='list'][aria-required='true'], [aria-haspopup='listbox'][aria-required='true']"))
    .filter(visible)
    .filter((control) => !customChoiceAlreadySelected(control))
    .map((control) => questionTextFor(control, root) || fieldLabel(control) || "required selection");
  return Array.from(new Set([...blockers, ...customBlockers])).slice(0, 10);
}

function validationMessages(root = activeApplicationRoot() || document) {
  const selectors = [
    "[role='alert']",
    ".artdeco-inline-feedback__message",
    ".artdeco-inline-feedback",
    "[aria-live='assertive']",
    "[data-test-form-element] [class*='error']",
    ".jobs-easy-apply-form-element__error-message"
  ];
  return Array.from(root.querySelectorAll(selectors.join(", ")))
    .filter(visible)
    .map((element) => clean(element.innerText || element.textContent || ""))
    .filter((message) => message && !/dismiss|close/i.test(message))
    .filter((message, index, list) => list.indexOf(message) === index)
    .slice(0, 10);
}

function unresolvedQuestionBlocks(root = activeApplicationRoot() || document) {
  const blocks = Array.from(root.querySelectorAll("[data-test-form-element], .jobs-easy-apply-form-section__grouping, .fb-dash-form-element, fieldset"))
    .filter(visible);
  return blocks
    .filter((block) => {
      const invalid = block.querySelector("[aria-invalid='true']");
      const emptyRequired = Array.from(block.querySelectorAll("input[required], textarea[required], select[required], [aria-required='true']"))
        .some((control) => {
          if (!visible(control)) return false;
          const type = clean(control.getAttribute("type") || "").toLowerCase();
          if (type === "radio") {
            const name = control.getAttribute("name");
            const group = name ? Array.from(root.querySelectorAll(`input[type='radio'][name="${CSS.escape(name)}"]`)) : [control];
            return !group.some((radio) => radio.checked);
          }
          if (type === "checkbox") return !control.checked;
          if (control.getAttribute("role") === "combobox" || control.getAttribute("aria-haspopup") === "listbox") return !customChoiceAlreadySelected(control);
          return !clean(control.value);
        });
      return Boolean(invalid || emptyRequired);
    })
    .map((block) => clean(block.querySelector("legend, label, [role='heading']")?.innerText || block.innerText || "Application question"))
    .filter(Boolean)
    .filter((message, index, list) => list.indexOf(message) === index)
    .slice(0, 10);
}

async function waitForLinkedInJobAction() {
  closeMessagingOverlays();
  window.scrollTo({ top: 0, behavior: "instant" });
  return waitUntil(() => {
    if (careerPilotStopRequested) return { kind: "cancelled" };
    if (hasClosedApplicationSignal()) return { kind: "closed" };
    if (hasAppliedJobSignal() || /already applied|you applied/i.test(clean(document.body?.innerText || ""))) return { kind: "submitted" };
    if (activeApplicationRoot()) return { kind: "dialog_open" };
    const apply = findApplyControl();
    if (apply) return { kind: "apply", control: apply.control, applyKind: apply.kind };
    return null;
  }, 30000, 500);
}

async function clickStepAndVerify(action, root) {
  const beforeSignature = easyApplySignature(root);
  const maxAttempts = action.kind === "submit" ? 1 : 2;
  const actionRank = { next: 1, review: 2, submit: 3 };
  const transitionTimeoutMs = action.kind === "submit" ? 18000 : 24000;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (careerPilotStopRequested) {
      return { changed: false, reason: "cancelled", transition: { kind: "cancelled" } };
    }
    const currentRoot = activeApplicationRoot() || root;
    const currentAction = findStepAction(currentRoot) || globalApplicationStepAction();
    if (currentAction && actionRank[currentAction.kind] > actionRank[action.kind]) {
      return { changed: true, transition: { kind: "step_changed", root: currentRoot } };
    }
    if (!currentAction || currentAction.kind !== action.kind || disabled(currentAction.control)) {
      return {
        changed: false,
        reason: "action_not_available",
        expectedAction: action.kind,
        detectedAction: currentAction?.kind || "",
        detectedLabel: currentAction ? actionText(currentAction.control).slice(0, 160) : "",
        diagnostics: easyApplyDiagnostics()
      };
    }

    retryActionClick(currentAction.control);
    const transition = await waitUntil(() => {
      if (careerPilotStopRequested) return { kind: "cancelled" };
      if (hasSecurityBlock()) return { kind: "security" };
      if (hasClosedApplicationSignal()) return { kind: "closed" };
      if (hasSubmittedSignal() || hasAppliedJobSignal()) return { kind: "submitted" };
      const nextRoot = activeApplicationRoot();
      if (!nextRoot) return null;
      const nextAction = findStepAction(nextRoot) || globalApplicationStepAction();
      if (nextAction && actionRank[nextAction.kind] > actionRank[action.kind]) {
        return { kind: "step_changed", root: nextRoot, reason: "action_advanced" };
      }
      const nextSignature = easyApplySignature(nextRoot);
      if (nextRoot !== currentRoot || (nextSignature && nextSignature !== beforeSignature)) {
        return { kind: "step_changed", root: nextRoot };
      }
      return null;
    }, transitionTimeoutMs, 350);

    if (transition) return { changed: true, transition };
    const finalAction = findStepAction(activeApplicationRoot() || currentRoot) || globalApplicationStepAction();
    if (finalAction && actionRank[finalAction.kind] > actionRank[action.kind]) {
      return { changed: true, transition: { kind: "step_changed", root: activeApplicationRoot() || currentRoot, reason: "action_advanced_after_wait" } };
    }
    if (action.kind === "submit" && (hasSubmittedSignal() || hasAppliedJobSignal())) return { changed: true, transition: { kind: "submitted" } };
    const finalRoot = activeApplicationRoot() || currentRoot;
    const blockers = requiredBlockers(finalRoot);
    const validation = validationMessages(finalRoot);
    if (blockers.length || validation.length) {
      return { changed: false, reason: "validation_blocked", blockers, validation };
    }
    await delay(700);
  }

  return { changed: false, reason: "page_did_not_change" };
}

async function completeLinkedInEasyApply(job) {
  if (careerPilotStopRequested) return cancellationResult();
  // LinkedIn frequently replaces the entire modal between steps. Once Apply
  // has been clicked, keep recognizing later form steps even when the original
  // "Apply to" heading and legacy Easy Apply classes disappear.
  careerPilotEasyApplySessionActive = true;
  const initialDialog = await waitUntil(() => careerPilotStopRequested || activeApplicationRoot() || hasSecurityBlock() || hasClosedApplicationSignal() || hasSubmittedSignal() || hasAppliedJobSignal(), 15000, 350);
  if (careerPilotStopRequested) return cancellationResult();
  if (hasSecurityBlock()) {
    return {
      status: "needs_user_info",
      message: "LinkedIn asked for a security check. CareerPilot paused for the user.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
    };
  }
  if (hasClosedApplicationSignal()) {
    careerPilotEasyApplySessionActive = false;
    careerPilotLastApplicationRoot = null;
    return {
      status: "failed",
      message: "This employer is no longer accepting applications for this job.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "applications_closed" }
    };
  }
  if (hasSubmittedSignal() || (hasAppliedJobSignal() && !activeApplicationRoot())) {
    careerPilotEasyApplySessionActive = false;
    careerPilotLastApplicationRoot = null;
    return {
      status: "submitted",
      confirmationNumber: `CP-LI-${Date.now()}`,
      message: "LinkedIn shows this application as submitted.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension" }
    };
  }
  if (!initialDialog || !activeApplicationRoot()) {
    return {
      status: "linkedin_easy_apply_not_found",
      message: "CareerPilot lost track of the open LinkedIn application form before it reached Next.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "easy_apply_form_lost", diagnostics: easyApplyDiagnostics() }
    };
  }

  const filledFields = [];
  const actionTrace = [];
  let attachedResume = false;

  for (let step = 0; step < 12; step += 1) {
    if (careerPilotStopRequested) return cancellationResult();
    const dialog = await waitUntil(() => careerPilotStopRequested || activeApplicationRoot() || hasSecurityBlock() || hasClosedApplicationSignal() || hasSubmittedSignal() || hasAppliedJobSignal(), 12000, 300);
    if (careerPilotStopRequested) return cancellationResult();
    if (hasSecurityBlock()) {
      return {
        status: "needs_user_info",
        message: "LinkedIn asked for a security check. CareerPilot paused for the user.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", filledFields, actionTrace }
      };
    }
    if (hasClosedApplicationSignal()) {
      careerPilotEasyApplySessionActive = false;
      careerPilotLastApplicationRoot = null;
      return {
        status: "failed",
        message: "This employer is no longer accepting applications for this job.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "applications_closed", filledFields, attachedResume, actionTrace }
      };
    }
    if (hasSubmittedSignal() || (hasAppliedJobSignal() && !activeApplicationRoot())) {
      careerPilotEasyApplySessionActive = false;
      careerPilotLastApplicationRoot = null;
      return {
        status: "submitted",
        confirmationNumber: `CP-LI-${Date.now()}`,
        message: "CareerPilot submitted the LinkedIn Easy Apply form through the Chrome companion.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, actionTrace }
      };
    }
    if (!dialog || !activeApplicationRoot()) {
      return {
      status: "linkedin_easy_apply_not_found",
      message: "CareerPilot lost track of the LinkedIn application form while moving to the next step.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", reason: "easy_apply_form_lost", attachedResume, filledFields, actionTrace }
      };
    }

    const root = activeApplicationRoot();
    const filled = await fillVisibleFields(job);
    if (careerPilotStopRequested) return cancellationResult();
    filledFields.push(...filled.filled);
    if (job.resume?.pdfBase64 && root.querySelector("input[type='file']") && !filled.attachedResume) {
      return {
        status: "needs_user_info",
        message: "LinkedIn has not accepted the tailored resume upload. Review the upload field before continuing.",
        evidence: { portal: "linkedin", url: window.location.href, reason: "resume_upload_not_verified", attachedResume: false, filledFields, actionTrace }
      };
    }
    attachedResume = attachedResume || filled.attachedResume;
    await delay(500);

    const currentRoot = activeApplicationRoot() || root;
    const action = await waitUntil(async () => {
      if (careerPilotStopRequested) return { kind: "cancelled" };
      const stepRoot = activeApplicationRoot() || currentRoot;
      const deterministic = findStepAction(stepRoot) || globalApplicationStepAction();
      if (!deterministic) return null;
      return await chooseApplicationActionWithAi(job, stepRoot) || deterministic;
    }, 6000, 250);
    if (action?.kind === "cancelled") return cancellationResult();
    if (!action) {
      const disabledAction = findStepAction(currentRoot, true);
      const blockers = requiredBlockers(currentRoot);
      const validation = validationMessages(currentRoot);
      const unresolvedQuestions = unresolvedQuestionBlocks(currentRoot);
      const namedIssues = Array.from(new Set([...blockers, ...validation, ...unresolvedQuestions])).slice(0, 5);
      return {
        status: "needs_user_info",
        message: namedIssues.length
          ? `LinkedIn needs an answer for: ${namedIssues.join("; ")}.`
          : disabledAction
            ? `LinkedIn kept the ${disabledAction.kind === "next" ? "Next" : disabledAction.kind === "review" ? "Review" : "Submit"} button disabled after CareerPilot filled the visible fields.`
            : "CareerPilot could not find LinkedIn's Next button in the open Easy Apply form.",
        evidence: {
          portal: "linkedin",
          url: window.location.href,
          companion: "chrome_extension",
          attachedResume,
          filledFields,
          blockers,
          validation,
          unresolvedQuestions,
          diagnostics: easyApplyDiagnostics(),
          actionTrace
        }
      };
    }

    if (action.kind === "submit") {
      const blockers = requiredBlockers(currentRoot);
      if (blockers.length) {
        const validation = validationMessages(currentRoot);
        return {
          status: "needs_user_info",
          message: `LinkedIn needs an answer for: ${Array.from(new Set([...blockers, ...validation])).slice(0, 5).join("; ")}.`,
          evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, blockers, validation, actionTrace }
        };
      }
    }

    actionTrace.push({ step: step + 1, action: action.kind, label: actionText(action.control).slice(0, 120) });
    const result = await clickStepAndVerify(action, currentRoot);
    if (result.transition?.kind === "cancelled") return cancellationResult();
    if (result.transition?.kind === "security") continue;
    if (result.transition?.kind === "closed") continue;
    if (result.transition?.kind === "submitted" || (action.kind === "submit" && (hasSubmittedSignal() || hasAppliedJobSignal()))) {
      careerPilotEasyApplySessionActive = false;
      careerPilotLastApplicationRoot = null;
      return {
        status: "submitted",
        confirmationNumber: `CP-LI-${Date.now()}`,
        message: "CareerPilot submitted the LinkedIn Easy Apply form through the Chrome companion.",
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, actionTrace }
      };
    }
    if (!result.changed) {
      if (result.reason === "validation_blocked" && (result.blockers?.length || result.validation?.length)) {
        const namedIssues = Array.from(new Set([...(result.blockers || []), ...(result.validation || [])])).slice(0, 5);
        return {
          status: "needs_user_info",
          message: `LinkedIn needs an answer for: ${namedIssues.join("; ")}.`,
          evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, blockers: result.blockers || [], validation: result.validation || [], actionTrace }
        };
      }
      return {
        status: "failed",
        message: `CareerPilot clicked ${action.kind === "next" ? "Next" : action.kind === "review" ? "Review" : "Submit"}, but LinkedIn did not advance the form.`,
        evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", attachedResume, filledFields, actionTrace, reason: result.reason, actionDiagnostics: result }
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
  if (careerPilotStopRequested) return cancellationResult();
  if (!linkedinStatus().signedIn) {
    return {
      status: "needs_user_info",
      message: "LinkedIn needs the user to sign in before CareerPilot can continue.",
      evidence: { portal: "linkedin", url: window.location.href, companion: "chrome_extension", handoff: { kind: "portal_login" } }
    };
  }

  const alreadyOpenDialog = activeApplicationRoot();
  if (alreadyOpenDialog || (careerPilotEasyApplySessionActive && careerPilotLastApplicationRoot?.isConnected)) {
    return completeLinkedInEasyApply(job);
  }

  const action = await waitForLinkedInJobAction();
  if (careerPilotStopRequested || action?.kind === "cancelled") return cancellationResult();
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
  if (action?.kind === "dialog_open") return completeLinkedInEasyApply(job);
  if (!action || action.kind !== "apply") {
    return {
      status: "failed",
      message: "CareerPilot opened LinkedIn, but could not find an Apply button on this job page.",
      evidence: {
        portal: "linkedin",
        url: window.location.href,
        companion: "chrome_extension",
        reason: "apply_control_not_found",
        diagnostics: applyButtonDiagnostics(),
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

  const clicked = await clickApplyAndObserve(job, action.control, action.applyKind);
  if (clicked?.status === "linkedin_easy_apply_opened") return completeLinkedInEasyApply(job);
  return clicked;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "LINKEDIN_STATUS") {
    sendResponse(linkedinStatus());
    return undefined;
  }

  if (message?.type === "APPLY_LINKEDIN_JOB") {
    careerPilotStopRequested = false;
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
    careerPilotStopRequested = false;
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

  if (message?.type === "STOP_LINKEDIN_APPLY") {
    careerPilotStopRequested = true;
    careerPilotEasyApplySessionActive = false;
    careerPilotLastApplicationRoot = null;
    sendResponse({ ok: true, stopped: true });
    return undefined;
  }

  return undefined;
});
})();
