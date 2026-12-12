import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // The browser suite lives in src; server/ uses the Node test runner (`node --test server`).
  test: { include: ["src/**/*.test.ts", "src/**/*.test.tsx"] },
  build: {
    rollupOptions: {
      output: {
        // Split the large renderer and React runtime out of the app chunk so a
        // model change does not re-download them and the initial parse is smaller.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          // Check the renderer first: @react-three/* also contains "react".
          if (id.includes("three") || id.includes("@react-three")) return "three";
          if (id.includes("react") || id.includes("scheduler")) return "react";
          return "vendor";
        },
      },
    },
  },
});
