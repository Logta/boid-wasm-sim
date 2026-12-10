export const coverage = {
  provider: "custom" as const,
  customProviderModule: "@logta/vitest-coverage-c2mcc",
  include: ["src/**/*.{ts,tsx}"],
  exclude: ["src/**/*.test.{ts,tsx}", "src/**/*.spec.{ts,tsx}", "src/test/**", "src/**/*.d.ts"],
  reporter: ["text", "json", "html"],
  c2mcc: { c0c1: true },
}
