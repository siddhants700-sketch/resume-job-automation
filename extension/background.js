const EXTENSION_VERSION = "0.5.40";
const APP_URL_DEFAULT = "https://resumebuild.store";
const LINKEDIN_HOME = "https://www.linkedin.com/feed/";
const STORE_KEY = "careerpilotCompanion";
let activeBatchPromise = null;
let activeBatchController = null;

function cleanAppUrl(value) {
  const text = typeof value === "string" && value ? value : APP_URL_DEFAULT;
  return text.replace(/\/+$/, "");
}

async function getState() {
  const stored = await chrome.storage.local.get(STORE_KEY);
  return stored[STORE_KEY] || {};
}

async function setState(patch) {
  const state = { ...(await getState()), ...patch, updatedAt: new Date().toISOString() };
  await chrome.storage.local.set({ [STORE_KEY]: state });
  return state;
}

function isAbortError(error) {
  return error?.name === "AbortError" || /aborted/i.test(String(error?.message || error || ""));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
  const timeoutController = new AbortController();
  const upstreamSignal = options.signal;
  const abort = () => {
    if (!timeoutController.signal.aborted) timeoutController.abort();
  };
  const timeout = setTimeout(abort, timeoutMs);
  if (upstreamSignal) {
    if (upstreamSignal.aborted) abort();
    else upstreamSignal.addEventListener("abort", abort, { once: true });
  }
  try {
    return await fetch(url, { ...options, signal: timeoutController.signal });
  } finally {
    clearTimeout(timeout);
    if (upstreamSignal) upstreamSignal.removeEventListener("abort", abort);
  }
}

async function focusOrCreate(url, options = {}) {
  const target = url || LINKEDIN_HOME;
  if (options.reuseExact) {
    const targetJobId = linkedinJobId(target);
    const existing = await chrome.tabs.query({ url: ["https://www.linkedin.com/*", "https://*.linkedin.com/*"] });
    const exact = existing
      .filter((tab) => targetJobId && linkedinJobId(tab.url || tab.pendingUrl || "") === targetJobId)
      .sort((left, right) => Number(right.active) - Number(left.active))[0];
    if (exact?.id) {
      await chrome.tabs.update(exact.id, { active: true });
      if (exact.windowId !== undefined) await chrome.windows.update(exact.windowId, { focused: true });
      return exact;
    }
  }
  if (options.reuse === false) return chrome.tabs.create({ url: target, active: true });
  const existing = await chrome.tabs.query({ url: ["https://www.linkedin.com/*"] });
  if (existing.length && existing[0].id) {
    await chrome.tabs.update(existing[0].id, { active: true, url: target });
    if (existing[0].windowId !== undefined) await chrome.windows.update(existing[0].windowId, { focused: true });
    return existing[0];
  }
  return chrome.tabs.create({ url: target, active: true });
}

function linkedinJobId(url) {
  const value = String(url || "");
  return value.match(/currentJobId=(\d{6,})/i)?.[1]
    || value.match(/\/jobs\/view\/(?:[^/?#]*?-)?(\d{6,})(?:[/?#]|$)/i)?.[1]
    || "";
}

function linkedInApplyRoutes(url) {
  const jobId = linkedinJobId(url);
  return jobId ? [
    `https://www.linkedin.com/jobs/view/${jobId}/?openSDUIApplyFlow=true`,
    `https://www.linkedin.com/jobs/view/${jobId}/apply/?openSDUIApplyFlow=true`
  ] : [];
}

function careerPilotTabPatterns(appUrl) {
  const url = cleanAppUrl(appUrl);
  return [
    `${url}/*`,
    "https://resumebuild.store/*",
    "https://www.resumebuild.store/*",
    "http://localhost:3000/*",
    "http://127.0.0.1:3000/*"
  ];
}

async function broadcast(type, payload = {}) {
  const state = await getState();
  const tabs = await chrome.tabs.query({ url: careerPilotTabPatterns(state.appUrl) });
  await Promise.all(
    tabs
      .filter((tab) => tab.id)
      .map((tab) => chrome.tabs.sendMessage(tab.id, { type, payload }).catch(() => null))
  );
}

async function waitForTab(tabId) {
  const current = await chrome.tabs.get(tabId).catch(() => null);
  if (current?.status === "complete") return;
  await new Promise((resolve) => {
    const timeout = setTimeout(resolve, 20000);
    function listener(updatedTabId, changeInfo) {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        clearTimeout(timeout);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}

function isExternalApplyUrl(url) {
  if (!url) return false;
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return !/(^|\.)linkedin\.com$|(^|\.)resumebuild\.store$|localhost$|^127\.0\.0\.1$/.test(hostname);
  } catch {
    return false;
  }
}

function normalizeWorkdayUrl(url) {
  try {
    const parsed = new URL(String(url || ""));
    if (!/(^|\.)myworkdayjobs\.com$/i.test(parsed.hostname)) return parsed.href;
    const parts = parsed.pathname.split("/").filter(Boolean);
    const hasLocale = /^[a-z]{2}(?:-[A-Z]{2})?$/.test(parts[0] || "");
    if (!hasLocale && parts.length >= 2 && parts[1] === "job") {
      parsed.pathname = `/en-US/${parts.join("/")}`;
    }
    return parsed.href;
  } catch {
    return String(url || "");
  }
}

function externalPortalUrl(url) {
  try {
    const parsed = new URL(String(url || ""));
    if (isExternalApplyUrl(parsed.href)) return normalizeWorkdayUrl(parsed.href);
    const hostname = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (!/(^|\.)linkedin\.com$/.test(hostname)) return "";
    const destination = parsed.searchParams.get("url") || parsed.searchParams.get("destination");
    if (!destination) return "";
    const target = new URL(destination);
    return isExternalApplyUrl(target.href) ? normalizeWorkdayUrl(target.href) : "";
  } catch {
    return "";
  }
}

function isEphemeralSuccessFactorsUrl(url) {
  try {
    const parsed = new URL(String(url || ""));
    const hostname = parsed.hostname.replace(/^www\./, "").toLowerCase();
    return /(^|\.)successfactors\.com$/.test(hostname) && parsed.searchParams.has("_s.crb");
  } catch {
    return false;
  }
}

function reusableExternalPortalUrl(url) {
  const target = externalPortalUrl(url);
  return target && !isEphemeralSuccessFactorsUrl(target) ? target : "";
}

function waitForExternalApplicationTab(openerTabId, timeoutMs = 9000) {
  return new Promise((resolve) => {
    const tracked = new Set();
    const cleanup = () => {
      clearTimeout(timeout);
      chrome.tabs.onCreated.removeListener(onCreated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
    const finish = (tab) => {
      if (!tab?.id) return;
      const url = tab.url || tab.pendingUrl || "";
      if (!isExternalApplyUrl(url)) return;
      cleanup();
      resolve(tab);
    };
    const onCreated = (tab) => {
      if (tab.openerTabId !== openerTabId) return;
      tracked.add(tab.id);
      finish(tab);
    };
    const onUpdated = (tabId, changeInfo, tab) => {
      if (!tracked.has(tabId)) return;
      if (changeInfo.url || tab.url) finish(tab);
    };
    const timeout = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);
    chrome.tabs.onCreated.addListener(onCreated);
    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

async function findExternalTabByOpener(openerTabId) {
  const tabs = await chrome.tabs.query({}).catch(() => []);
  return (
    tabs
      .filter((tab) => tab.openerTabId === openerTabId && isExternalApplyUrl(tab.url || tab.pendingUrl || ""))
      .pop() || null
  );
}

async function waitForExternalUrlInTab(tabId, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  let latest = await chrome.tabs.get(tabId).catch(() => null);
  while (Date.now() < deadline) {
    latest = await chrome.tabs.get(tabId).catch(() => latest);
    if (isExternalApplyUrl(latest?.url || latest?.pendingUrl)) return latest;
    await new Promise((resolve) => setTimeout(resolve, 650));
  }
  return latest;
}

async function linkedInFrameIds(tabId) {
  try {
    const frames = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => ({ href: window.location.href })
    });
    return Array.from(new Set(frames.map((frame) => frame.frameId).filter((frameId) => Number.isInteger(frameId))));
  } catch {
    return [0];
  }
}

async function injectLinkedInBridge(tabId) {
  if (!tabId) return false;
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ["linkedin-bridge.js"]
    });
    return true;
  } catch {
    return false;
  }
}

function usefulLinkedInResponse(response) {
  if (!response || typeof response !== "object") return false;
  if (response.open) return true;
  if (["submitted", "failed", "needs_user_info", "continue_external_apply", "apply_click_no_effect", "cancelled"].includes(response.status)) return true;
  return Boolean(response.version || response.signedIn !== undefined);
}

async function messageLinkedInFrames(tabId, message) {
  const frameIds = await linkedInFrameIds(tabId);
  const runId = message?.job?.__careerpilotRunId || "";
  const frameTimeoutMs = message.type === "LINKEDIN_EASY_APPLY_STATE"
    ? 1600
    : ["APPLY_LINKEDIN_JOB", "CONTINUE_LINKEDIN_EASY_APPLY"].includes(message.type)
      ? 120000
      : 45000;
  const sendFrameMessage = (frameId, payload, timeoutMs = frameTimeoutMs) => Promise.race([
    chrome.tabs.sendMessage(tabId, payload, { frameId }).catch(() => null),
    waitForStopOrTimeout(timeoutMs, runId).then((stopped) => stopped ? stoppedResultForJob(message?.job) : null)
  ]);
  const stateResponses = await Promise.all(
    frameIds.map(async (frameId) => ({
      frameId,
      response: await sendFrameMessage(frameId, { type: "LINKEDIN_EASY_APPLY_STATE" }, 1600)
    }))
  );
  const stoppedState = stateResponses.find((item) => item.response?.status === "cancelled");
  if (stoppedState?.response) return stoppedState.response;
  const hasBridgeResponse = stateResponses.some((item) => usefulLinkedInResponse(item.response));
  if (message.type !== "LINKEDIN_EASY_APPLY_STATE" && !hasBridgeResponse) return null;
  const openFrame = stateResponses.find((item) => item.response?.open);
  const targetFrames = openFrame
    ? [openFrame.frameId]
    : message.type === "APPLY_LINKEDIN_JOB"
      ? [0]
      : frameIds;
  const nextMessage = openFrame && message.type === "APPLY_LINKEDIN_JOB"
    ? { ...message, type: "CONTINUE_LINKEDIN_EASY_APPLY" }
    : message;
  const responses = await Promise.all(
    targetFrames.map(async (frameId) => ({
      frameId,
      response: await sendFrameMessage(frameId, nextMessage)
    }))
  );
  const preferred = responses.find((item) => item.response?.status === "submitted")
    || responses.find((item) => item.response?.status === "needs_user_info" && item.response?.evidence?.reason !== "easy_apply_form_lost")
    || responses.find((item) => item.response?.status === "failed" && item.response?.evidence?.reason !== "apply_control_not_found")
    || responses.find((item) => usefulLinkedInResponse(item.response));
  if (message.type === "LINKEDIN_EASY_APPLY_STATE") {
    return openFrame?.response || stateResponses.find((item) => usefulLinkedInResponse(item.response))?.response || null;
  }
  return preferred?.response || null;
}

async function sendTabMessageWithRetry(tabId, message) {
  let lastError = null;
  const runId = message?.job?.__careerpilotRunId || "";
  const maxAttempts = message.type === "LINKEDIN_EASY_APPLY_STATE" ? 5 : 6;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (runId && await isStopRequested(runId)) return stoppedResultForJob(message?.job);
    try {
      const response = await messageLinkedInFrames(tabId, message);
      if (response) return response;
    } catch (error) {
      lastError = error;
    }
    if (attempt === 0 && message.type !== "LINKEDIN_EASY_APPLY_STATE") {
      await injectLinkedInBridge(tabId);
    }
    if (await waitForStopOrTimeout(650, runId)) return stoppedResultForJob(message?.job);
  }
  throw lastError || new Error("Could not reach CareerPilot content script.");
}

async function ensureCurrentLinkedInBridge(tabId) {
  const current = await sendTabMessageWithRetry(tabId, { type: "LINKEDIN_EASY_APPLY_STATE" }).catch(() => null);
  if (current?.version === EXTENSION_VERSION) return { reloaded: false, diagnostics: current };

  await injectLinkedInBridge(tabId);
  await new Promise((resolve) => setTimeout(resolve, 400));
  const injected = await sendTabMessageWithRetry(tabId, { type: "LINKEDIN_EASY_APPLY_STATE" }).catch(() => null);
  if (injected?.version === EXTENSION_VERSION) return { reloaded: false, injected: true, diagnostics: injected };

  // Chrome does not replace content scripts inside tabs that were already open
  // when an unpacked extension was updated. Reload once so every batch uses the
  // bridge packaged with this service worker.
  await chrome.tabs.reload(tabId).catch(() => null);
  await waitForTab(tabId);
  await new Promise((resolve) => setTimeout(resolve, 900));
  await injectLinkedInBridge(tabId);
  const diagnostics = await sendTabMessageWithRetry(tabId, { type: "LINKEDIN_EASY_APPLY_STATE" }).catch(() => null);
  return { reloaded: true, diagnostics };
}

async function verifyLinkedInAppliedHistory(job) {
  const jobId = linkedinJobId(job.url);
  if (!jobId) return null;

  const appliedUrl = "https://www.linkedin.com/my-items/saved-jobs/?cardType=APPLIED";
  const existingTabs = await chrome.tabs.query({ url: ["https://www.linkedin.com/my-items/saved-jobs/*"] }).catch(() => []);
  let tab = existingTabs.find((candidate) => candidate.id && /cardType=APPLIED/i.test(candidate.url || candidate.pendingUrl || "")) || null;
  const createdForVerification = !tab?.id;

  try {
    if (!tab?.id) tab = await chrome.tabs.create({ url: appliedUrl, active: false });
    if (!tab?.id) return null;
    await waitForTab(tab.id);
    await new Promise((resolve) => setTimeout(resolve, 1200));

    const [execution] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (targetJobId, targetTitle, targetCompany) => {
        const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
        const normalizedTitle = clean(targetTitle).toLowerCase();
        const normalizedCompany = clean(targetCompany).toLowerCase();
        const links = Array.from(document.querySelectorAll("a[href*='/jobs/view/']"));

        for (const link of links) {
          if (!String(link.href || "").includes(targetJobId)) continue;
          const container = link.closest("li, article, [data-view-name], .artdeco-card") || link.parentElement;
          const proofText = clean(container?.innerText || link.innerText || "");
          const normalizedProof = proofText.toLowerCase();
          const titleMatches = !normalizedTitle || normalizedProof.includes(normalizedTitle);
          const companyMatches = !normalizedCompany || normalizedProof.includes(normalizedCompany);
          if (/\bapplied\b/i.test(proofText) && titleMatches && companyMatches) {
            return { applied: true, jobId: targetJobId, proofText: proofText.slice(0, 500), href: link.href };
          }
        }
        return { applied: false, jobId: targetJobId };
      },
      args: [jobId, job.title || "", job.company || ""]
    });
    return execution?.result?.applied ? execution.result : null;
  } catch (error) {
    console.warn("CareerPilot LinkedIn applied-history verification failed", error);
    return null;
  } finally {
    if (createdForVerification && tab?.id) await chrome.tabs.remove(tab.id).catch(() => null);
  }
}

async function reconcileLinkedInAppliedJobs() {
  const state = await getState();
  if (!state.token || state.active) return { checked: 0, repaired: 0 };
  const appUrl = cleanAppUrl(state.appUrl);
  const response = await fetch(`${appUrl}/api/autopilot/companion/reconcile`, {
    credentials: "include",
    headers: { Authorization: `Bearer ${state.token}` }
  }).catch(() => null);
  if (!response?.ok) return { checked: 0, repaired: 0 };
  const data = await response.json().catch(() => ({}));
  const jobs = Array.isArray(data.jobs) ? data.jobs.slice(0, 20) : [];
  let repaired = 0;

  for (const job of jobs) {
    const proof = await verifyLinkedInAppliedHistory(job);
    if (!proof) continue;
    await callback(data.callbackUrl, state.token, {
      runId: `reconcile-${Date.now()}`,
      applicationId: job.applicationId,
      status: "submitted",
      message: "CareerPilot verified this submission in LinkedIn's Applied jobs history.",
      confirmationNumber: `CP-LI-HISTORY-${Date.now()}`,
      evidence: {
        portal: "linkedin",
        url: job.url,
        companion: "chrome_extension",
        verification: "linkedin_applied_history",
        appliedProof: proof
      }
    }).catch(() => null);
    repaired += 1;
  }

  return { checked: jobs.length, repaired };
}

async function waitForLinkedInEasyApplyForm(tabId, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let latest = null;
  while (Date.now() < deadline) {
    latest = await sendTabMessageWithRetry(tabId, { type: "LINKEDIN_EASY_APPLY_STATE" }).catch(() => latest);
    if (latest?.open) return latest;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return latest?.open ? latest : null;
}

async function tryOfficialLinkedInApplyRoutes(tab, job) {
  if (!tab?.id) return null;
  const routes = linkedInApplyRoutes(job.url);
  for (const route of routes) {
    const externalTabPromise = waitForExternalApplicationTab(tab.id, 12000);
    await chrome.tabs.update(tab.id, { active: true, url: route });
    await waitForTab(tab.id);
    await new Promise((resolve) => setTimeout(resolve, 1200));

    const currentTab = await chrome.tabs.get(tab.id).catch(() => null);
    if (isExternalApplyUrl(currentTab?.url || currentTab?.pendingUrl)) {
      return applyExternalPortal(currentTab, job, currentTab.url || currentTab.pendingUrl || "");
    }

    const earlyExternalTab = (await Promise.race([
      externalTabPromise,
      new Promise((resolve) => setTimeout(() => resolve(null), 1200))
    ])) || (await findExternalTabByOpener(tab.id));
    if (earlyExternalTab?.id) return applyExternalPortal(earlyExternalTab, job, earlyExternalTab.url || earlyExternalTab.pendingUrl || "");

    await ensureCurrentLinkedInBridge(tab.id).catch(() => null);
    const opened = await waitForLinkedInEasyApplyForm(tab.id, 12000);
    if (opened?.open) {
      const routedResult = await sendTabMessageWithRetry(tab.id, { type: "CONTINUE_LINKEDIN_EASY_APPLY", job }).catch(() => null);
      if (routedResult?.status && routedResult.status !== "linkedin_easy_apply_not_found") return routedResult;
    }

    const externalTab = (await externalTabPromise) || (await findExternalTabByOpener(tab.id));
    if (externalTab?.id) return applyExternalPortal(externalTab, job, externalTab.url || externalTab.pendingUrl || "");

    const clickedResult = await sendTabMessageWithRetry(tab.id, { type: "APPLY_LINKEDIN_JOB", job }).catch(() => null);
    if (clickedResult?.status && clickedResult.evidence?.reason !== "apply_control_not_found") return clickedResult;
  }
  return null;
}

async function findOpenLinkedInApplicationTab(preferredTabId, jobUrl, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  const targetJobId = linkedinJobId(jobUrl);
  let latestDiagnostics = [];
  while (Date.now() < deadline) {
    const tabs = await chrome.tabs.query({ url: ["https://www.linkedin.com/*", "https://*.linkedin.com/*"] }).catch(() => []);
    const candidates = tabs
      .filter((tab) => tab.id && (!targetJobId || linkedinJobId(tab.url || tab.pendingUrl || "") === targetJobId))
      .sort((left, right) => Number(right.id === preferredTabId) - Number(left.id === preferredTabId) || Number(right.active) - Number(left.active));
    const states = await Promise.all(candidates.map(async (tab) => ({
      tab,
      state: await sendTabMessageWithRetry(tab.id, { type: "LINKEDIN_EASY_APPLY_STATE" }).catch(() => null)
    })));
    latestDiagnostics = states.map(({ tab, state }) => ({
      tabId: tab.id,
      active: Boolean(tab.active),
      url: tab.url || tab.pendingUrl || "",
      open: Boolean(state?.open),
      action: state?.action || "",
      bridgeVersion: state?.version || "unknown"
    }));
    const open = states.find(({ state }) => state?.open);
    if (open?.tab?.id) return { ...open, diagnostics: latestDiagnostics };
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return { tab: null, state: null, diagnostics: latestDiagnostics };
}

async function callback(callbackUrl, token, body) {
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(callbackUrl, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });
      if (response.ok) return;
      const text = await response.text().catch(() => "");
      lastError = new Error(text || "CareerPilot callback failed.");
      if (response.status >= 400 && response.status < 500) throw lastError;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200 * (attempt + 1)));
  }
  throw lastError || new Error("CareerPilot callback failed.");
}

