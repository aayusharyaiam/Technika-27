import { defineConfig } from "@playwright/test";
import commonRoom from "./playwright.common-room.config";

export default defineConfig({
  ...commonRoom,
  testDir: "./tests/registration",
  testMatch: /.*\.spec\.ts$/,
  outputDir: "test-results/registration",
  projects: commonRoom.projects!.filter((project) => project.name !== "logic"),
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3410",
    url: "http://127.0.0.1:3410/events",
    timeout: 180000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "https://registration-fixture.test",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      NEXT_PUBLIC_API_URL: "https://registration-fixture.test",
    },
  },
});
