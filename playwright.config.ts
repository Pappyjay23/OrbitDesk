import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
	testDir: "./tests/e2e",
	timeout: 60_000,
	fullyParallel: false,
	workers: 1,
	reporter: "list",
	use: {
		baseURL: "http://localhost:4173",
		trace: "retain-on-failure",
		// Local Windows machines can reuse installed Chrome via PLAYWRIGHT_CHANNEL=chrome
		channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
	},
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"] },
		},
	],
	webServer: {
		command: "npm run preview -- --port 4173 --strictPort",
		url: "http://localhost:4173",
		reuseExistingServer: true,
		timeout: 60_000,
	},
});
