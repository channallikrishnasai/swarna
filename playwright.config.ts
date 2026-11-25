import { defineConfig } from "@playwright/test";

// Starts the API and both frontends, then runs the P0 flow in a real browser.
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { trace: "retain-on-failure" },
  webServer: [
    {
      command: "python -m uvicorn app.main:app --host 127.0.0.1 --port 8000",
      cwd: "backend",
      url: "http://127.0.0.1:8000/api/public-key",
      reuseExistingServer: true,
      env: { DATABASE_URL: "sqlite:///./e2e.db" },
    },
    { command: "npm run dev:customer", url: "http://127.0.0.1:5173", reuseExistingServer: true },
    { command: "npm run dev:partner", url: "http://127.0.0.1:5174", reuseExistingServer: true },
  ],
});
