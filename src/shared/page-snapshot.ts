/** Compact page digest for LLM context (not full HTML). */

export const SNAPSHOT_LIMITS = {
  maxHeadings: 48,
  maxInteractive: 100,
  maxMainTextChars: 4000,
  maxLocatorDepth: 6,
  debounceMs: 650,
} as const;

export type PageSnapshot = {
  url: string;
  title: string;
  capturedAt: number;
  headings: { level: number; text: string }[];
  interactive: {
    index: number;
    role: string;
    name: string;
    locator: string;
  }[];
  mainText: string;
  mainTextTruncated: boolean;
  /** Approximate UTF-16 length of serialized digest (rough token proxy). */
  approxCharLength: number;
};
