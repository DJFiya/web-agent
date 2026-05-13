/** Service worker → content script (via chrome.tabs.sendMessage). */
export type TabRequest = { type: "GET_SNAPSHOT"; requestId?: string };

export function isTabRequest(x: unknown): x is TabRequest {
  return (
    typeof x === "object" &&
    x !== null &&
    "type" in x &&
    (x as { type: unknown }).type === "GET_SNAPSHOT"
  );
}