// Asks the CareerPilot server to pick the best answers for form fields the
// page-side heuristics could not confidently fill (dropdowns, screening
// questions). The server uses the user's profile and AI when configured, with
// a deterministic fallback, so this always returns quickly.
async function resolveAnswers(payload = {}) {
  try {
    const state = await getState();
    const appUrl = cleanAppUrl(state.appUrl);
    const token = state.token;
    if (!token) return { answers: {} };
    const questions = Array.isArray(payload.questions) ? payload.questions.slice(0, 25) : [];
    if (!questions.length) return { answers: {} };

    const response = await fetch(`${appUrl}/api/autopilot/companion/answer`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ job: payload.job || {}, questions })
    });
    if (!response.ok) return { answers: {} };
    const data = await response.json().catch(() => ({}));
    return { answers: data.answers && typeof data.answers === "object" ? data.answers : {}, source: data.source };
  } catch (error) {
    console.warn("CareerPilot answer resolution failed", error);
    return { answers: {} };
  }
}

async function resolvePortalAccount(payload = {}) {
  try {
    const state = await getState();
    const appUrl = cleanAppUrl(state.appUrl);
    const token = state.token;
    if (!token) return { available: false, reason: "CareerPilot companion is not connected." };
    const response = await fetch(`${appUrl}/api/autopilot/companion/portal-account`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        portal: payload.portal || "",
        company: payload.company || "",
        scope: payload.scope || "",
        forceScoped: payload.forceScoped === true,
        aliasStyle: payload.aliasStyle === "dot" ? "dot" : "plus"
      })
    });
    if (!response.ok) return { available: false, reason: "CareerPilot could not prepare an alternate portal login." };
    return response.json().catch(() => ({ available: false }));
  } catch (error) {
    console.warn("CareerPilot portal account resolution failed", error);
    return { available: false, reason: "CareerPilot could not prepare an alternate portal login." };
  }
}

const reportableStatuses = new Set(["submitted", "failed", "needs_user_info"]);

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

async function hydrateResumePdf(job, appUrl, signal) {
  if (!job.resume || job.resume.pdfBase64 || !job.resume.downloadPath) return;
  try {
    const response = await fetchWithTimeout(`${appUrl}${job.resume.downloadPath}`, { credentials: "include", signal }, 12000);
    if (!response.ok) return;
    job.resume.pdfBase64 = arrayBufferToBase64(await response.arrayBuffer());
  } catch (error) {
    console.warn("CareerPilot resume download failed", error);
  }
}

// Normalizes regional-host and search-page LinkedIn urls (sg.linkedin.com,
// /jobs/search?currentJobId=...) to the canonical job view page the content
// script and apply detection are built for.
function canonicalLinkedInJobUrl(url) {
  const value = String(url || "");
  if (!/linkedin\.com\//i.test(value)) return value;
  const match = value.match(/currentJobId=(\d{6,})/i) || value.match(/\/jobs\/view\/(?:[^/?#]*?-)?(\d{6,})(?:[/?#]|$)/i);
  return match ? `https://www.linkedin.com/jobs/view/${match[1]}/` : value;
}

function jobDestinationMessage(job) {
  const isLinkedIn = Boolean(job.url && job.url.includes("linkedin.com/jobs/"));
  const hasDirectPortal = Boolean(reusableExternalPortalUrl(job.externalApplyUrl || "")) && job.method !== "easy_apply";
  const where = hasDirectPortal || !isLinkedIn ? "the employer site" : "LinkedIn";
  return `Opening ${where} for ${job.title || "the selected job"}${job.company ? ` at ${job.company}` : ""}.`;
}

function normalizeJobResult(result, job) {
  if (result && reportableStatuses.has(result.status)) return result;
  return {
    status: "needs_user_info",
    message: result?.message || "CareerPilot could not finish this job automatically, so it paused for your review.",
    evidence: result?.evidence || { companion: "chrome_extension", url: job.url }
  };
}

function progressPayload({ runId, total, completed, submitted, needsInfo, failed, status, message }) {
  const percent = total ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  return {
    progress: {
      total,
      completed,
      submitted,
      needsInfo,
      failed,
      percent,
      status,
      message,
      runId
    }
  };
}

async function isStopRequested(runId) {
  const state = await getState();
  const requestedRunId = state.stopRequestedRunId || "";
  return requestedRunId === "any" || (Boolean(runId) && requestedRunId === runId);
}

async function isJobExcluded(jobId) {
  if (!jobId) return false;
  const state = await getState();
  return Array.isArray(state.excludedJobIds) && state.excludedJobIds.includes(jobId);
}

function stoppedResultForJob(job, url = "") {
  return {
    status: "cancelled",
    message: "Batch stopped before CareerPilot submitted this application.",
    evidence: { portal: "linkedin", url: url || job?.url || "", companion: "chrome_extension", stopped: true }
  };
}

async function waitForStopOrTimeout(timeoutMs, runId = "") {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (runId && await isStopRequested(runId)) return true;
    await new Promise((resolve) => setTimeout(resolve, Math.min(350, Math.max(0, deadline - Date.now()))));
  }
  return Boolean(runId && await isStopRequested(runId));
}

async function stopActiveLinkedInApply(tabId) {
  if (!tabId) return;
  await chrome.tabs.sendMessage(tabId, { type: "STOP_LINKEDIN_APPLY" }).catch(() => null);
}

async function broadcastStopped(runId, counts = {}) {
  const state = await getState();
  const total = Number.isFinite(counts.total) ? counts.total : Number(state.currentTotal || 0);
  const completed = Number.isFinite(counts.completed) ? counts.completed : Number(state.currentCompleted || 0);
  const submitted = Number.isFinite(counts.submitted) ? counts.submitted : Number(state.currentSubmitted || 0);
  const needsInfo = Number.isFinite(counts.needsInfo) ? counts.needsInfo : Number(state.currentNeedsInfo || 0);
  const failed = Number.isFinite(counts.failed) ? counts.failed : Number(state.currentFailed || 0);
  const targetRunId = runId || state.currentRunId || state.lastRunId || `chrome-${Date.now()}`;

  await setState({
    active: false,
    currentRunId: "",
    currentJobId: "",
    currentTabId: null,
    lastRunId: targetRunId,
    stopRequestedRunId: "",
    excludedJobIds: [],
    currentTotal: total,
    currentCompleted: completed,
    currentSubmitted: submitted,
    currentNeedsInfo: needsInfo,
    currentFailed: failed
  });
  await broadcast("CAREERPILOT_BATCH_PROGRESS", progressPayload({
    runId: targetRunId,
    total,
    completed,
    submitted,
    needsInfo,
    failed,
    status: "stopped",
    message: "Batch stopped. CareerPilot will not start another job from this run."
  }));
  return { ok: true, stopped: true, runId: targetRunId };
}

async function requestStopBatch(runId) {
  activeBatchController?.abort();
  const state = await getState();
  const targetRunId = runId || state.currentRunId || state.lastRunId || "";
  const nextState = await setState({
    active: false,
    stopRequestedRunId: targetRunId || "any",
    stopRequestedAt: new Date().toISOString()
  });
  await stopActiveLinkedInApply(state.currentTabId);
  const total = Number(nextState.currentTotal || 0);
  const completed = Number(nextState.currentCompleted || 0);
  const submitted = Number(nextState.currentSubmitted || 0);
  const needsInfo = Number(nextState.currentNeedsInfo || 0);
  const failed = Number(nextState.currentFailed || 0);
  await broadcast("CAREERPILOT_BATCH_PROGRESS", progressPayload({
    runId: targetRunId || `chrome-${Date.now()}`,
    total,
    completed,
    submitted,
    needsInfo,
    failed,
    status: "stopped",
    message: "Batch stopped. CareerPilot will not start another job from this run."
  }));
  return { ok: true, stopped: true, runId: targetRunId };
}

async function removeQueuedJob(jobId) {
  if (!jobId) return { ok: false, error: "Missing job id." };
  const state = await getState();
  const excludedJobIds = Array.from(new Set([...(Array.isArray(state.excludedJobIds) ? state.excludedJobIds : []), jobId]));
  await setState({ excludedJobIds });
  if (state.currentJobId === jobId) await stopActiveLinkedInApply(state.currentTabId);
  return { ok: true, removed: true, jobId };
}

function batchMessageForResult(result, completed, total) {
  if (completed < total) return "CareerPilot is continuing the approved queue.";
  if (result?.status === "submitted") return result.message || "Chrome companion finished this approved queue.";
  if (result?.status === "needs_user_info") return result.message || "Chrome companion needs user input for this job.";
  if (result?.status === "failed") return result.message || "Chrome companion could not complete this job.";
  return "Chrome companion finished this approved queue.";
}

function inspectPortalFrame() {
  const clean = (text) => String(text || "").replace(/\s+/g, " ").trim();
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
  };
  const fields = Array.from(document.querySelectorAll("input:not([type='hidden']), textarea, select"))
    .filter(visible);
  const controls = Array.from(document.querySelectorAll("button, a[href], [role='button'], input[type='button'], input[type='submit']"))
    .filter(visible)
    .map((element) => clean(element.innerText || element.value || element.getAttribute("aria-label") || element.getAttribute("title")))
    .filter(Boolean)
    .slice(0, 24);
  const text = clean(document.body?.innerText || "");
  const actionControls = controls.filter((label) => /apply|submit|next|continue|review|create account|register|sign in|log in|upload/i.test(label));
  const applicationText = /apply|application|candidate|resume|curriculum vitae|career opportunities|sign in|create account/i.test(text);
  const score = fields.length * 4 + actionControls.length * 6 + (applicationText ? 8 : 0);
  return {
    url: window.location.href.slice(0, 500),
    title: document.title.slice(0, 160),
    heading: clean(document.querySelector("h1, h2")?.innerText || "").slice(0, 200),
    text: text.slice(0, 1000),
    fieldCount: fields.length,
    controls,
    score
  };
}

async function inspectPortalFrames(tabId) {
  const probes = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: inspectPortalFrame
  }).catch(() => []);
  return probes
    .map((item) => ({ frameId: item.frameId, ...(item.result || {}) }))
    .filter((item) => item.url || item.title || item.fieldCount)
    .sort((left, right) => (right.score || 0) - (left.score || 0))
    .slice(0, 8);
}

