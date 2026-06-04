const EXTENSION_VERSION = "0.1.0";

function sendToPage(type, payload = {}) {
  window.postMessage(
    {
      source: "careerpilot-extension",
      type,
      payload: {
        version: EXTENSION_VERSION,
        ...payload
      }
    },
    window.location.origin
  );
}

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data || {};
  if (data.source !== "careerpilot-web") return;

  if (data.type === "CAREERPILOT_EXTENSION_PING") {
    sendToPage("CAREERPILOT_EXTENSION_READY");
    return;
  }

  if (data.type === "CAREERPILOT_OPEN_LINKEDIN") {
    chrome.runtime.sendMessage({ type: "OPEN_LINKEDIN" });
    sendToPage("CAREERPILOT_LINKEDIN_OPENED");
    return;
  }

  if (data.type === "CAREERPILOT_START_BATCH") {
    chrome.runtime.sendMessage({ type: "START_BATCH", payload: data.payload || {} });
    sendToPage("CAREERPILOT_BATCH_STARTING");
  }
});

sendToPage("CAREERPILOT_EXTENSION_READY");
