const EXTENSION_VERSION = "0.1.1";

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

function sendRuntimeMessage(message, responseType) {
  chrome.runtime.sendMessage(message, (response) => {
    sendToPage(responseType, response || {});
  });
}

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data || {};
  if (data.source !== "careerpilot-web") return;

  if (data.type === "CAREERPILOT_EXTENSION_PING") {
    sendRuntimeMessage({ type: "STATUS" }, "CAREERPILOT_EXTENSION_READY");
    return;
  }

  if (data.type === "CAREERPILOT_OPEN_LINKEDIN") {
    sendRuntimeMessage({ type: "OPEN_LINKEDIN" }, "CAREERPILOT_LINKEDIN_OPENED");
    return;
  }

  if (data.type === "CAREERPILOT_CONNECT_COMPANION") {
    sendRuntimeMessage(
      {
        type: "CONNECT_COMPANION",
        appUrl: data.payload?.appUrl,
        token: data.payload?.token
      },
      "CAREERPILOT_COMPANION_CONNECTED"
    );
    return;
  }

  if (data.type === "CAREERPILOT_START_BATCH") {
    sendRuntimeMessage({ type: "START_BATCH", payload: data.payload || {} }, "CAREERPILOT_BATCH_STARTING");
  }
});

sendToPage("CAREERPILOT_EXTENSION_READY");

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "CAREERPILOT_BATCH_PROGRESS") {
    sendToPage("CAREERPILOT_BATCH_PROGRESS", message.payload || {});
  }
});
