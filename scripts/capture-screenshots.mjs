/**
 * Capture the desktop dark-mode screenshot gallery in docs/screenshots/.
 *
 * Usage:
 *   npm run screenshots
 *
 * Starts `vite preview` on port 4174 (override with SCREENSHOT_PORT or point
 * SCREENSHOT_URL at a running preview), signs into the seeded demo account,
 * captures every feature, and restores any temporary state it changes.
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { chromium } from "@playwright/test";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, "docs", "screenshots");
const port = Number(process.env.SCREENSHOT_PORT || 4174);
const externalUrl = process.env.SCREENSHOT_URL;
const baseURL = externalUrl || `http://localhost:${port}`;
const shortcut = process.platform === "darwin" ? "Meta+k" : "Control+k";

// Standard 100% desktop capture: 1440 CSS px wide, 1:1 pixels.
const CSS_WIDTH = 1440;
const cssHeight = (outputHeight) => outputHeight;

let server = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer(url, timeoutMs = 60_000) {
	const start = Date.now();
	while (Date.now() - start < timeoutMs) {
		try {
			const response = await fetch(url);
			if (response.ok) return;
		} catch {
			// Not ready yet.
		}
		await sleep(400);
	}
	throw new Error(`Preview server did not become ready at ${url}`);
}

async function startServer() {
	if (externalUrl) return;
	const viteBin = join(root, "node_modules", "vite", "bin", "vite.js");
	server = spawn(
		process.execPath,
		[viteBin, "preview", "--port", String(port), "--strictPort"],
		{ cwd: root, stdio: "ignore" }
	);
	await waitForServer(baseURL);
}

function stopServer() {
	if (!server) return;
	server.kill();
	server = null;
}

async function dismissNotificationPrompt(page) {
	for (let attempt = 0; attempt < 2; attempt += 1) {
		const overlay = page.locator("div.fixed.inset-0.z-\\[999\\]").first();
		const close = overlay.locator("button").first();
		try {
			await close.waitFor({ state: "visible", timeout: 2500 });
			await page.waitForTimeout(450);
			await close.evaluate((element) => element.click());
			await overlay.waitFor({ state: "detached", timeout: 2500 });
			await page.waitForTimeout(250);
		} catch {
			return;
		}
	}
}

async function shot(page, filename, { wait = 350, allowAnimations = false } = {}) {
	await page.waitForTimeout(wait);
	await page.screenshot({
		path: join(outDir, filename),
		type: "jpeg",
		quality: 86,
		animations: allowAnimations ? "allow" : "disabled",
	});
	console.log(`captured ${filename}`);
}

async function goto(page, path, height = 1000) {
	await page.setViewportSize({ width: CSS_WIDTH, height: cssHeight(height) });
	await page.goto(`${baseURL}${path}`, { waitUntil: "domcontentloaded" });
	await page.waitForTimeout(1200);
}

async function main() {
	await startServer();

	const browser = await chromium.launch({
		channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
		headless: true,
	});
	const context = await browser.newContext({
		viewport: { width: CSS_WIDTH, height: cssHeight(1000) },
		deviceScaleFactor: 1,
		colorScheme: "dark",
		serviceWorkers: "block",
	});
	await context.addInitScript(() => localStorage.setItem("theme", "dark"));
	const page = await context.newPage();
	let offline = false;

	try {
		// 1. Public landing
		await page.goto(`${baseURL}/landing`, { waitUntil: "networkidle" });
		await shot(page, "landing.jpg", { wait: 1400 });

		// Sign into the seeded demo workspace.
		await page.getByRole("button", { name: /Try the live demo/i }).click();
		await page.waitForURL("**/dashboard", { timeout: 30_000 });
		await page.getByText(/Welcome back, Demo/i).waitFor({ timeout: 20_000 });
		await page.waitForTimeout(2200);
		await dismissNotificationPrompt(page);
		await page.waitForTimeout(500);

		// 2. Home dashboard
		await shot(page, "home.jpg", { wait: 900 });

		// 3. World Clock full page (tall desktop)
		await goto(page, "/dashboard/world-clock", 1400);
		await page.locator("[data-city-card]").first().waitFor({ state: "visible" });
		await dismissNotificationPrompt(page);
		await page.waitForTimeout(1600);
		await shot(page, "world-clock.jpg", { wait: 400 });

		// 4. Meeting planner close-up with a highlighted window + pairwise list
		await page.setViewportSize({ width: CSS_WIDTH, height: cssHeight(1100) });
		const planner = page.locator("section").filter({ hasText: "Meeting planner" });
		await planner.scrollIntoViewIfNeeded();
		await page.waitForTimeout(300);
		const firstOption = planner.locator("button[aria-pressed]").first();
		if (await firstOption.count()) await firstOption.click();
		await planner.locator("details summary").click();
		await page.waitForTimeout(300);
		await planner.evaluate((element) =>
			element.scrollIntoView({ block: "center", inline: "nearest" })
		);
		await shot(page, "meeting-planner.jpg", { wait: 350 });

		// 5. Currency & Exchange (fiat + crypto)
		await goto(page, "/dashboard/currency", 1000);
		await page.getByText("Currency Exchange").first().waitFor({ state: "visible" });
		await page.waitForTimeout(3200);
		await dismissNotificationPrompt(page);
		await shot(page, "currency.jpg", { wait: 500 });

		// 6. Finance + monthly insights
		await goto(page, "/dashboard/finance", 1100);
		await page
			.getByRole("heading", { name: "Monthly insights" })
			.waitFor({ state: "visible" });
		await page.waitForTimeout(2400);
		await dismissNotificationPrompt(page);
		await shot(page, "finance.jpg", { wait: 500 });

		// 7. Task Manager (Upcoming)
		await goto(page, "/dashboard/task-manager", 1000);
		await page.getByRole("button", { name: /Upcoming/i }).waitFor({ state: "visible" });
		await dismissNotificationPrompt(page);
		await page.getByRole("button", { name: /Upcoming/i }).click();
		await page.locator("div.group").first().waitFor({ state: "visible" });
		await page.waitForTimeout(400);
		await shot(page, "tasks.jpg", { wait: 350 });

		// 8. Task details modal (local time + original zone + .ics)
		const tokyoCard = page
			.locator("div.group")
			.filter({ hasText: "Book flights for Tokyo trip" })
			.first();
		await tokyoCard.click();
		await page.getByText("Task Details").waitFor({ state: "visible" });
		await shot(page, "task-details.jpg", { wait: 650 });
		await page.mouse.click(100, 500);
		await page.getByText("Task Details").waitFor({ state: "hidden" });

		// 9. Add Task form with timezone picker + live preview (not submitted)
		await page.getByRole("button", { name: /^Add Task$/i }).click();
		await page.locator("#title").waitFor({ state: "visible" });
		await page.locator("#title").fill("Client sync with Northwind");
		await page.locator("#date").fill("2027-01-15");
		await page.locator("#time").fill("14:00");
		await page.locator("#task-timezone").click();
		await page.getByLabel("Search timezones").fill("New York");
		await page.getByRole("option", { name: /New York/ }).first().click();
		await page.getByText(/Saved as/).waitFor({ state: "visible" });
		await shot(page, "task-timezone.jpg", { wait: 500 });
		await page.mouse.click(100, 500);
		await page.locator("#title").waitFor({ state: "detached", timeout: 5000 });

		// 10. Command palette (default + task search)
		await goto(page, "/dashboard", 1000);
		await page
			.getByRole("button", { name: "Open command palette" })
			.waitFor({ state: "visible" });
		await page.waitForTimeout(1200);
		await page.keyboard.press(shortcut);
		const palette = page.getByRole("dialog", { name: "Command palette" });
		await palette.waitFor({ state: "visible" });
		await shot(page, "command-palette.jpg", { wait: 500 });
		await palette.getByRole("combobox").fill("task");
		await page.waitForTimeout(350);
		await shot(page, "command-palette-tasks.jpg", { wait: 250 });
		await page.keyboard.press("Escape");
		await palette.waitFor({ state: "detached" });

		// 11. Notification preferences modal
		await page.keyboard.press(shortcut);
		await palette.waitFor({ state: "visible" });
		await palette.getByRole("combobox").fill("notifications");
		await palette.getByRole("option").first().waitFor({ state: "visible" });
		await palette.getByRole("combobox").press("Enter");
		const prefs = page.getByRole("dialog", {
			name: "Notification preferences",
		});
		await prefs.waitFor({ state: "visible" });
		await page.waitForTimeout(900);
		const isPrefsWrite = (response) =>
			response.url().includes("/rest/v1/notification_preferences") &&
			["POST", "PATCH"].includes(response.request().method());
		const setLead = page.waitForResponse(isPrefsWrite, { timeout: 8000 }).catch(() => null);
		await prefs.getByRole("button", { name: "15 min before" }).click();
		await setLead;
		await page.waitForTimeout(600);
		await shot(page, "notification-preferences.jpg", { wait: 250 });
		const restoreLead = page.waitForResponse(isPrefsWrite, { timeout: 8000 }).catch(() => null);
		await prefs.getByRole("button", { name: "At due time" }).click();
		await restoreLead;
		await page.waitForTimeout(300);
		await prefs
			.getByRole("button", { name: "Close notification preferences" })
			.click();
		await prefs.waitFor({ state: "detached" });

		// 12. Focus mode
		await goto(page, "/focus", 1000);
		await page.getByRole("heading", { name: "Your own world" }).waitFor({ state: "visible" });
		await shot(page, "focus.jpg", { wait: 900 });

		// 13. Sync status chip + popover (queued offline pin change)
		await goto(page, "/dashboard/world-clock", 1000);
		await dismissNotificationPrompt(page);
		await page.locator("[data-city-card]").first().waitFor({ state: "visible" });
		const londonCard = page.locator('[data-city-card="Europe/London"]');
		await londonCard.waitFor({ state: "visible" });
		if ((await londonCard.getAttribute("data-pinned")) !== "true") {
			const pin = page.waitForResponse(
				(response) =>
					response.url().includes("/rest/v1/cities") &&
					response.request().method() === "PATCH"
			);
			await page.getByRole("button", { name: "Pin London to Home" }).click();
			await pin.catch(() => null);
			await page.waitForTimeout(400);
		}
		const syncChip = page.getByRole("button", { name: /Sync status:/ });
		await syncChip.waitFor({ state: "visible" });
		await page.context().setOffline(true);
		offline = true;
		await page
			.getByText("Offline", { exact: true })
			.filter({ visible: true })
			.waitFor({ state: "visible", timeout: 6000 });
		await page.getByRole("button", { name: "Unpin London from Home" }).click();
		await page.waitForTimeout(500);
		await syncChip.click();
		const syncPopover = page.getByRole("dialog", {
			name: "Sync status details",
		});
		await syncPopover.waitFor({ state: "visible" });
		// Let the "saved offline" toast clear so it doesn't cover the header.
		await shot(page, "sync-status.jpg", { wait: 4300 });
		await page.keyboard.press("Escape");
		await page.context().setOffline(false);
		offline = false;
		await page.waitForTimeout(1200);
		await syncChip.waitFor({ state: "visible" });
		const restored = page.waitForResponse(
			(response) =>
				response.url().includes("/rest/v1/cities") &&
				response.request().method() === "PATCH",
			{ timeout: 10_000 }
		);
		await page.getByRole("button", { name: "Pin London to Home" }).click();
		await restored;
		await londonCard.waitFor({ state: "visible" });
		if ((await londonCard.getAttribute("data-pinned")) !== "true") {
			throw new Error("Failed to restore London pin after sync screenshot");
		}

		// 14. Orbital loader (fresh context with delayed lazy chunk)
		const storageState = await context.storageState();
		const loaderContext = await browser.newContext({
			viewport: { width: CSS_WIDTH, height: cssHeight(900) },
			deviceScaleFactor: 1,
			colorScheme: "dark",
			serviceWorkers: "block",
			storageState,
		});
		await loaderContext.addInitScript(() =>
			localStorage.setItem("theme", "dark")
		);
		const loaderPage = await loaderContext.newPage();
		await loaderPage.route("**/WorldClock-*.js", async (route) => {
			await sleep(5000);
			await route.continue().catch(() => {});
		});
		void loaderPage
			.goto(`${baseURL}/dashboard/world-clock`, {
				waitUntil: "domcontentloaded",
			})
			.catch(() => {});
		await loaderPage.getByRole("status").waitFor({
			state: "visible",
			timeout: 10_000,
		});
		await shot(loaderPage, "loader.jpg", { wait: 900, allowAnimations: true });
		await Promise.race([
			loaderContext.close().catch(() => {}),
			sleep(2000),
		]);
	} finally {
		if (offline) {
			await context.setOffline(false).catch(() => {});
		}
		await Promise.race([context.close().catch(() => {}), sleep(2000)]);
		await Promise.race([browser.close().catch(() => {}), sleep(3000)]);
		stopServer();
	}
}

main()
	.then(() => process.exit(0))
	.catch((error) => {
		console.error(error);
		stopServer();
		process.exit(1);
	});
