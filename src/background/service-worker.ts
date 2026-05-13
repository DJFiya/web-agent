import {
  type ExtensionMessage,
  type ExtensionResponse,
  errResponse,
  okResponse,
} from "../shared/messages";
import type { TabRequest } from "../shared/tab-messages";

function canSnapshotUrl(url: string | undefined): boolean {
  if (!url) return false;
  const u = url.toLowerCase();
  if (
    u.startsWith("chrome://") ||
    u.startsWith("chrome-extension://") ||
    u.startsWith("edge://") ||
    u.startsWith("about:") ||
    u.startsWith("devtools:")
  ) {
    return false;
  }
  if (u.startsWith("https://chrome.google.com/webstore")) return false;
  return true;
}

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
    case "GET_PAGE_SNAPSHOT": {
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

    if (message?.type === "GET_PAGE_SNAPSHOT") {
      chrome.tabs
        .query({ active: true, currentWindow: true })
        .then(async (tabs) => {
          const tab = tabs[0];
          if (tab?.id == null) {
            sendResponse(
              errResponse("No active tab in this window.", message.requestId)
            );
            return;
          }
          if (!canSnapshotUrl(tab.url)) {
            sendResponse(
              errResponse(
                "Snapshots are not available on this page (restricted URL). Open a normal website tab and try again.",
                message.requestId
              )
            );
            return;
          }

          const payload: TabRequest = {
            type: "GET_SNAPSHOT",
            requestId: message.requestId,
          };

          try {
            const raw = await chrome.tabs.sendMessage(tab.id, payload);
            sendResponse(raw as ExtensionResponse);
          } catch (e: unknown) {
            const msg =
              e instanceof Error
                ? e.message
                : typeof e === "string"
                  ? e
                  : "Could not reach the page. Reload the tab or try a different site.";
            sendResponse(errResponse(msg, message.requestId));
          }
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
