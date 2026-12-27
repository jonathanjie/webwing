import { resolve } from "node:path";
import { defineConfig } from "vite";

// The site folder is the web root. Each HTML page is its own entry point.
const root = resolve(import.meta.dirname, "site");

// Even when a developer has a local network selected, a static export is demo-only.
export default defineConfig(({ command }) => ({
  resolve: {
    alias: command === "build" ? [{
      find: /^\.{1,2}\/chain\/runtime$/,
      replacement: resolve(root, "src/app/chain/offline.ts"),
    }] : [],
  },
  root,
  base: "./",
  build: {
    outDir: resolve(import.meta.dirname, "dist"),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        home: resolve(root, "index.html"),
        how: resolve(root, "how-it-works/index.html"),
        app: resolve(root, "app/index.html"),
        guide: resolve(root, "guide/index.html"),
      },
    },
  },
}));
