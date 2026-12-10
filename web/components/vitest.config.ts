import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"
import { coverage } from "../coverage"

export default defineConfig({
  plugins: [react()],
  test: {
    coverage,
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/.stryker-tmp/**"],
  },
})
