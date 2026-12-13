/// <reference types="vitest" />
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  build: {
    target: "es2020",
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ["src/**/*.test.ts", "mcp/**/*.test.ts"],
  },
});
