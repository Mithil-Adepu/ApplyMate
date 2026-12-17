chrome.action.onClicked.addListener((tab) => {
  if (tab.windowId !== undefined)
    chrome.sidePanel.open({ windowId: tab.windowId });
});
chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
