import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5312",
    viewport: { width: 1366, height: 920 },
  },
  webServer: [
    {
      command: "cd ../backend && .venv/bin/python browser_server.py",
      url: "http://127.0.0.1:8312/docs",
      gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
    },
    {
      command: "npm run dev -- --host 127.0.0.1 --port 5312 --strictPort",
      env: { API_URL: "http://127.0.0.1:8312" },
      port: 5312,
    },
  ],
});
