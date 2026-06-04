const LINKEDIN_HOME = "https://www.linkedin.com/feed/";

async function focusOrCreate(url) {
  const existing = await chrome.tabs.query({ url: ["https://www.linkedin.com/*"] });
  if (existing.length && existing[0].id) {
    await chrome.tabs.update(existing[0].id, { active: true, url });
    if (existing[0].windowId !== undefined) await chrome.windows.update(existing[0].windowId, { focused: true });
    return existing[0];
  }
  return chrome.tabs.create({ url, active: true });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "OPEN_LINKEDIN") {
    focusOrCreate(message.url || LINKEDIN_HOME).then((tab) => sendResponse({ ok: true, tabId: tab.id })).catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (message?.type === "START_BATCH") {
    chrome.storage.local.set({ lastBatchStart: new Date().toISOString(), lastBatchPayload: message.payload || {} });
    focusOrCreate(message.payload?.firstJobUrl || LINKEDIN_HOME).then((tab) => sendResponse({ ok: true, tabId: tab.id })).catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }
});
