import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.js"],
    pool: "vmThreads",
    setupFiles: ["tests/setup.js"],
  },
});
