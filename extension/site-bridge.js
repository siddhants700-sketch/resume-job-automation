const EXTENSION_VERSION = "0.5.12";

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

function sendRuntimeMessage(message, responseType, attempt = 0) {
  try {
    if (!chrome?.runtime?.sendMessage) {
      sendToPage(responseType, {
        ok: false,
        installed: true,
        error: "CareerPilot extension runtime is not available on this page."
      });
      return;
    }
    chrome.runtime.sendMessage(message, (response) => {
      const lastError = chrome.runtime.lastError;
      if (lastError) {
        if (attempt < 2 && /receiving end does not exist|message port closed/i.test(lastError.message || "")) {
          window.setTimeout(() => sendRuntimeMessage(message, responseType, attempt + 1), 350 * (attempt + 1));
          return;
        }
        sendToPage(responseType, {
          ok: false,
          installed: true,
          error: lastError.message || "CareerPilot extension runtime was not ready."
        });
        return;
      }
      sendToPage(responseType, { installed: true, ...(response || {}) });
    });
  } catch (error) {
    sendToPage(responseType, {
      ok: false,
      installed: true,
      error: error instanceof Error ? error.message : "CareerPilot extension bridge failed."
    });
  }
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
    return;
  }

  if (data.type === "CAREERPILOT_STOP_BATCH") {
    sendRuntimeMessage({ type: "STOP_BATCH", payload: data.payload || {} }, "CAREERPILOT_BATCH_STOPPED");
    return;
  }

  if (data.type === "CAREERPILOT_REMOVE_JOB") {
    sendRuntimeMessage({ type: "REMOVE_JOB", payload: data.payload || {} }, "CAREERPILOT_JOB_REMOVED");
  }
});

sendToPage("CAREERPILOT_EXTENSION_READY", { ok: true, installed: true });

try {
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "CAREERPILOT_BATCH_PROGRESS") {
      sendToPage("CAREERPILOT_BATCH_PROGRESS", message.payload || {});
    }
  });
} catch (error) {
  sendToPage("CAREERPILOT_EXTENSION_READY", {
    ok: false,
    installed: true,
    error: error instanceof Error ? error.message : "CareerPilot progress bridge failed."
  });
}
