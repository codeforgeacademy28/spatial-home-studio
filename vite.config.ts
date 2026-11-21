import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // The browser suite lives in src; server/ uses the Node test runner (`node --test server`).
  test: { include: ["src/**/*.test.ts", "src/**/*.test.tsx"] },
});