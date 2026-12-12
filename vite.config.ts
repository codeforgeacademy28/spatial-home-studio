import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // The browser suite lives in src; server/ uses the Node test runner (`node --test server`).
  test: { include: ["src/**/*.test.ts", "src/**/*.test.tsx"] },
  build: {
    rollupOptions: {
      output: {
        // Split only the renderer out of the app chunk. three is a leaf package,
        // so it can load on its own. Do not split react or a catch-all vendor
        // chunk: that broke the import order and left the page blank.
        manualChunks(id) {
          if (id.includes("node_modules/three/")) return "three";
          return undefined;
        },
      },
    },
  },
});
