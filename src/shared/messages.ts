/** Messages sent from extension pages (e.g. side panel) to the service worker. */
export type ExtensionMessage =
  | { type: "PING"; requestId?: string }
  | { type: "GET_ACTIVE_TAB"; requestId?: string }
  | { type: "GET_PAGE_SNAPSHOT"; requestId?: string };

/** Responses returned from the service worker to senders. */
export type ExtensionResponse =
  | { ok: true; requestId?: string; data: unknown }
  | { ok: false; requestId?: string; error: string };

export function okResponse(
  data: unknown,
  requestId?: string
): ExtensionResponse {
  return { ok: true, requestId, data };
}

export function errResponse(
  error: string,
  requestId?: string
): ExtensionResponse {
  return { ok: false, requestId, error };
}
