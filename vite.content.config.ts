import { resolve } from "node:path";
import { defineConfig } from "vite";

/**
 * Content scripts must be classic bundles: no top-level `import` / `export`.
 * The main Vite build uses `format: "es"` for the service worker; this pass
 * emits `dist/content.js` as a single IIFE for manifest + executeScript.
 */
export default defineConfig({
  build: {
    lib: {
      entry: resolve(__dirname, "src/content/content-script.ts"),
      name: "WebAgentContent",
      formats: ["iife"],
      fileName: () => "content",
    },
    outDir: "dist",
    emptyOutDir: false,
    target: "esnext",
    minify: true,
    rollupOptions: {
      output: {
        entryFileNames: "content.js",
        inlineDynamicImports: true,
      },
    },
  },
});
