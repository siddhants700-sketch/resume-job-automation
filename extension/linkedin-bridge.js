function linkedinStatus() {
  const text = document.body?.innerText || "";
  const signedOut = /sign in|join linkedin|email or phone|password/i.test(text) && /linkedin/i.test(document.title || text);
  const easyApply = Boolean(
    document.querySelector("button[aria-label*='Easy Apply' i], button.jobs-apply-button, button[data-control-name*='apply' i]")
  );
  return {
    signedIn: !signedOut,
    easyApplyVisible: easyApply,
    url: window.location.href,
    title: document.title
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "LINKEDIN_STATUS") {
    sendResponse(linkedinStatus());
  }
});
