import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

/**
 * Copy extension manifest into dist after Rollup writes chunks
 * so paths match Vite output (background.js, sidepanel/index.html).
 */
function copyManifestPlugin() {
  return {
    name: "copy-manifest",
    closeBundle() {
      const outDir = resolve(__dirname, "dist");
      if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
      copyFileSync(resolve(__dirname, "manifest.json"), resolve(outDir, "manifest.json"));
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [copyManifestPlugin()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        background: resolve(__dirname, "src/background/service-worker.ts"),
        content: resolve(__dirname, "src/content/content-script.ts"),
        sidepanel: resolve(__dirname, "sidepanel/index.html"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: "assets/[name][extname]",
      },
    },
    target: "esnext",
  },
});
