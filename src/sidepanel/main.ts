import type { ExtensionResponse } from "../shared/messages";
import "./sidepanel.css";

const out = document.querySelector<HTMLPreElement>("#out");
const pingBtn = document.querySelector<HTMLButtonElement>("#ping");
const tabBtn = document.querySelector<HTMLButtonElement>("#tab");

function log(label: string, payload: unknown) {
  if (!out) return;
  const line = `[${label}] ${JSON.stringify(payload, null, 2)}\n`;
  out.textContent = line + (out.textContent ?? "");
}

function send<T = ExtensionResponse>(
  message: Record<string, unknown>
): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response: T) => {
      const err = chrome.runtime.lastError;
      if (err) {
        reject(new Error(err.message));
        return;
      }
      resolve(response);
    });
  });
}

pingBtn?.addEventListener("click", async () => {
  try {
    const res = await send<ExtensionResponse>({
      type: "PING",
      requestId: crypto.randomUUID(),
    });
    log("PING", res);
  } catch (e) {
    log("PING error", e instanceof Error ? e.message : e);
  }
});

tabBtn?.addEventListener("click", async () => {
  try {
    const res = await send<ExtensionResponse>({
      type: "GET_ACTIVE_TAB",
      requestId: crypto.randomUUID(),
    });
    log("GET_ACTIVE_TAB", res);
  } catch (e) {
    log("GET_ACTIVE_TAB error", e instanceof Error ? e.message : e);
  }
});