async function runGenericPortalApply(job) {
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clean = (text) => String(text || "").replace(/\s+/g, " ").trim();
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
  };
  const pageText = () => clean(document.body?.innerText || "");
  const portal = window.location.hostname.replace(/^www\./, "");
  const successFactorsPortal = /(^|\.)successfactors\.com$/i.test(portal);
  const isSuccessFactorsApplicationPage = () => successFactorsPortal && (
    /portalcareer/i.test(window.location.pathname)
    || /career opportunities:\s*apply|apply for|my documents|profile information/i.test(pageText())
  );
  const portalSecurityGate = () => {
    const text = pageText();
    const captchaText = clean(text.replace(/\bprotected by\s+recaptcha\b/gi, ""));
    const captchaElements = Array.from(document.querySelectorAll([
      "iframe[src*='captcha' i]",
      "iframe[src*='recaptcha' i]",
      "iframe[src*='hcaptcha' i]",
      "[data-sitekey]",
      ".cf-turnstile",
      ".g-recaptcha",
      ".h-captcha",
      "[class*='captcha' i]",
      "[id*='captcha' i]"
    ].join(","))).filter(visible);
    const visibleCaptchaElement = captchaElements.some((element) => {
      const rect = element.getBoundingClientRect();
      const descriptor = clean([
        element.tagName,
        element.id,
        element.className,
        element.getAttribute("title"),
        element.getAttribute("aria-label"),
        element.getAttribute("src"),
        element.innerText || element.textContent
      ].filter(Boolean).join(" ")).toLowerCase();
      const passiveBadge = /protected by recaptcha|privacy\s*-\s*terms|grecaptcha-badge|recaptcha badge/i.test(descriptor);
      if (passiveBadge && rect.height < 90) return false;
      if (/footer|notice|legal|privacy/i.test(descriptor) && !/not a robot|challenge|verify|complete/i.test(descriptor)) return false;
      return /(captcha|recaptcha|hcaptcha|turnstile|arkose|challenge)/i.test(descriptor)
        && (rect.height >= 40 || /not a robot|challenge|verify|complete/i.test(descriptor));
    });
    const activeCaptchaText = /captcha|i'm not a robot|select all|security challenge|unusual traffic|hcaptcha|recaptcha|turnstile/i.test(captchaText)
      && /complete|solve|verify|challenge|not a robot|select all|unusual traffic|security check/i.test(captchaText);
    if (visibleCaptchaElement || activeCaptchaText) {
      return {
        kind: "captcha",
        reason: "captcha_required",
        message: "The employer portal is showing a CAPTCHA or security challenge. Complete it in the opened tab, then rerun or resume this job.",
        handoffReason: "Complete the CAPTCHA or security challenge in the opened employer tab."
      };
    }
    if (/verification code|one-time password|\botp\b|verify your identity|verify your email|check your email|authenticator/i.test(text)) {
      return {
        kind: "verification",
        reason: "portal_verification_required",
        message: "The employer portal is asking for a verification code. Complete it in the opened tab, then rerun or resume this job.",
        handoffReason: "Enter the verification code requested by the employer portal."
      };
    }
    if (/\bsingle[-\s]?sign[-\s]?on\b|\bsso\b|identity provider|saml|openid/i.test(text)) {
      return {
        kind: "sso",
        reason: "sso_required",
        message: "The employer portal requires an SSO or identity-provider sign-in. Complete it in the opened tab, then rerun or resume this job.",
        handoffReason: "Complete the SSO or identity-provider sign-in in the opened employer tab."
      };
    }
    if (/security check|verify your account|verify that you are human/i.test(text)) {
      return {
        kind: "security_check",
        reason: "portal_security_gate",
        message: "The employer portal is showing a security check. Complete it in the opened tab, then rerun or resume this job.",
        handoffReason: "Complete the security check in the opened employer tab."
      };
    }
    return null;
  };
  const hasSecurityBlock = () => Boolean(portalSecurityGate());
  const portalIdentityBlocker = () => {
    const text = pageText();
    if (/singpass/i.test(text)) return "Singpass identity sign-in is required.";
    if (/are you a current .*employee|current .*employee/i.test(text) && /sign[- ]?in|login|identity/i.test(text)) {
      return "The portal needs you to answer the current-employee or identity sign-in prompt.";
    }
    if (/identity provider|government digital identity|national digital identity|saml|openid/i.test(text)) {
      return "The portal requires an identity-provider sign-in step.";
    }
    return "";
  };
  const hasSubmittedSignal = () => /thank you for (?:applying|your application)|application (?:has been |was |successfully )?(?:submitted|received|sent)|received your application|your application has been sent|you (?:have )?applied|already applied/i.test(pageText());
  const hasClosedApplicationSignal = () => /no longer accepting|not accepting applications|applications are closed|posting has expired|job is no longer available|position has been filled|application deadline has passed|job posting is closed|this job has expired/i.test(pageText());
  const hasLoginFailure = () => /incorrect (?:email|username|password)|invalid (?:email|username|password|credentials)|password.*(?:incorrect|invalid)|unable to sign in|login failed|sign-in failed|we could not sign you in/i.test(pageText());
  const hasValidationError = () => {
    const errorText = clean(Array.from(document.querySelectorAll("[role='alert'], [aria-invalid='true'], .error, .field-error, .form-error, .validation-error"))
      .filter(visible)
      .map((element) => element.innerText || element.getAttribute("aria-label"))
      .join(" "));
    if (errorText) return /can't be blank|cannot be blank|must be filled|please fill|please complete|please correct|is required|invalid|missing/i.test(errorText);
    return /please correct (?:the )?(?:following )?errors|there (?:is|are) .*error|this field is required|missing required/i.test(pageText());
  };
  const sensitive = /sponsor|authorization|authorized|visa|citizen|citizenship|disability|veteran|gender|race|ethnic|legal|terms|privacy|background check|criminal|conflict.? of interest|relatives?|related to/i;
  const guardedDecision = /sponsor|sponsorship|authorization|authorized|visa|work permit|right to work|citizen|citizenship|disability|veteran|gender|race|ethnic|background check|criminal|conviction|conflict.? of interest|relatives?|related to/i;
  const safeConsent = /privacy notice|privacy policy|terms and conditions|collection.*use.*disclosure|data protection|personal data|agree|acknowledge|consent|accept/i;
  const sharedPortalPassword =
    (typeof job.portalAccountPassword === "string" && job.portalAccountPassword) ||
    (job.portalCredentials && typeof job.portalCredentials.password === "string" && job.portalCredentials.password) ||
    "";
  const generatedPassword = sharedPortalPassword || (() => {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const suffix = Array.from(bytes).map((value) => value.toString(16).padStart(2, "0")).join("");
    const company = clean(job.company || portal).replace(/[^a-z0-9]/gi, "").slice(0, 10) || "Career";
    return `CP!${company}${suffix}a9`;
  })();
  function sessionGet(key) {
    try {
      return window.sessionStorage?.getItem(key) || window.__careerpilotPortalSession?.[key] || "";
    } catch {
      return window.__careerpilotPortalSession?.[key] || "";
    }
  }
  function sessionSet(key, value) {
    window.__careerpilotPortalSession = { ...(window.__careerpilotPortalSession || {}), [key]: value };
    try {
      window.sessionStorage?.setItem(key, value);
    } catch {
      // Some embedded or sandboxed portal documents deny storage access.
    }
  }
  function storedAlternateCredentials() {
    try {
      const value = JSON.parse(sessionGet("careerpilot:portal:alternate") || "null");
      return value && typeof value.email === "string" && typeof value.password === "string" ? value : null;
    } catch {
      return null;
    }
  }
  const successFactorsSessionMode = () => sessionGet("careerpilot:successfactors:mode");
  const isAlternateMode = () => /^alternate_/.test(successFactorsSessionMode());
  const isLoginMode = () => /(?:^|_)login$/.test(successFactorsSessionMode());
  const portalAccountScope = () => {
    const url = new URL(window.location.href);
    const stableParameters = ["company", "companyId", "tenant", "site", "careerSite"]
      .map((name) => `${name}=${clean(url.searchParams.get(name) || "")}`)
      .filter((value) => !value.endsWith("="));
    const country = clean(job.applicant?.country || job.location || "").toLowerCase();
    return [portal, ...stableParameters, country].filter(Boolean).join("|").slice(0, 240);
  };
  const shouldUseAlternateCredentials = () => isAlternateMode()
    || (sessionGet("careerpilot:portal:saved-registration-retry") === "true" && isSuccessFactorsCreatePage());
  const activePortalEmail = () => shouldUseAlternateCredentials()
    ? storedAlternateCredentials()?.email || job.applicant?.email || ""
    : job.applicant?.email || "";
  const activePortalPassword = () => shouldUseAlternateCredentials()
    ? storedAlternateCredentials()?.password || generatedPassword
    : generatedPassword;
  const passwordNote = () => isAlternateMode()
    ? "Used the CareerPilot portal alias password emailed to you."
    : sharedPortalPassword
      ? "Used your CareerPilot portal password (sent to your email)."
      : "Generated by CareerPilot for this portal account.";
  const currentQuery = () => new URL(window.location.href).searchParams;
  const successFactorsMode = () => clean(document.querySelector("h1")?.innerText || "").toLowerCase();
  const isSuccessFactorsCreatePage = () => {
    const mode = successFactorsMode();
    return successFactorsPortal && (/create an account/.test(mode) || (currentQuery().get("login_ns") === "register" && !/sign in/.test(mode)));
  };
  const isSuccessFactorsSignInPage = () => successFactorsPortal && !isSuccessFactorsCreatePage() && (/sign in/.test(successFactorsMode()) || currentQuery().get("loginFlowRequired") === "true");
  const visiblePasswordInputs = () => Array.from(document.querySelectorAll("input[type='password'], input[name*='password' i], input[id*='password' i]")).filter(visible);
  const hasVisiblePasswordInput = () => visiblePasswordInputs().length > 0;
  const hasAccountCreationForm = () => {
    const passwordInputs = visiblePasswordInputs();
    return passwordInputs.length >= 2
      || passwordInputs.some((input) => /new-password/i.test(input.getAttribute("autocomplete") || ""))
      || /verify new password|confirm password|repeat password|re-enter password/i.test(pageText());
  };
  const isAccountCreationPage = () => {
    if (isSuccessFactorsCreatePage()) return true;
    if (hasAccountCreationForm()) return true;
    const heading = clean(document.querySelector("h1, h2")?.innerText || "");
    if (/create (?:an? )?account|register|sign up|new account/i.test(heading) && !/sign in|log in|login/i.test(heading)) return true;
    return /set password|choose a password|confirm password/i.test(pageText()) && hasVisiblePasswordInput();
  };

  function controlText(control) {
    const labelledBy = control.getAttribute("aria-labelledby");
    return clean(
      control.innerText
      || control.value
      || control.getAttribute("aria-label")
      || control.getAttribute("title")
      || (labelledBy ? labelledBy.split(/\s+/).map((part) => document.getElementById(part)?.innerText).join(" ") : "")
      || control.textContent
      || control.getAttribute("data-automation-id")
    );
  }

  function findControl(pattern) {
    return Array.from(document.querySelectorAll("button, a[href], [role='button'], input[type='button'], input[type='submit']"))
      .filter(visible)
      .find((control) => pattern.test(controlText(control)) && !control.disabled);
  }

  function findControls(pattern) {
    return Array.from(document.querySelectorAll("button, a[href], [role='button'], input[type='button'], input[type='submit']"))
      .filter(visible)
      .filter((control) => pattern.test(controlText(control)) && !control.disabled);
  }

  async function acceptCookiePrompts() {
    const controls = findControls(/^(accept all(?: cookies)?|accept(?: cookies)?|agree|allow all|save cookie settings)$/i)
      .filter((control) => {
        const label = controlText(control);
        const container = control.closest("[role='dialog'], .modal, .cookie, .cookies, .cookie-banner, .privacy, .consent, .cmp, .ot-sdk-container")
          || control.parentElement;
        const text = clean(container?.innerText || container?.textContent || label);
        return /cookie|cookies|tracking|strictly necessary|performance cookies|functional cookies|targeting cookies|privacy and cookies/i.test(text)
          && !/application.*privacy|candidate privacy|data privacy statement|terms and conditions/i.test(text);
      });
    for (const control of controls.slice(0, 2)) {
      activateControl(control);
      await delay(500);
    }
    return controls.length > 0;
  }

  async function dismissNonApplicationPrompts() {
    await acceptCookiePrompts();
    const prompts = findControls(/^later$|^not now$|^maybe later$|^dismiss$|^close$/i)
      .filter((control) => {
        const label = controlText(control);
        const container = control.closest("[role='dialog'], .modal, .toast, .notification, .snackbar, .alert, .bx--modal, .bx--toast-notification, .swal2-container")
          || control.parentElement;
        const text = clean(container?.innerText || container?.textContent || label);
        if (/application|apply|candidate|question|resume|upload|sign in|log in|login/i.test(text) && !/update|new version|refresh|cookie|notice/i.test(text)) return false;
        return /later|not now|maybe later/i.test(label)
          || /update now|new version|refresh required|cookie notice|cookies policy/i.test(text);
      });
    for (const prompt of prompts.slice(0, 3)) {
      activateControl(prompt);
      await delay(400);
    }
  }

  function findApplicationEntryControl(includeGenericApply = false) {
    const controls = findControls(includeGenericApply
      ? /apply manually|start application|continue application|apply to (?:this )?position|apply now|^apply$|from device|upload (?:cv|resume)|submit your resume/i
      : /apply manually|start application|continue application/i)
      .filter((control) => !/submit/i.test(controlText(control)));
    return (
      controls.find((control) => /apply manually/i.test(controlText(control))) ||
      controls.find((control) => /start application|continue application/i.test(controlText(control))) ||
      controls.find((control) => /from device|upload (?:cv|resume)|submit your resume/i.test(controlText(control))) ||
      controls.find((control) => /^apply to (?:this )?position$|^apply now\b|^apply$/i.test(controlText(control))) ||
      null
    );
  }

  function activateControl(control) {
    if (!control) return false;
    const label = controlText(control);
    const hrefAttr = control instanceof HTMLAnchorElement ? control.getAttribute("href") || "" : "";
    const href = control instanceof HTMLAnchorElement ? control.href : "";
    const buttonLikeAnchor = control instanceof HTMLAnchorElement && (
      !hrefAttr
      || hrefAttr === "#"
    );
    const applicationEntryAnchor = control instanceof HTMLAnchorElement
      && /apply manually|start application|continue application|apply to (?:this )?position|apply now|^apply$|from device|upload (?:cv|resume)|submit your resume/i.test(label);
    if (href && !buttonLikeAnchor && !applicationEntryAnchor && !/^javascript:/i.test(href)) {
      window.location.assign(href);
      return true;
    }
    control.click();
    return true;
  }

  async function activateApplicationEntryControl(control, waitMs = 1600) {
    if (!control) return false;
    const href = control instanceof HTMLAnchorElement ? control.href : "";
    const beforeSignature = portalStepSignature();
    const beforeUrl = window.location.href;
    activateControl(control);
    await delay(waitMs);
    if (
      href &&
      href !== beforeUrl &&
      portalStepSignature() === beforeSignature
    ) {
      window.location.assign(href);
      await delay(waitMs);
    }
    return true;
  }

  function fieldLabel(input) {
    const id = input.id;
    const labelledBy = input.getAttribute("aria-labelledby");
    const direct = clean([
      input.getAttribute("aria-label"),
      input.getAttribute("placeholder"),
      input.name,
      id,
      id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.innerText : "",
      labelledBy ? labelledBy.split(/\s+/).map((part) => document.getElementById(part)?.innerText).join(" ") : "",
      input.closest("label")?.innerText,
      input.previousElementSibling?.tagName === "LABEL" ? input.previousElementSibling.innerText : ""
    ].filter(Boolean).join(" "));
    if (direct) return direct.toLowerCase();
    return clean(
      input.closest("[data-automation-id], .form-field, .field, .application-question, .jobs-easy-apply-form-section__grouping")?.innerText
    ).toLowerCase();
  }

  function isBotTrapField(field) {
    const label = fieldLabel(field);
    const meta = clean([
      label,
      field.id,
      field.name,
      field.getAttribute("autocomplete"),
      field.getAttribute("aria-label"),
      field.getAttribute("placeholder"),
      field.closest("label")?.innerText,
      field.closest(".form-field, .field, [data-automation-id]")?.innerText
    ].filter(Boolean).join(" ")).toLowerCase();
    return /robots? only|do not enter|do not fill|leave (?:this )?(?:field )?blank|if you'?re human|if you are human|honeypot|bot trap|spam prevention/i.test(meta);
  }

  function portalAgentSnapshot() {
    const controls = Array.from(document.querySelectorAll("button, a[href], [role='button'], input[type='button'], input[type='submit']"))
      .filter(visible)
      .map((control) => controlText(control))
      .filter(Boolean)
      .slice(0, 24);
    const fields = Array.from(document.querySelectorAll("input:not([type='hidden']), textarea, select"))
      .filter(visible)
      .filter((field) => !isBotTrapField(field))
      .map((field) => {
        const tag = field.tagName.toLowerCase();
        const type = (field.getAttribute("type") || tag).toLowerCase();
        const value = tag === "select" ? clean(field.selectedOptions?.[0]?.textContent || field.value) : clean(field.value);
        const required = field.required || field.getAttribute("aria-required") === "true" || /\*/.test(fieldLabel(field));
        return {
          label: fieldLabel(field).slice(0, 120),
          type,
          required,
          filled: Boolean(value && !/select|choose|no selection/i.test(value)),
          options: tag === "select" ? Array.from(field.options).map((option) => clean(option.textContent || option.value)).filter(Boolean).slice(0, 12) : undefined
        };
      })
      .slice(0, 36);
    return {
      url: window.location.href.slice(0, 240),
      title: document.title.slice(0, 120),
      heading: clean(document.querySelector("h1, h2")?.innerText || "").slice(0, 160),
      text: pageText().slice(0, 1400),
      controls,
      fields
    };
  }

  function portalStepSignature() {
    const fields = Array.from(document.querySelectorAll("input:not([type='hidden']), textarea, select"))
      .filter(visible)
      .filter((field) => !isBotTrapField(field))
      .map((field) => {
        const tag = field.tagName.toLowerCase();
        const type = (field.getAttribute("type") || tag).toLowerCase();
        return `${tag}:${type}:${fieldLabel(field).slice(0, 80)}:${clean(field.value).slice(0, 40)}:${field.checked ? "checked" : ""}`;
      })
      .join("|");
    const actions = Array.from(document.querySelectorAll("button, a[href], [role='button'], input[type='button'], input[type='submit']"))
      .filter(visible)
      .map((control) => controlText(control).slice(0, 80))
      .filter(Boolean)
      .join("|");
    return clean(`${window.location.href} ${document.title} ${fields} ${actions} ${pageText().slice(0, 1000)}`);
  }

  function continuationResult(reason) {
    const snapshot = portalAgentSnapshot();
    return {
      continueNavigation: true,
      reason,
      pageState: JSON.stringify({
        url: snapshot.url,
        title: snapshot.title,
        heading: snapshot.heading,
        controls: snapshot.controls,
        fields: snapshot.fields.map((field) => ({
          label: field.label,
          type: field.type,
          required: field.required,
          filled: field.filled
        }))
      }).slice(0, 5000)
    };
  }

  function roleContext(applicant = {}) {
    return clean([
      job.title,
      job.company,
      job.location,
      job.description,
      applicant.country,
      applicant.location,
      applicant.currentTitle
    ].join(" ")).toLowerCase();
  }

  function isTechnologyRiskContext(text) {
    return /technology risk|it audit|internal audit|external audit|information security|cyber|governance|grc|risk.*manager|audit/.test(text);
  }

  function marketSalaryExpectation(applicant = {}) {
    if (applicant.expectedSalary) return applicant.expectedSalary;
    if (job.marketSalaryExpectation) return job.marketSalaryExpectation;
    const text = roleContext(applicant);
    if ((/\bsingapore\b|\bsg\b/.test(text)) && isTechnologyRiskContext(text)) {
      return "SGD 150,000 per annum, negotiable based on total compensation and benefits.";
    }
    if ((/\baustralia\b|\bsydney\b|\bmelbourne\b|\bbrisbane\b|\bperth\b|\badelaide\b|\bcanberra\b|\bau\b/.test(text)) && isTechnologyRiskContext(text)) {
      return "AUD 150,000 - 200,000 per annum, negotiable based on total compensation and benefits.";
    }
    if ((/\bindia\b|\bbengaluru\b|\bbangalore\b|\bmumbai\b|\bdelhi\b|\bgurgaon\b|\bhyderabad\b|\bchennai\b|\bpune\b/.test(text)) && isTechnologyRiskContext(text)) {
      return "INR 35,00,000 per annum, negotiable based on total compensation and benefits.";
    }
    return "Negotiable based on market range, total compensation, and benefits.";
  }

  function noticeExpectation(applicant = {}) {
    return applicant.noticePeriod || "30 days negotiable";
  }

  function authDecision(applicant = {}) {
    const text = clean(`${applicant.workAuthorization || ""} ${applicant.visaStatus || ""}`).toLowerCase();
    const noSponsor = /(?:do not|does not|will not|not|never) require (?:\w+ )*sponsorship|no sponsorship|without sponsorship/.test(text);
    const needsSponsor = !noSponsor && /(?:need|require)(?:s)? (?:\w+ )*sponsorship/.test(text);
    const denied = /not (?:legally )?authori[sz]ed|no (?:current )?(?:work rights|right to work)/.test(text);
    const positive = !denied && (/^yes$/i.test(clean(applicant.workAuthorization || "")) || /(?:legally )?authori[sz]ed|citizen|permanent resident|green card/.test(text));
    return { needsSponsor: noSponsor ? false : needsSponsor ? true : null, authorized: positive ? true : denied ? false : null };
  }

  function authAnswer(label, applicant) {
    const decision = authDecision(applicant);
    const value = /sponsor|employment visa/i.test(label) ? decision.needsSponsor : decision.authorized;
    return value === null ? "" : value ? "Yes" : "No";
  }

  function highestEducationAnswer(applicant = {}) {
    const normalizeEducationLevel = (value) => {
      const text = clean(value).toLowerCase();
      if (/doctor|phd/.test(text)) return "Doctorate";
      if (/master|mba|msc|m\.s\.|mtech|m\.tech/.test(text)) return "Master's Degree";
      if (/bachelor|b\.s\.|bsc|b\.e\.|btech|b\.tech|engineering/.test(text)) return "Bachelor's Degree";
      return clean(value);
    };
    if (applicant.highestEducation) return normalizeEducationLevel(applicant.highestEducation);
    const education = Array.isArray(applicant.education) ? applicant.education : [];
    const resumeEducation = Array.isArray(job.resume?.education) ? job.resume.education : [];
    const entries = [...education, ...resumeEducation];
    const scored = entries
      .map((entry) => {
        const text = clean([entry.degree, entry.field, entry.field_of_study].join(" ")).toLowerCase();
        const score = /doctor|phd/.test(text) ? 5
          : /master|mba|msc|m\.s\.|mtech|m\.tech/.test(text) ? 4
          : /bachelor|b\.s\.|bsc|b\.e\.|btech|b\.tech|engineering/.test(text) ? 3
          : /associate|diploma/.test(text) ? 2
          : /high school|secondary/.test(text) ? 1
          : 0;
        return { entry, score };
      })
      .sort((left, right) => right.score - left.score);
    const best = scored[0]?.entry;
    if (!best) return "";
    const degree = clean(best.degree || "");
    const field = clean(best.field || best.field_of_study || "");
    return normalizeEducationLevel([degree, field ? `in ${field}` : ""].filter(Boolean).join(" "));
  }

  function hasWorkedForLabel(applicant = {}, label = "") {
    const history = clean([
      applicant.currentEmployer,
      ...(Array.isArray(applicant.employmentCompanies) ? applicant.employmentCompanies : []),
      job.resume?.currentEmployer
    ].join(" ")).toLowerCase();
    if (!history) return false;
    const text = clean(label).toLowerCase();
    if (/pricewaterhouse|pwc/.test(text)) return /pricewaterhouse|pwc/.test(history);
    const explicit = text.match(/worked\s+(?:for|at)\s+([^?.,;]+)/);
    const target = clean(explicit?.[1] || job.company || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!target || /company|employer|organization|organisation/.test(target)) return false;
    return history.includes(target) || target.split(/\s+/).filter((part) => part.length > 3).some((part) => history.includes(part));
  }

  function valueForInput(input, label) {
    const applicant = job.applicant || {};
    const resumeContact = job.resume?.contact || {};
    const resumeEmployer = job.resume?.currentEmployer || "";
    const resumeTitle = job.resume?.currentTitle || "";
    const type = (input.getAttribute("type") || "").toLowerCase();
    const autocomplete = (input.getAttribute("autocomplete") || "").toLowerCase();
    if (type === "password" || /password/.test(label)) {
      if (/one-time-code/.test(autocomplete)) return "";
      if (!isAccountCreationPage() && !isSuccessFactorsSignInPage() && !/current-password/.test(autocomplete)) return "";
      return activePortalPassword();
    }
    if (/confirm.*password|repeat.*password|re-enter.*password|verify.*password/.test(label)) return isAccountCreationPage() ? activePortalPassword() : "";
    if (/email/.test(label) || /username/.test(label)) return activePortalEmail() || resumeContact.email || "";
    if (/first name/.test(label)) return applicant.firstName || applicant.fullName?.split(/\s+/)[0] || "";
    if (/last name/.test(label)) return applicant.lastName || applicant.fullName?.split(/\s+/).slice(1).join(" ") || "";
    if (/full name|legal name|your name|^name$|applicant.*name|candidate.*name/.test(label)) return applicant.fullName || "";
    if (/salary|compensation|pay|ctc/.test(label)) return marketSalaryExpectation(applicant);
    if (/notice/.test(label)) return noticeExpectation(applicant);
    if (/sponsor|sponsorship|employment visa/.test(label)) return authAnswer(label, applicant);
    if (/authori|legally.*work|eligible.*work|right to work|work permit/.test(label)) return authAnswer(label, applicant);
    if (/highest.*education|education.*completed|highest.*degree|degree.*completed|education level/.test(label)) return highestEducationAnswer(applicant);
    if (/career returner|career break|break for 12 months|12 months plus/.test(label)) return "No";
    if (/previously employed|previous employee|former employee|worked.*(?:for|at)|current.*employee/.test(label)) return hasWorkedForLabel(applicant, label) ? "Yes" : "No";
    if (/country|region of residence/.test(label)) return applicant.country || "";
    if (/phone|mobile|telephone/.test(label)) return applicant.phone || resumeContact.phone || "";
    if (/city|location|address/.test(label)) return applicant.location || resumeContact.location || "";
    if (/linkedin/.test(label)) return applicant.linkedinUrl || resumeContact.linkedin_url || "";
    if (/portfolio|website/.test(label)) return applicant.portfolioUrl || applicant.linkedinUrl || "";
    if (/github/.test(label)) return applicant.githubUrl || "";
    if (applicant.defaultMissingLegalYes === true && /essential functions|reasonable accommodation|perform.*function|perform.*duties/.test(label)) return "Yes";
    if (/authorization|work permit|visa|sponsor/.test(label)) return applicant.workAuthorization || applicant.visaStatus || "";
    if (/preferred language|language preference/.test(label)) return applicant.preferredLanguage || "English";
    if (/company name of current or last employer|current.*employer|last.*employer|employer name/.test(label)) return applicant.currentEmployer || resumeEmployer;
    if (/current title|current.*job|last.*job|job title|headline/.test(label)) return applicant.currentTitle || resumeTitle;
    if (/target company|company.*applying/.test(label)) return job.company || "";
    if (sensitive.test(label)) return "";
    return job.unknownQuestionFallback || "*";
  }

  async function enterAccountCreationIfNeeded() {
    const text = pageText();
    if (!hasVisiblePasswordInput() || !/sign in|log in|login|password/i.test(text)) return false;
    if (hasAccountCreationForm()) return false;
    if (isSuccessFactorsSignInPage() && isLoginMode()) return false;
    const create = findControl(/^create (?:an? )?account$|register|sign up|new account/i);
    if (!create) return false;
    if (successFactorsPortal) sessionSet("careerpilot:successfactors:mode", "create");
    activateControl(create);
    await delay(1600);
    return true;
  }

  function accountAlreadyExists() {
    return /email address.*already (?:used|registered|associated)|email.*already (?:used|registered|associated)|account already exists|user already exists|username already exists|an account.*already exists|profile already exists|already associated with an account/i.test(pageText());
  }

  async function switchToExistingPortalAccount(reason = "existing_account") {
    sessionSet("careerpilot:successfactors:mode", isAlternateMode() ? "alternate_login" : "login");
    const signIn = findControls(/already have.*account|please sign in|sign in|log in|login|returning user/i)
      .find((control) => !/create|register|forgot|reset/i.test(controlText(control)));
    if (signIn) {
      activateControl(signIn);
      await delay(1200);
      return continuationResult(reason);
    }
    if (successFactorsPortal) {
      const url = new URL(window.location.href);
      url.searchParams.delete("login_ns");
      url.searchParams.set("loginFlowRequired", "true");
      window.location.href = url.toString();
      await delay(500);
      return continuationResult(`${reason}_login_url`);
    }
    return {
      status: "needs_user_info",
      message: "This employer says the account already exists. CareerPilot paused so you can sign in on the opened page.",
      evidence: { portal, reachedUrl: window.location.href, companion: "chrome_extension", reason }
    };
  }

  function requestAlternatePortalAccount(forceScoped = false) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(
          {
            type: "RESOLVE_PORTAL_ACCOUNT",
            payload: {
              portal,
              company: job.company || "",
              scope: portalAccountScope(),
              forceScoped,
              aliasStyle: successFactorsPortal ? "dot" : "plus"
            }
          },
          (response) => {
            if (chrome.runtime.lastError || !response) {
              resolve({ available: false });
              return;
            }
            resolve(response);
          }
        );
      } catch {
        resolve({ available: false });
      }
    });
  }

  function rememberAlternatePortalAccount(response) {
    sessionSet("careerpilot:portal:alternate", JSON.stringify(response.credentials));
    sessionSet("careerpilot:portal:credential-reused", response.reused ? "true" : "false");
    sessionSet("careerpilot:portal:scope-matched", response.scopeMatched ? "true" : "false");
    sessionSet("careerpilot:portal:can-create-scoped", response.canCreateScoped ? "true" : "false");
  }

  function clearPortalCredentialFields() {
    Array.from(document.querySelectorAll("input:not([type='hidden']):not([type='file'])")).forEach((input) => {
      const label = fieldLabel(input);
      if (/email|username|password/.test(label)) setNativeValue(input, "");
    });
  }

  async function openAlternateRegistration(reason) {
    sessionSet("careerpilot:successfactors:mode", "alternate_create");
    if (isAccountCreationPage()) return continuationResult(reason);
    const create = findControl(/^create (?:an? )?account$|register|sign up|new account/i);
    if (create) {
      activateControl(create);
      await delay(1200);
      return continuationResult(reason);
    }
    if (successFactorsPortal) {
      const url = new URL(window.location.href);
      url.searchParams.delete("loginFlowRequired");
      url.searchParams.set("login_ns", "register");
      window.location.href = url.toString();
      await delay(500);
      return continuationResult(`${reason}_registration_url`);
    }
    return {
      status: "needs_user_info",
      message: "The saved employer login was not accepted, and this portal did not expose a new-account form.",
      evidence: { portal, reachedUrl: window.location.href, companion: "chrome_extension", reason: "regional_portal_registration_not_found" }
    };
  }

  async function switchToScopedPortalAccount() {
    if (sessionGet("careerpilot:portal:scoped-retry") === "true") return null;
    if (sessionGet("careerpilot:portal:can-create-scoped") !== "true") return null;
    sessionSet("careerpilot:portal:scoped-retry", "true");
    const response = await requestAlternatePortalAccount(true);
    if (!response?.available || response?.reused || !response?.credentials?.email || !response?.credentials?.password) return null;
    rememberAlternatePortalAccount(response);
    clearPortalCredentialFields();
    return openAlternateRegistration("successfactors_regional_account_create");
  }

  async function retrySavedPortalAccountRegistration() {
    if (!isAlternateMode() || sessionGet("careerpilot:portal:saved-registration-retry") === "true") return null;
    sessionSet("careerpilot:portal:saved-registration-retry", "true");
    return openAlternateRegistration("successfactors_saved_account_registration");
  }

  async function switchToAlternatePortalAccount() {
    const response = await requestAlternatePortalAccount();
    const credentials = response?.credentials;
    if (!response?.available || !credentials?.email || !credentials?.password) {
      return switchToExistingPortalAccount("successfactors_existing_account");
    }
    rememberAlternatePortalAccount(response);
    if (response.reused) {
      sessionSet("careerpilot:successfactors:mode", "alternate_login");
      return switchToExistingPortalAccount(response.scopeMatched
        ? "successfactors_saved_regional_account"
        : "successfactors_saved_account");
    }
    sessionSet("careerpilot:successfactors:mode", "alternate_create");
    clearPortalCredentialFields();
    Array.from(document.querySelectorAll("[role='alert'], .error, .field-error, .form-error, .validation-error"))
      .filter((element) => /already (?:used|registered|associated|exists)|account.*exists/i.test(clean(element.innerText || element.textContent)))
      .forEach((element) => {
        element.hidden = true;
        element.setAttribute("aria-hidden", "true");
        element.style.display = "none";
      });
    return { alternateReady: true };
  }

  async function acceptSuccessFactorsPrivacy() {
    if (!isSuccessFactorsCreatePage()) return true;
    const state = document.querySelector("#fbclc_dpcsId");
    if (clean(state?.value)) return true;
    const privacy = document.querySelector("#dataPrivacyId");
    if (!privacy || !visible(privacy)) return false;
    privacy.click();
    await delay(500);
    const dialog = Array.from(document.querySelectorAll("[role='dialog']")).find(visible);
    if (!dialog) return false;
    const accept = Array.from(dialog.querySelectorAll("button, a[href], [role='button'], input[type='button'], input[type='submit']"))
      .filter(visible)
      .find((control) => /^accept$/i.test(controlText(control)) && !control.disabled);
    if (!accept) return false;
    accept.click();
    await delay(500);
    return Boolean(clean(document.querySelector("#fbclc_dpcsId")?.value));
  }

  function setNativeValue(input, value) {
    const prototype = Object.getPrototypeOf(input);
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    if (descriptor?.set) descriptor.set.call(input, value);
    else input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function clearBotTrapFields() {
    const traps = Array.from(document.querySelectorAll("input:not([type='hidden']), textarea"))
      .filter(visible)
      .filter(isBotTrapField);
    for (const trap of traps) {
      const type = (trap.getAttribute("type") || "").toLowerCase();
      if ((type === "checkbox" || type === "radio") && trap.checked) {
        trap.checked = false;
        trap.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (clean(trap.value)) {
        setNativeValue(trap, "");
      }
    }
    return traps.length;
  }

  const isAriaCombobox = (field) => {
    if (!field || field.tagName?.toLowerCase() === "select") return false;
    return field.getAttribute("role") === "combobox" || field.getAttribute("aria-autocomplete") === "list";
  };

  function comboboxRoot(field) {
    return field.closest("[class*='select'], [data-testid*='select'], [data-automation-id], .form-field, .field, .application-question")
      || field.parentElement?.parentElement
      || field.parentElement
      || field;
  }

  function comboboxHasSelection(field) {
    const root = comboboxRoot(field);
    if (!root) return false;
    if (clean(field.dataset?.selected)) return true;
    if (root.querySelector("[data-token]")) return true;
    const hasClear = Array.from(root.querySelectorAll("button, [role='button']"))
      .filter(visible)
      .some((control) => /clear selection|clear selections|remove/i.test(controlText(control)));
    return hasClear;
  }

  const completedResumeUploads = new WeakSet();
  async function attachResume() {
    if (!job.resume?.pdfBase64) return { uploaded: false, reason: "No generated resume was available." };
    const inputs = Array.from(document.querySelectorAll("input[type='file']"));
    for (const input of inputs) {
      if (completedResumeUploads.has(input)) return { uploaded: true };
      const meta = clean([
        fieldLabel(input),
        input.id,
        input.name,
        input.getAttribute("accept"),
        input.parentElement?.innerText,
        input.closest("section, fieldset, [data-automation-id], .form-field, .field")?.innerText
      ].filter(Boolean).join(" ")).toLowerCase();
      if (/cover letter|coverletter|photo|transcript/.test(meta) && !/resume|\bcv\b/.test(meta)) continue;
      if (meta && !/resume|cv|file|upload|attach|pdf/.test(meta)) continue;
      try {
        const binary = atob(job.resume.pdfBase64);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
        const file = new File([bytes], job.resume.fileName || "careerpilot-resume.pdf", { type: job.resume.mimeType || "application/pdf" });
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        const uploadStarted = Date.now();
        while (Date.now() - uploadStarted < 20000) {
          const scope = input.closest("section, fieldset, .form-field, .field") || document.body;
          const errors = Array.from(scope.querySelectorAll("[role='alert'], .error, [aria-invalid='true']"))
            .filter(visible).map((element) => clean(element.innerText || element.getAttribute("aria-label"))).join(" ");
          if (/upload|resume|file|format|size/i.test(errors)) return { uploaded: false, reason: errors, blocked: true };
          const busy = Array.from(scope.querySelectorAll("[role='progressbar'], [aria-busy='true']")).some(visible)
            || /uploading|processing (?:your )?(?:resume|file)/i.test(scope.innerText || "");
          const selected = input.isConnected && input.files?.[0]?.name === file.name;
          const receipt = (scope.innerText || "").includes(file.name);
          if (!busy && Date.now() - uploadStarted >= 1200 && (selected || receipt)) {
            completedResumeUploads.add(input);
            return { uploaded: true };
          }
          await delay(250);
        }
        return { uploaded: false, reason: "The resume upload did not finish processing.", blocked: true };
      } catch {
        continue;
      }
    }
    return { uploaded: false, reason: "Could not find a resume upload field on the employer page." };
  }

  const normOpt = (text) => clean(text).toLowerCase();

  function matchSelectOption(optionEls, answer) {
    if (!answer) return null;
    const target = normOpt(answer);
    if (!target) return null;
    const text = (option) => normOpt(option.textContent || option.value);
    return (
      optionEls.find((option) => text(option) === target) ||
      optionEls.find((option) => text(option).startsWith(target) || target.startsWith(text(option))) ||
      optionEls.find((option) => text(option).includes(target) || target.includes(text(option))) ||
      null
    );
  }

  function matchRadioOption(opts, answer) {
    if (!answer) return null;
    const target = normOpt(answer);
    if (!target) return null;
    const text = (option) => normOpt(option.label || option.value);
    return (
      opts.find((option) => text(option) === target) ||
      opts.find((option) => text(option).startsWith(target) || target.startsWith(text(option))) ||
      opts.find((option) => text(option).includes(target) || target.includes(text(option))) ||
      null
    );
  }

  async function selectAriaComboboxOption(field, answer) {
    if (!field || !answer || field.disabled || field.readOnly) return null;
    const target = clean(answer);
    if (!target) return null;
    const beforeSelection = comboboxHasSelection(field);
    const current = clean(field.value);
    if (beforeSelection && current && normOpt(current) === normOpt(target)) return current;

    field.click();
    field.focus?.();
    await delay(250);
    if (!clean(field.value) || !normOpt(field.value).includes(normOpt(target))) {
      setNativeValue(field, "");
      await delay(100);
      setNativeValue(field, target);
      await delay(450);
    }

    const container = field.closest(".field, .form-field, .application-question, section, fieldset") || document.body;
    const scopedOptions = Array.from(container.querySelectorAll("[role='option']")).filter(visible);
    const options = scopedOptions.length ? scopedOptions : Array.from(document.querySelectorAll("[role='option']")).filter(visible);
    const match = matchRadioOption(options.map((option) => ({
      input: option,
      label: clean(option.innerText || option.textContent || option.getAttribute("aria-label")),
      value: clean(option.getAttribute("data-value") || option.textContent || "")
    })), target);
    if (!match?.input) return null;
    match.input.click();
    await delay(500);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
    field.dispatchEvent(new Event("blur", { bubbles: true }));
    if (!comboboxHasSelection(field)) {
      field.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
      field.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: "Enter" }));
      await delay(300);
    }
    if (!comboboxHasSelection(field)) return null;
    return clean(match.label || match.value || target).slice(0, 120);
  }

  // Round-trips the uncertain questions through the background worker to the
  // CareerPilot answer endpoint (AI when configured, deterministic otherwise).
  function askAI(questions) {
    if (!questions.length) return Promise.resolve({});
    return new Promise((resolve) => {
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
              resolve({});
              return;
            }
            job.confirmedAnswers = { ...(job.confirmedAnswers || {}), ...(response.confirmedAnswers || {}) };
            resolve(response.answers && typeof response.answers === "object" ? response.answers : {});
          }
        );
      } catch {
        resolve({});
      }
    });
  }

  function isGuardedDecision(label) {
    const text = clean(label).toLowerCase();
    return guardedDecision.test(text) && !(/privacy|terms|collection.*use.*disclosure|data protection|personal data/i.test(text) && safeConsent.test(text));
  }

  function portalPlannerInventory() {
    const fieldElements = Array.from(document.querySelectorAll("input:not([type='hidden']), textarea, select"))
      .filter(visible)
      .filter((field) => !isBotTrapField(field))
      .filter((field) => !field.disabled && !field.readOnly);
    const fields = fieldElements.map((field, index) => {
      const tag = field.tagName.toLowerCase();
      const type = (field.getAttribute("type") || tag).toLowerCase();
      const label = fieldLabel(field);
      const value = tag === "select" ? clean(field.selectedOptions?.[0]?.textContent || field.value) : clean(field.value);
      const required = field.required || field.getAttribute("aria-required") === "true" || /\*/.test(label);
      return {
        id: `f${index}`,
        label: label.slice(0, 180),
        tag,
        type,
        required,
        filled: Boolean(value && !/select|choose|no selection/i.test(value)),
        guarded: isGuardedDecision(label),
        options: tag === "select"
          ? Array.from(field.options).map((option) => clean(option.textContent || option.value)).filter(Boolean).slice(0, 24)
          : undefined
      };
    });

    const controlElements = Array.from(document.querySelectorAll("button, a[href], [role='button'], input[type='button'], input[type='submit']"))
      .filter(visible)
      .filter((control) => !control.disabled);
    const controls = controlElements.map((control, index) => ({
      id: `c${index}`,
      label: controlText(control).slice(0, 180),
      tag: control.tagName.toLowerCase(),
      href: control instanceof HTMLAnchorElement ? control.href.slice(0, 240) : ""
    })).filter((control) => control.label || control.href);

    return {
      fieldElements,
      controlElements,
      pageState: {
        url: window.location.href.slice(0, 240),
        title: document.title.slice(0, 120),
        heading: clean(document.querySelector("h1, h2")?.innerText || "").slice(0, 160),
        text: pageText().slice(0, 1800),
        fields,
        controls
      }
    };
  }

  function parsePortalPlan(value) {
    if (!value) return null;
    if (typeof value === "object") return value;
    if (typeof value !== "string") return null;
    const text = value.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
    try {
      return JSON.parse(text);
    } catch {
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) return null;
      try {
        return JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
  }

  async function planPortalForm(stage = "after_fill") {
    const inventory = portalPlannerInventory();
    const applicant = job.applicant || {};
    const answers = await askAI([{
      id: "__portal_plan__",
      type: "textarea",
      label: JSON.stringify({
        task: "CareerPilot portal form planner",
        stage,
        instructions: [
          "Return only safe form actions using field/control ids from pageState.",
          "Use candidate facts from the server-side profile only; do not invent missing facts.",
          "For ordinary application questions such as salary, work authorization, sponsorship, notice period, education level, previous employer, and career-returner status, choose the best truthful answer from candidate facts, resume facts, job context, and the visible options.",
          "Salary/compensation answers must be compact currency values or ranges, never resume summaries.",
          "Do not answer CAPTCHA, OTP, SSO, legal attestation, veteran/disability/race/gender/demographic, background-check, or criminal-history questions.",
          "Use upload_resume when a resume/CV file field exists.",
          "Set control to the matching pageState control id when the safe next step is Continue, Next, Review, or final Submit.",
          "Choose submit_application only when the visible form appears ready to submit after the actions."
        ],
        candidateFactsAvailable: {
          name: Boolean(applicant.fullName),
          email: Boolean(applicant.email || job.resume?.contact?.email),
          phone: Boolean(applicant.phone || job.resume?.contact?.phone),
          location: Boolean(applicant.location || job.resume?.contact?.location),
          linkedin: Boolean(applicant.linkedinUrl || job.resume?.contact?.linkedin_url),
          workAuthorization: Boolean(applicant.workAuthorization),
          visaStatus: Boolean(applicant.visaStatus),
          expectedSalary: Boolean(applicant.expectedSalary),
          noticePeriod: Boolean(applicant.noticePeriod),
          education: Boolean(applicant.highestEducation || applicant.education?.length || job.resume?.education?.length),
          employmentHistory: Boolean(applicant.currentEmployer || applicant.employmentCompanies?.length || job.resume?.currentEmployer),
          resume: Boolean(job.resume?.pdfBase64)
        },
        pageState: inventory.pageState
      })
    }]);
    const plan = parsePortalPlan(answers.__portal_plan__);
    return { inventory, plan, source: answers.__portal_plan__ ? "ai" : "none" };
  }

  async function applyPortalPlan(stage = "after_fill") {
    const { inventory, plan, source } = await planPortalForm(stage);
    if (!plan || typeof plan !== "object") return { filled: [], skipped: [], resumeUpload: null, nextAction: "none", source };

    const filled = [];
    const skipped = [];
    let plannedUpload = null;
    const actions = Array.isArray(plan.actions) ? plan.actions.slice(0, 18) : [];
    for (const action of actions) {
      if (!action || typeof action !== "object") continue;
      const kind = String(action.kind || "").toLowerCase();
      const target = String(action.target || "");
      const fieldIndex = Number(target.replace(/^f/, ""));
      const field = Number.isInteger(fieldIndex) ? inventory.fieldElements[fieldIndex] : null;
      const label = field ? fieldLabel(field) : "";

      if (kind === "upload_resume") {
        const upload = await attachResume();
        if (upload.uploaded) {
          plannedUpload = upload;
          filled.push({ field: "resume upload", value: "Attached generated resume", source: "ai_plan" });
        } else {
          skipped.push({ field: "resume upload", reason: upload.reason || "upload failed" });
        }
        continue;
      }

      if (!field) {
        skipped.push({ field: target || "unknown", reason: "target not found" });
        continue;
      }
      if (isGuardedDecision(label)) {
        skipped.push({ field: label.slice(0, 80), reason: "sensitive_or_legal_review" });
        continue;
      }

      const tag = field.tagName.toLowerCase();
      const type = (field.getAttribute("type") || "").toLowerCase();
      if ((kind === "fill" || kind === "select") && (type === "password" || type === "file" || type === "checkbox" || type === "radio")) {
        skipped.push({ field: label.slice(0, 80), reason: `unsupported_${type || tag}` });
        continue;
      }
      if (kind === "fill") {
        const value = clean(action.value);
        if (!value || (clean(field.value) && !/select|choose|no selection/i.test(clean(field.value)))) continue;
        setNativeValue(field, value);
        filled.push({ field: label.slice(0, 80), value: value.slice(0, 120), source: "ai_plan" });
        continue;
      }
      if (kind === "select" && tag === "select") {
        const options = Array.from(field.options).filter((option) => option.value && !option.disabled);
        const match = matchSelectOption(options, clean(action.value));
        if (!match) {
          skipped.push({ field: label.slice(0, 80), reason: "option_not_found" });
          continue;
        }
        field.value = match.value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
        filled.push({ field: label.slice(0, 80), value: clean(match.textContent || match.value).slice(0, 120), source: "ai_plan" });
        continue;
      }
      if (kind === "check" && type === "checkbox") {
        if (!safeConsent.test(label)) {
          skipped.push({ field: label.slice(0, 80), reason: "checkbox_needs_review" });
          continue;
        }
        if (!field.checked && action.value !== false) (field.closest("label") || field).click();
        filled.push({ field: label.slice(0, 80), value: field.checked ? "Checked" : "Unchecked", source: "ai_plan" });
      }
    }

    return {
      filled,
      skipped,
      resumeUpload: plannedUpload,
      nextAction: typeof plan.nextAction === "string" ? plan.nextAction : "none",
      control: typeof plan.control === "string" ? plan.control : "",
      reason: typeof plan.reason === "string" ? plan.reason : "",
      source
    };
  }

  function controlFromPlan(planResult, allowedPattern, blockedPattern = /sign in|log in|login|create account|register|forgot|reset/i) {
    if (!planResult?.control) return null;
    const index = Number(planResult.control.replace(/^c/, ""));
    if (!Number.isInteger(index)) return null;
    const inventory = portalPlannerInventory();
    const control = inventory.controlElements[index];
    if (!control) return null;
    const text = controlText(control);
    if (!allowedPattern.test(text)) return null;
    if (blockedPattern.test(text)) return null;
    return control;
  }

  function submitControlFromPlan(planResult) {
    return controlFromPlan(planResult, /apply|submit|send|finish|complete|done/i);
  }

  function continueControlFromPlan(planResult) {
    return controlFromPlan(
      planResult,
      /apply manually|start application|save and continue|next|continue|review|from device|upload (?:cv|resume)|submit your resume/i,
      /submit application|submit$|send application|finish application|complete application|sign in|log in|login|create account|register|forgot|reset/i
    );
  }

  function findSubmitControl() {
    return findControl(isSuccessFactorsApplicationPage()
      ? /^apply$|^submit application$|^submit$|^send application$/i
      : /^apply now$|^apply$|submit application|submit|send application|finish application|complete application/i);
  }

  async function planPortalAction(stage = "before_fill") {
    if (accountAlreadyExists()) return { action: isAlternateMode() ? "sign_in_existing_account" : "create_alternate_account", source: "local" };
    const securityGate = portalSecurityGate();
    if (securityGate) return { action: "wait_for_verification", source: "local", securityGate };
    if (hasSubmittedSignal()) return { action: "already_submitted", source: "local" };
    if (hasClosedApplicationSignal()) return { action: "closed", source: "local" };

    const hasSubmit = findSubmitControl();
    if (hasSubmit && stage !== "before_fill") return { action: "submit_application", source: "local" };
    if (findControl(/save and continue|next|continue|review/i) && stage !== "before_fill") return { action: "continue_application", source: "local" };
    if (findControl(/^create an? account$|register|sign up|new account/i)) return { action: "create_account", source: "local" };
    if (stage === "before_fill") {
      const hasFillableForm = Array.from(document.querySelectorAll("input:not([type='hidden']):not([type='file']), textarea, select"))
        .filter(visible)
        .some((field) => !field.disabled && !field.readOnly && !clean(field.value));
      if (hasAccountCreationForm() || hasFillableForm) return { action: "fill_form", source: "local" };
    }

    const snapshot = portalAgentSnapshot();
    const options = [
      "sign_in_existing_account",
      "create_alternate_account",
      "create_account",
      "continue_application",
      "submit_application",
      "wait_for_verification",
      "pause_needs_review",
      "none"
    ];
    const answers = await askAI([{
      id: "__portal_action__",
      label: [
        "CareerPilot portal action planner.",
        `Stage: ${stage}.`,
        "Choose the single safest next action from the options.",
        "Use sign_in_existing_account when the page says the email/profile/account already exists.",
        "Use create_alternate_account when a newly submitted registration says the primary email already has an account.",
        "Use submit_application only when the application form appears filled and the next visible action is final apply/submit.",
        "Use continue_application for next/save and continue/review steps.",
        "Use wait_for_verification for OTP, CAPTCHA, SSO, or identity checks.",
        `Page state: ${JSON.stringify(snapshot)}`
      ].join(" "),
      type: "radio",
      options
    }]);
    const action = options.find((option) => normOpt(option) === normOpt(answers.__portal_action__)) || "none";
    return { action, source: answers.__portal_action__ ? "ai" : "none", snapshot };
  }

  function isConfidentValue(value) {
    const fallback = job.unknownQuestionFallback || "*";
    return Boolean(value) && value !== fallback && value !== "*";
  }

  function shouldAskAIForField(label) {
    return /salary|compensation|pay|ctc|notice|sponsor|sponsorship|employment visa|authori|legally.*work|eligible.*work|right to work|work permit|highest.*education|education.*completed|highest.*degree|degree.*completed|education level|career returner|career break|worked.*(?:for|at)|previously employed|previous employee|former employee|current.*employee|relocat|years? of experience|total experience|why.*(?:interest|apply|role|company)|motivat|describe|explain|tell us|provide an example|relevant experience|additional information|gender|race|ethnic|veteran|disability|hispanic/i.test(label);
  }

  function looksLikeSalaryAnswer(value) {
    const text = clean(value).toLowerCase();
    if (!text || text.length > 140) return false;
    if (/information security|professional with|supporting global|experienced in|responsible for/.test(text)) return false;
    const hasCurrency = /\b(sgd|usd|aud|eur|gbp|inr|jpy|cad|hkd|s\$|a\$)\b|[$€£¥]/.test(text);
    const hasSalaryUnit = /\b(per annum|annually|annual|monthly|month|pa|p\.a\.|k)\b/.test(text);
    return /\d/.test(text) && (hasCurrency || hasSalaryUnit);
  }

  function usableAIAnswer(label, answer) {
    const confirmed = Object.entries(job.confirmedAnswers || {}).find(([key]) => clean(key).toLowerCase() === clean(label).toLowerCase());
    if (confirmed && clean(confirmed[1]) === clean(answer)) return clean(answer);
    if (/conflict.? of interest|relatives?|related to/i.test(label)) return "";
    if (/sponsor|employment visa|authori|legally.*work|eligible.*work|right to work|work permit/i.test(label)) return authAnswer(label, job.applicant || {});
    const text = clean(answer);
    if (!text) return "";
    if (/salary|compensation|pay|ctc/i.test(label) && !looksLikeSalaryAnswer(text)) return "";
    if (shouldAskAIForField(label) && /information security|professional with|supporting global|experienced in|responsible for/i.test(text)) return "";
    return text;
  }

  function semanticFallbackValue(label, value) {
    const text = clean(value);
    if (!shouldAskAIForField(label)) return isConfidentValue(text) ? text : "";
    const applicant = job.applicant || {};
    if (/salary|compensation|pay|ctc/i.test(label)) return looksLikeSalaryAnswer(text) ? text : marketSalaryExpectation(applicant);
    if (/notice/i.test(label)) return text || noticeExpectation(applicant);
    if (/sponsor|sponsorship|employment visa/i.test(label)) return /^(yes|no)\\b/i.test(text) ? text : authAnswer(label, applicant);
    if (/authori|legally.*work|eligible.*work|right to work|work permit/i.test(label)) return /^(yes|no)\\b/i.test(text) ? text : authAnswer(label, applicant);
    if (/highest.*education|education.*completed|highest.*degree|degree.*completed|education level/i.test(label)) return text || highestEducationAnswer(applicant);
    if (/career returner|career break|break for 12 months|12 months plus/i.test(label)) return /^(yes|no)\\b/i.test(text) ? text : "No";
    if (/previously employed|previous employee|former employee|worked.*(?:for|at)|current.*employee/i.test(label)) return /^(yes|no)\\b/i.test(text) ? text : hasWorkedForLabel(applicant, label) ? "Yes" : "No";
    if (/relocat|commute|travel/i.test(label)) return /^(yes|no)\\b/i.test(text) ? text : applicant.openToRelocation === false ? "No" : "Yes";
    if (/years? of experience|total experience|how many years/i.test(label)) return text || (Number.isFinite(Number(applicant.yearsOfExperience)) ? String(applicant.yearsOfExperience) : "");
    if (/gender|race|ethnic|veteran|disability|hispanic|demographic|sexual orientation/i.test(label)) return "";
    return isConfidentValue(text) ? text : "";
  }

  async function fillFields() {
    const filled = [];
    const pending = [];

    const comboboxes = Array.from(document.querySelectorAll("[role='combobox'], input[aria-autocomplete='list']")).filter(visible).filter((field) => !isBotTrapField(field));
    for (const combobox of comboboxes) {
      if (!isAriaCombobox(combobox) || combobox.disabled || combobox.readOnly) continue;
      const label = fieldLabel(combobox);
      const value = valueForInput(combobox, label);
      const fallbackValue = semanticFallbackValue(label, value);
      if (fallbackValue && !shouldAskAIForField(label)) {
        const selected = await selectAriaComboboxOption(combobox, value);
        if (selected) filled.push({ field: label.slice(0, 80), value: selected });
        continue;
      }
      if (fallbackValue || shouldAskAIForField(label)) {
        pending.push({
          id: `q${pending.length}`,
          label,
          type: "text",
          options: undefined,
          apply: async (answer) => {
            const next = usableAIAnswer(label, answer) || fallbackValue;
            if (!next) return null;
            return await selectAriaComboboxOption(combobox, next);
          }
        });
      }
    }

    const inputs = Array.from(document.querySelectorAll("input:not([type='hidden']):not([type='file']), textarea")).filter(visible).filter((field) => !isBotTrapField(field));
    for (const input of inputs) {
      const type = (input.getAttribute("type") || "").toLowerCase();
      if (isAriaCombobox(input)) continue;
      if (type === "checkbox" || type === "radio" || input.disabled || input.readOnly || clean(input.value)) continue;
      const label = fieldLabel(input);
      if (type === "password" || /password/.test(label)) {
        const value = valueForInput(input, label);
        if (value) {
          setNativeValue(input, value);
          filled.push({ field: label.slice(0, 80), value: passwordNote() });
        }
        continue;
      }
      const value = valueForInput(input, label);
      const askAIFirst = shouldAskAIForField(label);
      if (isConfidentValue(value) && !askAIFirst) {
        setNativeValue(input, value);
        filled.push({ field: label.slice(0, 80), value: value.slice(0, 120) });
        continue;
      }
      const fallbackValue = semanticFallbackValue(label, value);
      pending.push({
        id: `q${pending.length}`,
        label,
        type: input.tagName.toLowerCase() === "textarea" ? "textarea" : "text",
        options: undefined,
        apply: (answer) => {
          const next = usableAIAnswer(label, answer) || fallbackValue;
          if (!next) return null;
          setNativeValue(input, next);
          return String(next).slice(0, 120);
        }
      });
    }

    const selects = Array.from(document.querySelectorAll("select")).filter(visible).filter((field) => !isBotTrapField(field));
    for (const select of selects) {
      const label = fieldLabel(select);
      const selectedText = clean(select.selectedOptions?.[0]?.textContent || "");
      if (select.value && !/select|choose|any/i.test(selectedText)) continue;
      const optionEls = Array.from(select.options).filter((item) => item.value && !item.disabled);
      if (!optionEls.length) continue;
      const knownValue = valueForInput(select, label);
      const askAIFirst = shouldAskAIForField(label);
      const fallbackValue = askAIFirst ? semanticFallbackValue(label, knownValue) : isConfidentValue(knownValue) ? knownValue : "";
      const knownMatch = matchSelectOption(optionEls, fallbackValue || knownValue);
      if (knownMatch && !askAIFirst) {
        select.value = knownMatch.value;
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
        filled.push({ field: label.slice(0, 80), value: clean(knownMatch.textContent || knownMatch.value).slice(0, 120) });
        continue;
      }
      pending.push({
        id: `q${pending.length}`,
        label,
        type: "select",
        options: optionEls.map((item) => clean(item.textContent || item.value)),
        apply: (answer) => {
          const match = matchSelectOption(optionEls, answer) || knownMatch;
          if (!match) return null;
          select.value = match.value;
          select.dispatchEvent(new Event("input", { bubbles: true }));
          select.dispatchEvent(new Event("change", { bubbles: true }));
          return clean(match.textContent || match.value).slice(0, 120);
        }
      });
    }

    const radioGroups = new Map();
    Array.from(document.querySelectorAll("input[type='radio']")).filter(visible).filter((field) => !isBotTrapField(field)).forEach((radio) => {
      const name = radio.name || radio.getAttribute("aria-label") || radio.id || Math.random().toString(36);
      radioGroups.set(name, [...(radioGroups.get(name) || []), radio]);
    });
    for (const radios of radioGroups.values()) {
      if (radios.some((radio) => radio.checked)) continue;
      const groupRoot = radios[0].closest("fieldset, .form-field, .field, .application-question") || radios[0].parentElement || document.body;
      const legend = clean(groupRoot.querySelector?.("legend")?.innerText || "");
      const question = clean([legend, groupRoot.innerText, radios.map(fieldLabel).join(" ")].filter(Boolean).join(" "));
      const opts = radios.map((radio) => ({
        input: radio,
        label: clean(radio.closest("label")?.innerText || radio.getAttribute("aria-label") || radio.value || fieldLabel(radio)),
        value: radio.value
      }));
      const knownValue = valueForInput(radios[0], question);
      const askAIFirst = shouldAskAIForField(question);
      const fallbackValue = askAIFirst ? semanticFallbackValue(question, knownValue) : isConfidentValue(knownValue) ? knownValue : "";
      const knownMatch = matchRadioOption(opts, fallbackValue || knownValue);
      if (knownMatch?.input && !knownMatch.input.disabled && !askAIFirst) {
        (knownMatch.input.closest("label") || knownMatch.input).click();
        filled.push({ field: question.slice(0, 80), value: clean(knownMatch.label || knownMatch.value).slice(0, 120) });
        continue;
      }
      pending.push({
        id: `q${pending.length}`,
        label: question,
        type: "radio",
        options: opts.map((option) => option.label || option.value),
        apply: (answer) => {
          const match = matchRadioOption(opts, answer) || knownMatch;
          if (!match?.input || match.input.disabled) return null;
          (match.input.closest("label") || match.input).click();
          return clean(match.label || match.value).slice(0, 120);
        }
      });
    }

    if (pending.length) {
      const answers = await askAI(pending.map(({ id, label, type, options }) => ({ id, label, type, options })));
      for (const item of pending) {
        const applied = await item.apply(usableAIAnswer(item.label, answers[item.id]));
        if (applied) filled.push({ field: item.label.slice(0, 80), value: applied });
      }
    }

    const consentCheckboxes = Array.from(document.querySelectorAll("input[type='checkbox']")).filter(visible).filter((field) => !isBotTrapField(field));
    for (const checkbox of consentCheckboxes) {
      if (checkbox.checked || checkbox.disabled) continue;
      const label = fieldLabel(checkbox);
      if (!/agree|acknowledge|consent|terms|privacy notice|privacy policy|confirm|certify|understand/i.test(label)) continue;
      if (isGuardedDecision(label)) continue;
      (checkbox.closest("label") || checkbox).click();
      filled.push({ field: label.slice(0, 80), value: "Checked" });
    }

    return filled;
  }

  function requiredBlockers() {
    const nativeRequired = Array.from(document.querySelectorAll("input[required], textarea[required], select[required], [aria-required='true']"));
    const successFactorsRequired = successFactorsPortal
      ? Array.from(document.querySelectorAll("label[for]"))
          .filter((label) => /\*/.test(label.innerText || "") || /required/i.test(label.className || ""))
          .map((label) => document.getElementById(label.getAttribute("for") || ""))
          .filter(Boolean)
      : [];
    return Array.from(new Set([...nativeRequired, ...successFactorsRequired]))
      .filter(visible)
      .filter((field) => !isBotTrapField(field))
      .map((input) => {
        const tag = input.tagName.toLowerCase();
        const type = (input.getAttribute("type") || "").toLowerCase();
        const label = clean(input.closest("fieldset")?.querySelector("legend")?.textContent) || fieldLabel(input) || "required field";
        if (type === "radio") {
          const group = Array.from(document.querySelectorAll("input[type='radio']")).filter((radio) => radio.name && radio.name === input.name && radio.form === input.form);
          if (!(group.length ? group : [input]).some((radio) => radio.checked)) return label;
          return "";
        }
        if (type === "checkbox" && !input.checked) return label;
        if (type === "file" && !input.files?.length) return label;
        if (isAriaCombobox(input) && comboboxHasSelection(input)) return "";
        if (tag === "select" && !input.value) return label;
        if (type !== "checkbox" && type !== "radio" && type !== "file" && !clean(input.value)) return label;
        return "";
      })
      .filter(Boolean)
      .filter((label, index, labels) => labels.indexOf(label) === index)
      .slice(0, 10);
  }

  const filledFields = [];
  let resumeUpload = { uploaded: false, reason: "Resume upload was not attempted." };
  let submitAttempts = 0;

  function securityGateResult(gate) {
    return {
      status: "needs_user_info",
      message: gate?.message || "The employer portal needs your input before CareerPilot can continue.",
      evidence: {
        portal,
        reachedUrl: window.location.href,
        filledFields,
        resumeUpload,
        companion: "chrome_extension",
        reason: gate?.reason || "portal_security_gate",
        gateKind: gate?.kind || "security",
        handoff: {
          kind: "portal_login",
          portal,
          url: window.location.href,
          reason: gate?.handoffReason || "Complete the employer portal security step in the opened tab.",
          actionLabel: "Open employer portal"
        }
      }
    };
  }

  try {
    await delay(1000);
    await dismissNonApplicationPrompts();
    clearBotTrapFields();
    const entry = isSuccessFactorsApplicationPage() ? null : findApplicationEntryControl(true);
    if (entry) {
      await activateApplicationEntryControl(entry, 1800);
    }

    for (let step = 0; step < 9; step += 1) {
      await dismissNonApplicationPrompts();
      clearBotTrapFields();
      if (hasClosedApplicationSignal()) {
        return {
          status: "failed",
          message: "This employer is no longer accepting applications for this job.",
          evidence: { portal, reachedUrl: window.location.href, reason: "applications_closed", textSnippet: pageText().slice(0, 900), filledFields, resumeUpload, companion: "chrome_extension" }
        };
      }
      if (hasSubmittedSignal()) {
        return {
          status: "submitted",
          confirmationNumber: `CP-PORTAL-${Date.now()}`,
          message: "CareerPilot verified that the employer portal already shows this application as submitted.",
          evidence: { portal, reachedUrl: window.location.href, confirmationText: pageText().slice(0, 500), filledFields, resumeUpload, companion: "chrome_extension" }
        };
      }
      const identityBlocker = portalIdentityBlocker();
      if (identityBlocker) {
        return {
          status: "needs_user_info",
          message: `The employer portal needs your input: ${identityBlocker}`,
          evidence: {
            portal,
            reachedUrl: window.location.href,
            filledFields,
            resumeUpload,
            companion: "chrome_extension",
            reason: "portal_identity_gate",
            blocker: identityBlocker,
            handoff: {
              kind: "portal_login",
              portal,
              url: window.location.href,
              reason: identityBlocker,
              actionLabel: "Open employer portal"
            }
          }
        };
      }
      const securityGate = portalSecurityGate();
      if (securityGate) return securityGateResult(securityGate);
      if (isSuccessFactorsSignInPage() && isLoginMode() && hasLoginFailure()) {
        const savedRegistration = await retrySavedPortalAccountRegistration();
        if (savedRegistration) return savedRegistration;
        const scopedAccount = isAlternateMode() ? await switchToScopedPortalAccount() : null;
        if (scopedAccount) return scopedAccount;
        return {
          status: "needs_user_info",
          message: "This employer account already exists, but its current password is different. Sign in once on the opened page, then rerun this job.",
          evidence: {
            portal,
            reachedUrl: window.location.href,
            filledFields,
            resumeUpload,
            companion: "chrome_extension",
            reason: "existing_portal_password_not_accepted",
            handoff: {
              kind: "portal_login",
              portal,
              url: window.location.href,
              reason: "The employer portal needs the password already set for this account.",
              actionLabel: "Sign in to employer portal"
            }
          }
        };
      }

      const beforeFillPlan = await planPortalAction("before_fill");
      let alternatePreparedThisPass = false;
      if (beforeFillPlan.action === "create_alternate_account") {
        const alternate = await switchToAlternatePortalAccount();
        if (!alternate?.alternateReady) return alternate;
        alternatePreparedThisPass = true;
      }
      if (beforeFillPlan.action === "wait_for_verification") {
        return securityGateResult(beforeFillPlan.securityGate || portalSecurityGate());
      }
      if (beforeFillPlan.action === "create_account") {
        const createAccount = findControl(/^create (?:an? )?account$|register|sign up|new account/i);
        if (createAccount) {
          if (successFactorsPortal) sessionSet("careerpilot:successfactors:mode", "create");
          activateControl(createAccount);
          await delay(1800);
          continue;
        }
      }
      if (beforeFillPlan.action === "sign_in_existing_account" && !alternatePreparedThisPass) {
        return switchToExistingPortalAccount("successfactors_existing_account");
      }

      const openedAccountCreation = await enterAccountCreationIfNeeded();
      if (openedAccountCreation && !isAccountCreationPage()) {
        return continuationResult("successfactors_create_account");
      }

      if (isSuccessFactorsApplicationPage()) {
        const expandAll = findControl(/^expand all sections$/i);
        if (expandAll) {
          expandAll.click();
          await delay(500);
        }
      }

      filledFields.push(...(await fillFields()));
      const upload = await attachResume();
      if (upload.blocked) return {
        status: "needs_user_info",
        message: upload.reason,
        evidence: { portal, reachedUrl: window.location.href, reason: "resume_upload_not_verified", resumeUpload: upload, filledFields, companion: "chrome_extension" }
      };
      if (upload.uploaded) resumeUpload = upload;
      const aiPlan = await applyPortalPlan("after_fill");
      if (aiPlan.filled.length) filledFields.push(...aiPlan.filled);
      if (aiPlan.resumeUpload?.uploaded) resumeUpload = aiPlan.resumeUpload;
      await delay(700);
      if (aiPlan.nextAction === "pause_needs_review") {
        return {
          status: "needs_user_info",
          message: aiPlan.reason || "CareerPilot needs your review before it can continue this employer portal form.",
          evidence: {
            portal,
            reachedUrl: window.location.href,
            filledFields,
            skippedFields: aiPlan.skipped,
            resumeUpload,
            companion: "chrome_extension",
            reason: "portal_ai_review_needed",
            handoff: {
              kind: "portal_login",
              portal,
              url: window.location.href,
              reason: aiPlan.reason || "Review the employer portal prompt in the opened tab.",
              actionLabel: "Open employer portal"
            }
          }
        };
      }

      if (!successFactorsPortal && isAccountCreationPage()) {
        const createAccount = findControls(/^create (?:an? )?account$|^register$|^sign up$/i)
          .find((control) => !/already have|sign in|log in|forgot|reset/i.test(clean(control.parentElement?.innerText || controlText(control))));
        if (createAccount) {
          const blockers = requiredBlockers();
          if (blockers.length) {
            return {
              status: "needs_user_info",
              message: `The employer account form still needs: ${blockers.join("; ")}.`,
              evidence: { portal, reachedUrl: window.location.href, blockers, filledFields, resumeUpload, companion: "chrome_extension", reason: "portal_account_validation" }
            };
          }
          clearBotTrapFields();
          activateControl(createAccount);
          await delay(2500);
          const accountSecurityGate = portalSecurityGate();
          if (accountSecurityGate) return securityGateResult(accountSecurityGate);
          if (hasValidationError()) {
            const nextBlockers = requiredBlockers();
            return {
              status: "needs_user_info",
              message: nextBlockers.length
                ? `The employer account form still needs: ${nextBlockers.join("; ")}.`
                : "The employer rejected part of the account form. Review the highlighted field in the opened tab.",
              evidence: { portal, reachedUrl: window.location.href, blockers: nextBlockers, textSnippet: pageText().slice(0, 900), filledFields, resumeUpload, companion: "chrome_extension", reason: "portal_account_validation" }
            };
          }
          continue;
        }
      }

      if (isSuccessFactorsCreatePage()) {
        const accepted = await acceptSuccessFactorsPrivacy();
        if (!accepted) {
          return {
            status: "needs_user_info",
            message: "CareerPilot filled the SuccessFactors account form, but the required privacy acknowledgement did not open correctly.",
            evidence: { portal, reachedUrl: window.location.href, filledFields, resumeUpload, companion: "chrome_extension", reason: "successfactors_privacy_acknowledgement" }
          };
        }
        const createAccount = findControl(/^create account$/i);
        if (createAccount) {
          sessionSet("careerpilot:successfactors:mode", isAlternateMode() ? "alternate_login" : "login");
          activateControl(createAccount);
          await delay(2500);
          if (accountAlreadyExists()) {
            if (isAlternateMode() && sessionGet("careerpilot:portal:saved-registration-retry") === "true") {
              const scopedAccount = await switchToScopedPortalAccount();
              if (scopedAccount) return scopedAccount;
            }
            return switchToExistingPortalAccount(isAlternateMode()
              ? "successfactors_alias_account_exists"
              : "successfactors_existing_account");
          }
          const accountSecurityGate = portalSecurityGate();
          if (accountSecurityGate) return securityGateResult(accountSecurityGate);
          if (hasValidationError()) {
            const blockers = requiredBlockers();
            return {
              status: "needs_user_info",
              message: blockers.length
                ? `The employer account form still needs: ${blockers.join("; ")}.`
                : "The employer rejected part of the account form. Review the highlighted field in the opened tab.",
              evidence: { portal, reachedUrl: window.location.href, blockers, textSnippet: pageText().slice(0, 900), filledFields, resumeUpload, companion: "chrome_extension", reason: "portal_account_validation" }
            };
          }
          return continuationResult("successfactors_account_submitted");
        }
      }

      if (isSuccessFactorsSignInPage() && isLoginMode()) {
        const signIn = findControl(/^sign in$/i);
        if (signIn) {
          activateControl(signIn);
          await delay(2500);
          if (hasLoginFailure()) {
            const savedRegistration = await retrySavedPortalAccountRegistration();
            if (savedRegistration) return savedRegistration;
            const scopedAccount = isAlternateMode() ? await switchToScopedPortalAccount() : null;
            if (scopedAccount) return scopedAccount;
            return {
              status: "needs_user_info",
              message: "The employer portal did not accept the saved account password. Use Forgot password on the opened page, then rerun this job.",
              evidence: { portal, reachedUrl: window.location.href, filledFields, resumeUpload, companion: "chrome_extension", reason: "existing_portal_password_not_accepted" }
            };
          }
          return continuationResult("successfactors_login_submitted");
        }
      }

      const afterFillPlan = await planPortalAction("after_fill");
      if (afterFillPlan.action === "sign_in_existing_account") {
        return switchToExistingPortalAccount("successfactors_existing_account_after_fill");
      }
      if (afterFillPlan.action === "wait_for_verification") {
        return securityGateResult(afterFillPlan.securityGate || portalSecurityGate());
      }

      const missingAnswers = requiredBlockers();
      if (missingAnswers.length) {
        return {
          status: "needs_user_info",
          message: `Please review the unanswered required fields: ${missingAnswers.join("; ")}.`,
          evidence: { portal, reachedUrl: window.location.href, blockers: missingAnswers, filledFields, resumeUpload, companion: "chrome_extension", reason: "required_answers_missing" }
        };
      }

      const plannedContinue = aiPlan.nextAction === "continue_application" ? continueControlFromPlan(aiPlan) : null;
      if (plannedContinue) {
        activateControl(plannedContinue);
        await delay(1800);
        continue;
      }

      const applicationEntry = isSuccessFactorsApplicationPage() ? null : findApplicationEntryControl(false);
      if (applicationEntry) {
        await activateApplicationEntryControl(applicationEntry, 1600);
        continue;
      }

      const submit = findSubmitControl() || (aiPlan.nextAction === "submit_application" ? submitControlFromPlan(aiPlan) : null);
      if (submit) {
        const blockers = requiredBlockers();
        if (blockers.length) {
          return {
            status: "needs_user_info",
            message: `CareerPilot filled what it could, but ${blockers.length} required field${blockers.length === 1 ? "" : "s"} still need review.`,
            evidence: { portal, reachedUrl: window.location.href, blockers, filledFields, resumeUpload, companion: "chrome_extension", handoff: { kind: "portal_login", portal, url: window.location.href, reason: "Required fields still need review.", actionLabel: "Open employer portal" } }
          };
        }
        submitAttempts += 1;
        activateControl(submit);
        // Submission can take several seconds. Never click again merely
        // because the form changed or a short fixed delay elapsed.
        const confirmationDeadline = Date.now() + 20000;
        while (Date.now() < confirmationDeadline) {
          if (hasSubmittedSignal() || hasValidationError() || hasSecurityBlock()) break;
          await delay(300);
        }
        if (hasSubmittedSignal()) {
          return {
            status: "submitted",
            confirmationNumber: `CP-PORTAL-${Date.now()}`,
            message: "CareerPilot submitted the employer portal application and saw a confirmation.",
            evidence: { portal, reachedUrl: window.location.href, confirmationText: pageText().slice(0, 500), filledFields, resumeUpload, companion: "chrome_extension" }
          };
        }
        if (hasValidationError() && submitAttempts < 2) continue;
        if (hasSecurityBlock()) return securityGateResult(portalSecurityGate());
        const remaining = requiredBlockers();
        if (remaining.length) {
          return {
            status: "needs_user_info",
            message: `The employer portal still needs: ${remaining.join("; ")}.`,
            evidence: { portal, reachedUrl: window.location.href, blockers: remaining, filledFields, resumeUpload, companion: "chrome_extension" }
          };
        }
        return {
          status: "failed",
          message: hasValidationError() ? "The employer portal showed validation errors after submit." : "CareerPilot clicked submit but could not verify a confirmation page.",
          evidence: { portal, reachedUrl: window.location.href, textSnippet: pageText().slice(0, 900), filledFields, resumeUpload, companion: "chrome_extension", reason: "submission_not_verified" }
        };
      }

      const nextEntry = findApplicationEntryControl(false);
      if (nextEntry) {
        await activateApplicationEntryControl(nextEntry, 1600);
        continue;
      }
      const next = findControl(/save and continue|next|continue|review|create account|register/i);
      if (!next) break;
      activateControl(next);
      await delay(1600);
    }

    return {
      status: "failed",
      message: "CareerPilot opened the employer portal and filled what it could, but could not reach a verified submit step.",
      evidence: { portal, reachedUrl: window.location.href, textSnippet: pageText().slice(0, 900), filledFields, resumeUpload, companion: "chrome_extension", reason: "submit_step_not_found" }
    };
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error ? error.message : "CareerPilot could not finish the employer portal form.",
      evidence: { portal, reachedUrl: window.location.href, filledFields, resumeUpload, companion: "chrome_extension" }
    };
  }
}

