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
		// Works out of the box with installed Google Chrome. Override with
		// PLAYWRIGHT_CHANNEL=msedge, or PLAYWRIGHT_CHANNEL=chromium after
		// `npx playwright install chromium` (what CI does).
		channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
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
