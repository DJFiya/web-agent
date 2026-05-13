import { buildPageSnapshot } from "./snapshot-builder";
import { SNAPSHOT_LIMITS, type PageSnapshot } from "../shared/page-snapshot";
import { errResponse, okResponse } from "../shared/messages";
import { isTabRequest } from "../shared/tab-messages";

let latestSnapshot: PageSnapshot | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRefresh(): void {
  if (debounceTimer !== null) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    try {
      latestSnapshot = buildPageSnapshot();
    } catch {
      /* ignore transient DOM errors */
    }
  }, SNAPSHOT_LIMITS.debounceMs);
}

function startMutationObserver(): void {
  const obs = new MutationObserver(() => {
    scheduleRefresh();
  });
  obs.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });

  window.addEventListener("popstate", scheduleRefresh);
  window.addEventListener("hashchange", scheduleRefresh);
}

function getSnapshotForRequest(): PageSnapshot {
  try {
    latestSnapshot = buildPageSnapshot();
    return latestSnapshot;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(msg);
  }
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!isTabRequest(message)) {
    return false;
  }

  try {
    const data = getSnapshotForRequest();
    sendResponse(okResponse(data, message.requestId));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    sendResponse(errResponse(msg, message.requestId));
  }
  return false;
});

try {
  latestSnapshot = buildPageSnapshot();
} catch {
  latestSnapshot = null;
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    scheduleRefresh();
    startMutationObserver();
  });
} else {
  scheduleRefresh();
  startMutationObserver();
}