async function applyExternalPortal(tab, job, fallbackUrl) {
  let targetTab = tab;
  if (!targetTab?.id && fallbackUrl) targetTab = await chrome.tabs.create({ url: fallbackUrl, active: true });
  if (!targetTab?.id) {
    return {
      status: "needs_user_info",
      message: "CareerPilot opened LinkedIn but could not find the employer application tab.",
      evidence: { portal: "external", url: fallbackUrl, companion: "chrome_extension" }
    };
  }

  await chrome.tabs.update(targetTab.id, { active: true }).catch(() => null);
  await waitForTab(targetTab.id);
  targetTab = await waitForExternalUrlInTab(targetTab.id);
  const normalizedTargetUrl = reusableExternalPortalUrl(targetTab?.url || fallbackUrl || "");
  if (targetTab?.id && normalizedTargetUrl && normalizedTargetUrl !== (targetTab.url || "")) {
    targetTab = await chrome.tabs.update(targetTab.id, { active: true, url: normalizedTargetUrl }).catch(() => targetTab);
    await waitForTab(targetTab.id);
    targetTab = await waitForExternalUrlInTab(targetTab.id);
  }
  if (!targetTab?.id) {
    return {
      status: "needs_user_info",
      message: "CareerPilot opened the employer portal, but the browser tab closed before it could be checked.",
      evidence: { portal: "external", url: fallbackUrl, companion: "chrome_extension" }
    };
  }
  if (!isExternalApplyUrl(targetTab.url || fallbackUrl)) {
    return {
      status: "needs_user_info",
      message: "CareerPilot could not reach the employer application page for this job, so it paused for your review.",
      evidence: {
        portal: "external",
        url: targetTab.url || fallbackUrl,
        companion: "chrome_extension",
        handoff: {
          kind: "portal_login",
          portal: "external",
          url: targetTab.url || fallbackUrl || job.url || "",
          reason: "The employer application page did not finish loading.",
          actionLabel: "Open employer portal"
        }
      }
    };
  }
  let lastExecutionError = null;
  let lastContinuation = null;
  let activeFrameId = 0;
  let lastFrameDiagnostics = [];
  const continuationCounts = new Map();
  for (let navigationPass = 0; navigationPass < 14; navigationPass += 1) {
    if (await isStopRequested(job.__careerpilotRunId || "")) {
      return {
        status: "cancelled",
        message: "Batch stopped before CareerPilot submitted this application.",
        evidence: { portal: "external", url: targetTab.url || fallbackUrl, companion: "chrome_extension", stopped: true }
      };
    }
    const beforeUrl = targetTab.url || fallbackUrl || "";
    let shouldContinue = false;
    try {
      const executions = await chrome.scripting.executeScript({
        target: { tabId: targetTab.id, frameIds: [activeFrameId] },
        func: runGenericPortalApply,
        args: [job]
      });
      lastExecutionError = null;
      const execution = executions.find((item) => item.frameId === activeFrameId) || executions[0];
      if (execution?.result?.status) {
        if (execution.result.status === "failed" && execution.result.evidence?.reason === "submit_step_not_found") {
          lastFrameDiagnostics = await inspectPortalFrames(targetTab.id);
          const betterFrame = lastFrameDiagnostics.find((item) => item.frameId !== activeFrameId && (item.score || 0) > 8);
          if (betterFrame) {
            activeFrameId = betterFrame.frameId;
            shouldContinue = true;
          } else {
            return execution.result;
          }
        } else {
          return execution.result;
        }
      }
      if (execution?.result?.continueNavigation) {
        lastContinuation = execution.result;
        shouldContinue = true;
        const continuationKey = `${execution.result.reason || "continue"}|${execution.result.pageState || "unknown"}`;
        const continuationCount = (continuationCounts.get(continuationKey) || 0) + 1;
        continuationCounts.set(continuationKey, continuationCount);
        if (continuationCount >= 3) {
          const action = execution.result.reason === "successfactors_account_submitted"
            ? "account creation"
            : execution.result.reason === "successfactors_login_submitted"
              ? "sign-in"
              : "the last action";
          return {
            status: "needs_user_info",
            message: `The employer portal did not respond after CareerPilot attempted ${action}. Review the message shown in the opened tab.`,
            evidence: {
              portal: "external",
              url: targetTab.url || fallbackUrl,
              companion: "chrome_extension",
              reason: "portal_action_not_acknowledged",
              lastContinuation
            }
          };
        }
      }
      if (!execution?.result?.status && !execution?.result?.continueNavigation) {
        lastFrameDiagnostics = await inspectPortalFrames(targetTab.id);
        const bestFrame = lastFrameDiagnostics.find((item) => (item.score || 0) > 8);
        if (bestFrame && bestFrame.frameId !== activeFrameId) {
          activeFrameId = bestFrame.frameId;
          shouldContinue = true;
        }
      }
    } catch (error) {
      lastExecutionError = error;
      if (activeFrameId !== 0) {
        activeFrameId = 0;
        shouldContinue = true;
      }
    }

    await waitForTab(targetTab.id);
    await new Promise((resolve) => setTimeout(resolve, 900));
    if (await isStopRequested(job.__careerpilotRunId || "")) {
      return {
        status: "cancelled",
        message: "Batch stopped before CareerPilot submitted this application.",
        evidence: { portal: "external", url: targetTab.url || fallbackUrl, companion: "chrome_extension", stopped: true }
      };
    }
    const refreshedTab = await chrome.tabs.get(targetTab.id).catch(() => null);
    if (!refreshedTab?.id) break;
    targetTab = refreshedTab;
    const afterUrl = targetTab.url || targetTab.pendingUrl || "";
    if (shouldContinue || afterUrl !== beforeUrl || navigationPass < 3) continue;
    break;
  }

  if (lastExecutionError) {
    return {
      status: "failed",
      message: "CareerPilot opened the employer portal, but Chrome could not continue assisting on this page.",
      evidence: {
        portal: "external",
        url: targetTab.url || fallbackUrl,
        companion: "chrome_extension",
        error: lastExecutionError instanceof Error ? lastExecutionError.message : String(lastExecutionError),
        reason: "portal_page_connection_lost"
      }
    };
  }

  return {
    status: "needs_user_info",
    message: lastContinuation
      ? "CareerPilot moved through the employer portal, but the next page did not become ready. Continue from the opened tab."
      : "CareerPilot opened the employer portal, but the page did not return a readable application state.",
    evidence: {
      portal: "external",
      url: targetTab.url || fallbackUrl,
      companion: "chrome_extension",
      reason: lastContinuation ? "portal_continuation_stalled" : "portal_result_missing",
      lastContinuation,
      frameDiagnostics: lastFrameDiagnostics
    }
  };
}

