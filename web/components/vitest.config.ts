import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"
import { coverage } from "../coverage"

export default defineConfig({
  plugins: [react()],
  // @lit/react は Node.js 向けの版だと props を部品に渡さない(サーバーでの描画用のため)。
  // jsdom でもブラウザ向けの版を使わせる
  resolve: { conditions: ["module", "browser", "development|production"] },
  test: {
    server: { deps: { inline: [/@logta\/lzt/, /@lit\/react/] } },
    coverage,
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/.stryker-tmp/**"],
  },
})
