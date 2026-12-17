import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:5174",
    channel: "msedge",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "npx tsx test/serve.ts",
      cwd: "./backend",
      url: "http://127.0.0.1:3002/api/health",
      timeout: 60000,
    },
    {
      command: "npm run dev -w frontend -- --port 5174 --strictPort",
      env: { API_PROXY_TARGET: "http://127.0.0.1:3002" },
      url: "http://127.0.0.1:5174",
      timeout: 60000,
    },
  ],
});