async function applyJob(job) {
  const directPortalUrl = reusableExternalPortalUrl(job.externalApplyUrl || "");
  job.url = canonicalLinkedInJobUrl(job.url);

  if (directPortalUrl && job.method !== "easy_apply") {
    const tab = await chrome.tabs.create({ url: directPortalUrl, active: true });
    await setState({ currentTabId: tab.id || null });
    return applyExternalPortal(tab, job, directPortalUrl);
  }

  if (!job.url || !job.url.includes("linkedin.com/jobs/")) {
    const tab = await chrome.tabs.create({ url: job.url || APP_URL_DEFAULT, active: true });
    await setState({ currentTabId: tab.id || null });
    return applyExternalPortal(tab, job, job.url);
  }

  const existingApplication = await findOpenLinkedInApplicationTab(null, job.url, 1200);
  if (existingApplication.tab?.id) {
    await chrome.tabs.update(existingApplication.tab.id, { active: true }).catch(() => null);
    await setState({ currentTabId: existingApplication.tab.id });
    const bridge = await ensureCurrentLinkedInBridge(existingApplication.tab.id);
    if (!bridge.reloaded) {
      const continued = await sendTabMessageWithRetry(existingApplication.tab.id, { type: "CONTINUE_LINKEDIN_EASY_APPLY", job }).catch(() => null);
      if (continued?.status) return continued;
    }
  }

  const tab = await focusOrCreate(job.url, { reuseExact: true });
  if (!tab.id) throw new Error("Could not open LinkedIn tab.");
  await setState({ currentTabId: tab.id });
  await waitForTab(tab.id);
  await ensureCurrentLinkedInBridge(tab.id);
  let externalTabPromise = waitForExternalApplicationTab(tab.id);
  let result = await sendTabMessageWithRetry(tab.id, { type: "APPLY_LINKEDIN_JOB", job });

  if (result?.evidence?.reason === "apply_control_not_found") {
    // LinkedIn occasionally reports the tab as loaded before the job details
    // React tree has mounted. A clean reload gives that page one recovery pass.
    await chrome.tabs.reload(tab.id).catch(() => null);
    await waitForTab(tab.id);
    await new Promise((resolve) => setTimeout(resolve, 1400));
    externalTabPromise = waitForExternalApplicationTab(tab.id);
    result = await sendTabMessageWithRetry(tab.id, { type: "APPLY_LINKEDIN_JOB", job });
  }

  if (result?.status === "linkedin_easy_apply_opened") {
    const externalTab = (await Promise.race([
      externalTabPromise,
      new Promise((resolve) => setTimeout(() => resolve(null), 1200))
    ])) || (await findExternalTabByOpener(tab.id));
    if (externalTab?.id) return applyExternalPortal(externalTab, job, externalTab.url || externalTab.pendingUrl || "");
  }

  if (result?.evidence?.reason === "apply_control_not_found") {
    const routedResult = await tryOfficialLinkedInApplyRoutes(tab, job);
    if (routedResult?.status) return routedResult;
  }

  const easyApplyRoute = [result?.externalUrl, result?.evidence?.externalUrl]
    .find((url) => /linkedin\.com\/jobs\/view\/.*\/apply\/?[^#]*openSDUIApplyFlow=true/i.test(String(url || "")));
  if ((result?.status === "apply_click_no_effect" || result?.status === "continue_external_apply") && easyApplyRoute) {
    // LinkedIn now exposes Easy Apply as an SDUI route. In some Chrome builds
    // clicking the link updates neither the URL nor the modal, while navigating
    // to the exact same official route mounts the application reliably.
    await chrome.tabs.update(tab.id, { active: true, url: easyApplyRoute });
    await waitForTab(tab.id);
    await ensureCurrentLinkedInBridge(tab.id);
    const opened = await waitForLinkedInEasyApplyForm(tab.id, 20000);
    if (opened?.open) {
      const routedResult = await sendTabMessageWithRetry(tab.id, { type: "CONTINUE_LINKEDIN_EASY_APPLY", job }).catch(() => null);
      if (routedResult?.status) return routedResult;
    }
  }

  if (job.method === "easy_apply" && ["apply_click_no_effect", "continue_external_apply"].includes(result?.status || "")) {
    const routedResult = await tryOfficialLinkedInApplyRoutes(tab, job);
    if (routedResult?.status && routedResult.status !== "linkedin_easy_apply_not_found") return routedResult;
  }

  if (result?.evidence?.reason === "apply_control_not_found" && directPortalUrl) {
    const portalTab = await chrome.tabs.create({ url: directPortalUrl, active: true });
    await setState({ currentTabId: portalTab.id || tab.id });
    return applyExternalPortal(portalTab, job, directPortalUrl);
  }

  const confirmedExternalUrl = [result?.externalUrl, result?.evidence?.externalUrl, directPortalUrl]
    .map((url) => externalPortalUrl(url || ""))
    .find(Boolean) || "";
  if ((result?.status === "continue_external_apply" || result?.status === "apply_click_no_effect") && confirmedExternalUrl) {
    const currentTab = await chrome.tabs.get(tab.id).catch(() => null);
    const externalTab = result?.evidence?.externalApplyAttempted === false
      ? null
      : ((await externalTabPromise) || (await findExternalTabByOpener(tab.id)));
    const targetTab = externalTab || (isExternalApplyUrl(currentTab?.url) ? currentTab : null);
    return applyExternalPortal(targetTab, job, confirmedExternalUrl || targetTab?.url || "");
  }

  if (result?.status === "continue_external_apply" || result?.status === "apply_click_no_effect") {
    // Some LinkedIn applications mount several seconds after the Apply click.
    // Keep observing the same tab before deciding that nothing opened.
    const openApplication = await findOpenLinkedInApplicationTab(tab.id, job.url);
    if (openApplication.tab?.id) {
      await setState({ currentTabId: openApplication.tab.id });
      await chrome.tabs.update(openApplication.tab.id, { active: true }).catch(() => null);
      const dialogRecovery = await sendTabMessageWithRetry(openApplication.tab.id, { type: "CONTINUE_LINKEDIN_EASY_APPLY", job }).catch(() => null);
      if (dialogRecovery?.status && dialogRecovery.status !== "linkedin_easy_apply_not_found") return dialogRecovery;
    }
    const currentTab = await chrome.tabs.get(tab.id).catch(() => null);
    const externalTab = (await externalTabPromise) || (await findExternalTabByOpener(tab.id));
    const externalUrl = confirmedExternalUrl;
    const targetTab = externalTab || (isExternalApplyUrl(currentTab?.url) ? currentTab : null);
    if (targetTab || externalUrl) {
      return applyExternalPortal(targetTab, job, externalUrl || targetTab?.url || "");
    }
    const linkedInRecovery = await sendTabMessageWithRetry(openApplication.tab?.id || tab.id, { type: "CONTINUE_LINKEDIN_EASY_APPLY", job }).catch(() => null);
    if (linkedInRecovery?.status && linkedInRecovery.status !== "linkedin_easy_apply_not_found") {
      return linkedInRecovery;
    }
    return {
      status: "needs_user_info",
      message: linkedInRecovery?.message || "CareerPilot clicked Apply on LinkedIn, but could not locate the open application tab.",
      evidence: {
        portal: "linkedin",
        url: job.url,
        companion: "chrome_extension",
        reason: linkedInRecovery?.evidence?.reason || "application_tab_not_found",
        tabDiagnostics: openApplication.diagnostics,
        handoff: {
          kind: "portal_login",
          portal: "linkedin",
          url: job.url,
          reason: "LinkedIn did not open an application form after CareerPilot clicked Apply.",
          actionLabel: "Open LinkedIn job"
        }
      }
    };
  }
  if (!result?.status) {
    return {
      status: "needs_user_info",
      message: "LinkedIn opened, but CareerPilot could not confirm submission from the page.",
      evidence: { portal: "linkedin", url: job.url, companion: "chrome_extension" }
    };
  }
  return result;
}

async function startBatch(payload = {}, signal) {
  const runId = payload.runId || `chrome-${Date.now()}`;
  const state = await setState({
    appUrl: cleanAppUrl(payload.appUrl),
    token: payload.token || (await getState()).token,
    active: true,
    currentRunId: runId,
    currentJobId: "",
    currentTabId: null,
    excludedJobIds: [],
    stopRequestedRunId: "",
    currentTotal: Number(payload.total || 1),
    currentCompleted: 0,
    currentSubmitted: 0,
    currentNeedsInfo: 0,
    currentFailed: 0
  });
  const appUrl = cleanAppUrl(state.appUrl);
  const token = state.token;
  if (!token) throw new Error("CareerPilot token is missing. Press Start companion again.");

  const jobsUrl = new URL(`${appUrl}/api/autopilot/companion/jobs`);
  jobsUrl.searchParams.set("runId", runId);
  jobsUrl.searchParams.set("limit", String(payload.limit || payload.total || 10));

  await broadcast("CAREERPILOT_BATCH_PROGRESS", progressPayload({
    runId,
    total: Number(payload.total || 1),
    completed: 0,
    submitted: 0,
    needsInfo: 0,
    failed: 0,
    status: "running",
    message: `CareerPilot companion v${EXTENSION_VERSION} is checking the approved queue.`
  }));

  let response;
  try {
    response = await fetchWithTimeout(jobsUrl.toString(), { credentials: "include", headers: { Authorization: `Bearer ${token}` }, signal }, 20000);
  } catch (error) {
    if (signal?.aborted || await isStopRequested(runId)) {
      return broadcastStopped(runId, {
        total: Number(payload.total || 1),
        completed: 0,
        submitted: 0,
        needsInfo: 0,
        failed: 0
      });
    }
    throw new Error(isAbortError(error) ? "CareerPilot could not load the approved jobs before the connection timed out." : String(error));
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    await setState({ token: "", active: false, lastRunId: runId });
    throw new Error("CareerPilot companion token expired or was created for a different domain. Reload CareerPilot, then click Approve & Start again.");
  }
  if (!response.ok) {
    throw new Error(data.error || `CareerPilot could not load the approved jobs (HTTP ${response.status}). Check that the website is deployed and try Approve & Start again.`);
  }

  const jobs = Array.isArray(data.jobs) ? data.jobs : [];
  if (!jobs.length) {
    await setState({ active: false, lastRunId: runId });
    await broadcast("CAREERPILOT_BATCH_PROGRESS", progressPayload({
      runId,
      total: 0,
      completed: 0,
      submitted: 0,
      needsInfo: 0,
      failed: 0,
      status: "complete",
      message: data.message || "No approved jobs are waiting for the Chrome companion."
    }));
    return { ok: true, runId, jobCount: 0 };
  }

  const total = jobs.length;
  let completed = 0;
  let submitted = 0;
  let needsInfo = 0;
  let failed = 0;

  for (const job of jobs) {
    if (await isStopRequested(runId)) {
      return broadcastStopped(runId, { total, completed, submitted, needsInfo, failed });
    }
    if (await isJobExcluded(job.id)) {
      completed += 1;
      await setState({ currentCompleted: completed });
      await broadcast("CAREERPILOT_BATCH_PROGRESS", progressPayload({
        runId,
        total,
        completed,
        submitted,
        needsInfo,
        failed,
        status: completed === total ? "complete" : "running",
        message: `Removed ${job.title || "a job"} from this batch.`
      }));
      continue;
    }

    await setState({ currentJobId: job.id, currentTabId: null });

    await broadcast("CAREERPILOT_BATCH_PROGRESS", progressPayload({
      runId,
      total,
      completed,
      submitted,
      needsInfo,
      failed,
      status: "running",
      message: jobDestinationMessage(job)
    }));

    let result;
    try {
      job.__careerpilotRunId = runId;
      await hydrateResumePdf(job, appUrl, signal);
      if (signal?.aborted || await isStopRequested(runId)) {
        return broadcastStopped(runId, { total, completed, submitted, needsInfo, failed });
      }
      let rawResult = await applyJob(job);
      if (rawResult?.status !== "submitted" && /linkedin\.com\/jobs\//i.test(job.url || "")) {
        const appliedProof = await verifyLinkedInAppliedHistory(job);
        if (appliedProof) {
          rawResult = {
            status: "submitted",
            confirmationNumber: `CP-LI-HISTORY-${Date.now()}`,
            message: "CareerPilot verified this submission in LinkedIn's Applied jobs history.",
            evidence: {
              portal: "linkedin",
              url: job.url,
              companion: "chrome_extension",
              verification: "linkedin_applied_history",
              appliedProof,
              previousResult: rawResult?.evidence || null
            }
          };
        }
      }
      if (await isJobExcluded(job.id)) {
        completed += 1;
        await setState({ currentCompleted: completed, currentJobId: "", currentTabId: null });
        await broadcast("CAREERPILOT_BATCH_PROGRESS", progressPayload({
          runId,
          total,
          completed,
          submitted,
          needsInfo,
          failed,
          status: completed === total ? "complete" : "running",
          message: `Removed ${job.title || "a job"} from this batch.`
        }));
        continue;
      }
      if (rawResult?.status === "cancelled" || await isStopRequested(runId)) {
        return broadcastStopped(runId, { total, completed, submitted, needsInfo, failed });
      }
      result = normalizeJobResult(rawResult, job);
    } catch (error) {
      result = {
        status: "failed",
        message: error instanceof Error ? error.message : "CareerPilot extension could not complete this job.",
        evidence: { companion: "chrome_extension", url: job.url }
      };
    }

    completed += 1;
    if (result.status === "submitted") submitted += 1;
    else if (result.status === "needs_user_info") needsInfo += 1;
    else failed += 1;

    await setState({
      currentJobId: "",
      currentTabId: null,
      currentTotal: total,
      currentCompleted: completed,
      currentSubmitted: submitted,
      currentNeedsInfo: needsInfo,
      currentFailed: failed
    });

    await callback(data.callbackUrl, token, {
      runId,
      applicationId: job.applicationId,
      status: result.status,
      message: result.message,
      confirmationNumber: result.confirmationNumber,
      evidence: result.evidence || { companion: "chrome_extension", url: job.url }
    }).catch((error) => {
      failed += result.status === "failed" ? 0 : 1;
      console.warn("CareerPilot callback failed", error);
    });

    if (await isStopRequested(runId)) {
      return broadcastStopped(runId, { total, completed, submitted, needsInfo, failed });
    }

    await broadcast("CAREERPILOT_BATCH_PROGRESS", progressPayload({
      runId,
      total,
      completed,
      submitted,
      needsInfo,
      failed,
      status: completed === total ? "complete" : "running",
      message: batchMessageForResult(result, completed, total)
    }));
  }

  await setState({ active: false, currentRunId: "", currentJobId: "", currentTabId: null, stopRequestedRunId: "", excludedJobIds: [], lastRunId: runId });
  return { ok: true, runId, jobCount: jobs.length };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "STATUS") {
    getState().then((state) => {
      sendResponse({ ok: true, active: Boolean(state.active), appUrl: state.appUrl || APP_URL_DEFAULT, hasToken: Boolean(state.token) });
      if (state.token && !state.active) reconcileLinkedInAppliedJobs().catch(() => null);
    });
    return true;
  }

  if (message?.type === "CONNECT_COMPANION") {
    setState({ appUrl: cleanAppUrl(message.appUrl), token: message.token, active: false })
      .then((state) => {
        sendResponse({ ok: true, appUrl: state.appUrl, hasToken: Boolean(state.token) });
        if (state.token) reconcileLinkedInAppliedJobs().catch(() => null);
      })
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (message?.type === "OPEN_LINKEDIN") {
    focusOrCreate(message.url || LINKEDIN_HOME).then((tab) => sendResponse({ ok: true, tabId: tab.id })).catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (message?.type === "RESOLVE_ANSWERS") {
    resolveAnswers(message.payload || {})
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ answers: {} }));
    return true;
  }

  if (message?.type === "RESOLVE_PORTAL_ACCOUNT") {
    resolvePortalAccount(message.payload || {})
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ available: false }));
    return true;
  }

  if (message?.type === "START_BATCH") {
    if (activeBatchPromise) {
      sendResponse({ ok: true, alreadyRunning: true, message: "CareerPilot is already working through this batch." });
      return undefined;
    }
    const controller = new AbortController();
    activeBatchController = controller;
    const payload = message.payload || {};
    activeBatchPromise = startBatch(payload, controller.signal).catch((error) => {
      broadcast("CAREERPILOT_BATCH_PROGRESS", progressPayload({
        runId: payload?.runId || `chrome-${Date.now()}`,
        total: 1,
        completed: 1,
        submitted: 0,
        needsInfo: 0,
        failed: 1,
        status: "failed",
        message: error instanceof Error ? error.message : "Chrome companion failed to start."
      })).catch(() => null);
      return { ok: false, error: String(error) };
    }).finally(() => {
      if (activeBatchController === controller) activeBatchController = null;
      activeBatchPromise = null;
    });
    sendResponse({ ok: true, started: true, runId: payload?.runId || null });
    return undefined;
  }

  if (message?.type === "STOP_BATCH") {
    requestStopBatch(message.runId || message.payload?.runId || "")
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (message?.type === "REMOVE_JOB") {
    removeQueuedJob(message.jobId || message.payload?.jobId || "")
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }
});
