import { defineConfig } from "vitest/config";

/**
 * The browser/application suite is intentionally limited to src tests.
 * Node's built-in test runner owns server/**/*.test.mjs and is invoked
 * separately by the PyNite worker workflow. Keeping the runners disjoint
 * prevents Vitest from collecting node:test files as empty Vitest suites.
 */
export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**"],
  },
});
