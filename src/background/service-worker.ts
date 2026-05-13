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

function isNoReceivingEndError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("receiving end does not exist") ||
    m.includes("could not establish connection")
  );
}

async function requestSnapshotFromTab(
  tabId: number,
  requestId: string | undefined,
  payload: TabRequest
): Promise<ExtensionResponse> {
  const send = () =>
    chrome.tabs.sendMessage(tabId, payload) as Promise<ExtensionResponse>;

  try {
    return await send();
  } catch (e: unknown) {
    const text = e instanceof Error ? e.message : String(e);
    if (!isNoReceivingEndError(text)) {
      return errResponse(text, requestId);
    }

    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["content.js"],
      });
    } catch (inj: unknown) {
      const im = inj instanceof Error ? inj.message : String(inj);
      return errResponse(
        `Could not inject content script: ${im}. Reload the tab and try again.`,
        requestId
      );
    }

    try {
      return await send();
    } catch (e2: unknown) {
      const m2 = e2 instanceof Error ? e2.message : String(e2);
      return errResponse(
        `${m2} Reload the page (tabs opened before the extension loaded need a refresh).`,
        requestId
      );
    }
  }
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

          const raw = await requestSnapshotFromTab(
            tab.id,
            message.requestId,
            payload
          );
          sendResponse(raw);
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
