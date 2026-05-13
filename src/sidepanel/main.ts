import type { ExtensionResponse } from "../shared/messages";
import type { PageSnapshot } from "../shared/page-snapshot";
import "./sidepanel.css";

const out = document.querySelector<HTMLPreElement>("#out");
const snapshotOut = document.querySelector<HTMLPreElement>("#snapshot-out");
const pingBtn = document.querySelector<HTMLButtonElement>("#ping");
const tabBtn = document.querySelector<HTMLButtonElement>("#tab");
const snapshotBtn = document.querySelector<HTMLButtonElement>("#snapshot");

function log(target: HTMLPreElement | null, label: string, payload: unknown) {
  if (!target) return;
  const line = `[${label}] ${JSON.stringify(payload, null, 2)}\n`;
  target.textContent = line + (target.textContent ?? "");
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

function formatSnapshot(res: ExtensionResponse): string {
  if (!res.ok) return JSON.stringify(res, null, 2);
  const data = res.data as PageSnapshot | undefined;
  if (!data) return JSON.stringify(res, null, 2);

  const lines: string[] = [
    `url: ${data.url}`,
    `title: ${data.title}`,
    `capturedAt: ${data.capturedAt}`,
    `approxCharLength: ${data.approxCharLength}`,
    `mainTextTruncated: ${data.mainTextTruncated}`,
    "",
    "--- headings ---",
    ...data.headings.map((h) => `h${h.level}: ${h.text}`),
    "",
    "--- interactive ---",
    ...data.interactive.map(
      (i) => `${i.index}. [${i.role}] ${i.name}  |  ${i.locator}`
    ),
    "",
    "--- mainText ---",
    data.mainText,
  ];
  return lines.join("\n");
}

snapshotBtn?.addEventListener("click", async () => {
  try {
    const res = await send<ExtensionResponse>({
      type: "GET_PAGE_SNAPSHOT",
      requestId: crypto.randomUUID(),
    });
    if (res.ok) {
      if (snapshotOut) snapshotOut.textContent = formatSnapshot(res);
    } else {
      log(snapshotOut, "GET_PAGE_SNAPSHOT", res);
    }
  } catch (e) {
    log(
      snapshotOut,
      "GET_PAGE_SNAPSHOT error",
      e instanceof Error ? e.message : e
    );
  }
});

pingBtn?.addEventListener("click", async () => {
  try {
    const res = await send<ExtensionResponse>({
      type: "PING",
      requestId: crypto.randomUUID(),
    });
    log(out, "PING", res);
  } catch (e) {
    log(out, "PING error", e instanceof Error ? e.message : e);
  }
});

tabBtn?.addEventListener("click", async () => {
  try {
    const res = await send<ExtensionResponse>({
      type: "GET_ACTIVE_TAB",
      requestId: crypto.randomUUID(),
    });
    log(out, "GET_ACTIVE_TAB", res);
  } catch (e) {
    log(out, "GET_ACTIVE_TAB error", e instanceof Error ? e.message : e);
  }
});
