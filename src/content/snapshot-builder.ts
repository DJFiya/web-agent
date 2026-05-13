import { SNAPSHOT_LIMITS, type PageSnapshot } from "../shared/page-snapshot";

function trimText(s: string, max: number): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

function isProbablyVisible(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const style = window.getComputedStyle(el);
  if (style.visibility === "hidden" || style.display === "none") return false;
  if (parseFloat(style.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 1 && r.height < 1) return false;
  return true;
}

function labelForControl(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string {
  if (el.id) {
    const lab = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (lab?.textContent) return trimText(lab.textContent, 200);
  }
  const wrap = el.closest("label");
  if (wrap?.textContent) return trimText(wrap.textContent, 200);
  return "";
}

function accessibleName(el: HTMLElement): string {
  const aria = el.getAttribute("aria-label");
  if (aria) return trimText(aria, 200);

  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    const ids = labelledBy.split(/\s+/).filter(Boolean);
    const parts = ids
      .map((id) => document.getElementById(id)?.textContent)
      .filter((x): x is string => Boolean(x && x.trim()));
    if (parts.length) return trimText(parts.join(" "), 200);
  }

  const title = el.getAttribute("title");
  if (title) return trimText(title, 200);

  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    const fromLabel = labelForControl(el);
    if (fromLabel) return fromLabel;
    if (el instanceof HTMLInputElement) {
      const ph = el.getAttribute("placeholder");
      if (ph) return trimText(ph, 120);
    }
  }

  const inner = el.textContent ?? "";
  return trimText(inner, 120);
}

function interactiveRole(el: HTMLElement): string {
  const explicit = el.getAttribute("role");
  if (explicit) return explicit;

  if (el instanceof HTMLAnchorElement && el.hasAttribute("href")) return "link";
  if (el instanceof HTMLButtonElement) return "button";
  if (el instanceof HTMLInputElement) {
    const t = el.type || "text";
    if (t === "checkbox") return "checkbox";
    if (t === "radio") return "radio";
    if (t === "submit" || t === "button" || t === "reset") return "button";
    return `input:${t}`;
  }
  if (el instanceof HTMLSelectElement) return "select";
  if (el instanceof HTMLTextAreaElement) return "textbox";

  const tag = el.tagName.toLowerCase();
  if (tag === "summary") return "button";
  return tag;
}

function shortCssPath(el: Element): string {
  if (el.id) {
    const sel = `#${CSS.escape(el.id)}`;
    try {
      if (document.querySelectorAll(sel).length === 1) return sel;
    } catch {
      /* invalid id for selector */
    }
  }

  const parts: string[] = [];
  let node: Element | null = el;
  let depth = 0;
  while (node && node.nodeType === Node.ELEMENT_NODE && depth < SNAPSHOT_LIMITS.maxLocatorDepth) {
    depth += 1;
    const cur: Element = node;
    const tag = cur.tagName.toLowerCase();
    if (cur.id) {
      parts.unshift(`${tag}#${CSS.escape(cur.id)}`);
      break;
    }

    const parent: Element | null = cur.parentElement;
    if (!parent) {
      parts.unshift(tag);
      break;
    }

    const sameTag = Array.from(parent.children).filter((c) => c.tagName === cur.tagName);
    const idx = sameTag.indexOf(cur) + 1;
    parts.unshift(`${tag}:nth-of-type(${idx})`);
    node = parent;
  }

  return parts.join(" > ");
}

function mainTextRoot(): HTMLElement {
  const main = document.querySelector("main, [role='main']");
  if (main instanceof HTMLElement && isProbablyVisible(main)) return main;

  let best: HTMLElement = document.body;
  let bestScore = 0;
  const candidates = document.querySelectorAll("article, section, [role='article']");
  candidates.forEach((n) => {
    if (!(n instanceof HTMLElement) || !isProbablyVisible(n)) return;
    const len = (n.innerText || "").length;
    if (len > bestScore) {
      bestScore = len;
      best = n;
    }
  });
  if (bestScore > 200) return best;
  return document.body;
}

const INTERACTIVE_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "summary",
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="switch"]',
  '[role="combobox"]',
  '[role="option"]',
].join(", ");

export function buildPageSnapshot(): PageSnapshot {
  const url = location.href;
  const title = document.title || "";
  const capturedAt = Date.now();

  const headings: PageSnapshot["headings"] = [];
  const headingNodes = document.querySelectorAll("h1, h2, h3");
  for (let i = 0; i < headingNodes.length; i++) {
    if (headings.length >= SNAPSHOT_LIMITS.maxHeadings) break;
    const n = headingNodes[i];
    if (!(n instanceof HTMLElement) || !isProbablyVisible(n)) continue;
    const level = Number(n.tagName[1]);
    const text = trimText(n.textContent || "", 300);
    if (!text) continue;
    headings.push({ level, text });
  }

  const interactive: PageSnapshot["interactive"] = [];
  const seen = new WeakSet<Element>();
  const interactiveNodes = document.querySelectorAll(INTERACTIVE_SELECTOR);
  for (let i = 0; i < interactiveNodes.length; i++) {
    if (interactive.length >= SNAPSHOT_LIMITS.maxInteractive) break;
    const n = interactiveNodes[i];
    if (!(n instanceof HTMLElement) || !isProbablyVisible(n)) continue;
    if (seen.has(n)) continue;
    seen.add(n);

    const role = interactiveRole(n);
    const name = accessibleName(n) || "(unnamed)";
    const locator = shortCssPath(n);
    interactive.push({
      index: interactive.length + 1,
      role,
      name,
      locator,
    });
  }

  const root = mainTextRoot();
  let mainText = (root.innerText || "").replace(/\s+/g, " ").trim();
  let mainTextTruncated = false;
  if (mainText.length > SNAPSHOT_LIMITS.maxMainTextChars) {
    mainText = mainText.slice(0, SNAPSHOT_LIMITS.maxMainTextChars) + "…";
    mainTextTruncated = true;
  }

  const snapshot: PageSnapshot = {
    url,
    title,
    capturedAt,
    headings,
    interactive,
    mainText,
    mainTextTruncated,
    approxCharLength: 0,
  };

  snapshot.approxCharLength = JSON.stringify(snapshot).length;
  return snapshot;
}
