import { buildPageSnapshot } from "./snapshot-builder";
import { SNAPSHOT_LIMITS, type PageSnapshot } from "../shared/page-snapshot";

/**
 * Content scripts run as **classic** scripts in the page (no ESM). This file is
 * built separately via `vite.content.config.ts` as a single **IIFE** so
 * `import` never appears in `dist/content.js` (manifest + executeScript).
 */
function okResponse(data: unknown, requestId?: string) {
  return { ok: true as const, requestId, data };
}

function errResponse(error: string, requestId?: string) {
  return { ok: false as const, requestId, error };
}

function isTabRequest(x: unknown): x is { type: "GET_SNAPSHOT"; requestId?: string } {
  return (
    typeof x === "object" &&
    x !== null &&
    "type" in x &&
    (x as { type: unknown }).type === "GET_SNAPSHOT"
  );
}

declare global {
  interface Window {
    /** One bootstrap per frame; avoids duplicate listeners when re-injected. */
    __WEB_AGENT_SNAPSHOT_CS__?: boolean;
  }
}

if (window.__WEB_AGENT_SNAPSHOT_CS__) {
  /* Second injection (e.g. programmatic fallback): keep first listener only. */
} else {
  window.__WEB_AGENT_SNAPSHOT_CS__ = true;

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
}
