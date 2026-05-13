import {
  type ExtensionMessage,
  type ExtensionResponse,
  errResponse,
  okResponse,
} from "../shared/messages";

chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

function handleMessage(
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender
): ExtensionResponse | undefined {
  switch (message.type) {
    case "PING":
      return okResponse(
        { pong: true, ts: Date.now(), from: sender.id ?? "extension" },
        message.requestId
      );
    case "GET_ACTIVE_TAB": {
      // Tab id is resolved async; handled below.
      return undefined;
    }
    default: {
      const _exhaustive: never = message;
      return errResponse(`Unknown message: ${String(_exhaustive)}`);
    }
  }
}

chrome.runtime.onMessage.addListener(
  (
    message: ExtensionMessage,
    sender,
    sendResponse: (r: ExtensionResponse) => void
  ) => {
    if (message?.type === "GET_ACTIVE_TAB") {
      chrome.tabs
        .query({ active: true, currentWindow: true })
        .then((tabs) => {
          const tab = tabs[0];
          sendResponse(
            okResponse(
              tab?.id != null
                ? { tabId: tab.id, url: tab.url, title: tab.title }
                : null,
              message.requestId
            )
          );
        })
        .catch((e: unknown) => {
          const msg = e instanceof Error ? e.message : String(e);
          sendResponse(errResponse(msg, message.requestId));
        });
      return true;
    }

    const sync = handleMessage(message, sender);
    if (sync !== undefined) {
      sendResponse(sync);
    }
    return false;
  }
);
