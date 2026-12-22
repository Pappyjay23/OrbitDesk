/**
 * Capture the desktop dark-mode screenshot gallery in docs/screenshots/.
 * Also refreshes the landing page's dashboard hero image (public/landing.jpg)
 * and the 1200x630 Open Graph share card (public/og-image.jpg).
 *
 * Usage:
 *   npm run screenshots
 *
 * Starts `vite preview` on port 4174 (override with SCREENSHOT_PORT or point
 * SCREENSHOT_URL at a running preview), signs into the seeded demo account,
 * captures every feature, and restores any temporary state it changes.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { chromium } from "@playwright/test";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, "docs", "screenshots");
const publicDir = join(root, "public");
const distDir = join(root, "dist");
const port = Number(process.env.SCREENSHOT_PORT || 4174);
const externalUrl = process.env.SCREENSHOT_URL;
const baseURL = externalUrl || `http://localhost:${port}`;
const shortcut = process.platform === "darwin" ? "Meta+k" : "Control+k";

// Standard 100% desktop capture: 1440 CSS px wide, 1:1 pixels.
const CSS_WIDTH = 1440;
const cssHeight = (outputHeight) => outputHeight;
// Landing hero preview and 1200x630 Open Graph share card.
const HERO_WIDTH = 1920;
const HERO_HEIGHT = 1080;
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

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

async function writeAsset(filename, buffer) {
	await writeFile(join(publicDir, filename), buffer);
	// `dist/` is what the preview server is serving from; keep it in sync so
	// this run's landing capture and subsequent previews use the fresh asset.
	if (existsSync(distDir)) {
		await writeFile(join(distDir, filename), buffer);
	}
	console.log(
		`wrote public/${filename} (${Math.round(buffer.length / 1024)} KB)`
	);
}

function dataUri(path, mime) {
	return `data:${mime};base64,${readFileSync(path).toString("base64")}`;
}

function buildOgImageHtml(heroBuffer) {
	const logo = dataUri(join(publicDir, "logo.png"), "image/png");
	const hero = `data:image/jpeg;base64,${heroBuffer.toString("base64")}`;
	const font = (name) =>
		dataUri(join(publicDir, "fonts", "Satoshi", name), "font/woff2");
	const regular = font("Satoshi-Regular.woff2");
	const medium = font("Satoshi-Medium.woff2");
	const bold = font("Satoshi-Bold.woff2");

	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  @font-face { font-family: "Satoshi"; font-weight: 400; src: url("${regular}") format("woff2"); }
  @font-face { font-family: "Satoshi"; font-weight: 500; src: url("${medium}") format("woff2"); }
  @font-face { font-family: "Satoshi"; font-weight: 700; src: url("${bold}") format("woff2"); }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${OG_WIDTH}px; height: ${OG_HEIGHT}px; overflow: hidden; }
  body { font-family: "Satoshi", system-ui, sans-serif; background: #060608; color: #fff; }
  .card {
    position: relative;
    width: ${OG_WIDTH}px;
    height: ${OG_HEIGHT}px;
    padding: 50px 60px 44px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
    background:
      radial-gradient(720px 460px at 88% 42%, rgba(255, 255, 255, 0.11), transparent 62%),
      radial-gradient(560px 420px at 4% 108%, rgba(110, 132, 255, 0.18), transparent 66%),
      linear-gradient(135deg, #07070a 0%, #0c0d13 52%, #050506 100%);
  }
  .orbit { position: absolute; border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.07); pointer-events: none; }
  .orbit-one { width: 780px; height: 780px; right: -280px; top: -120px; }
  .orbit-two { width: 520px; height: 520px; right: -130px; top: 40px; border-color: rgba(255, 255, 255, 0.1); }
  .dot-grid {
    position: absolute;
    inset: 0;
    background-image: radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px);
    background-size: 28px 28px;
    mask-image: linear-gradient(120deg, transparent 35%, #000 100%);
    -webkit-mask-image: linear-gradient(120deg, transparent 35%, #000 100%);
    pointer-events: none;
  }
  .brand { position: relative; z-index: 2; display: flex; align-items: center; gap: 14px; }
  .brand-mark {
    width: 46px; height: 46px; border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.92);
    overflow: hidden; background: #000; flex-shrink: 0;
  }
  .brand-mark img { width: 100%; height: 100%; display: block; object-fit: cover; }
  .brand-name { font-size: 27px; font-weight: 700; letter-spacing: -0.02em; }
  .live-pill {
    margin-left: 6px; display: inline-flex; align-items: center; gap: 8px;
    padding: 7px 13px; border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.05);
    font-size: 13px; font-weight: 500; color: rgba(255, 255, 255, 0.72);
  }
  .live-dot { width: 7px; height: 7px; border-radius: 50%; background: #4ade80; box-shadow: 0 0 12px rgba(74, 222, 128, 0.8); }
  .hero-row { position: relative; z-index: 2; display: flex; align-items: center; gap: 44px; flex: 1; padding: 14px 0 10px; }
  .copy { width: 460px; flex-shrink: 0; }
  .eyebrow {
    font-size: 13px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase;
    color: rgba(255, 255, 255, 0.52); margin-bottom: 14px;
  }
  h1 { font-size: 56px; line-height: 1.05; font-weight: 700; letter-spacing: -0.035em; }
  .sub { margin-top: 18px; max-width: 430px; font-size: 19px; line-height: 1.42; font-weight: 500; color: rgba(255, 255, 255, 0.7); }
  .preview-wrap { position: relative; flex: 1; min-width: 0; }
  .preview-glow {
    position: absolute; inset: 14% -8% -12% -8%;
    background: radial-gradient(closest-side, rgba(140, 160, 255, 0.22), transparent 75%);
    filter: blur(24px);
  }
  .preview {
    position: relative; border-radius: 14px; overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.16); background: #0a0a0d;
    box-shadow: 0 32px 80px rgba(0, 0, 0, 0.65);
    transform: rotate(-0.8deg);
  }
  .browser-bar {
    height: 30px; display: flex; align-items: center; gap: 6px;
    padding: 0 12px; background: #13141a; border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }
  .browser-dot { width: 8px; height: 8px; border-radius: 50%; background: rgba(255, 255, 255, 0.22); }
  .browser-url {
    margin-left: 10px; flex: 1; height: 16px; border-radius: 5px;
    background: rgba(255, 255, 255, 0.06);
    display: flex; align-items: center; justify-content: center;
    font-size: 10px; font-weight: 500; color: rgba(255, 255, 255, 0.5);
  }
  .preview img { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; }
  .features { position: relative; z-index: 2; display: flex; gap: 10px; flex-wrap: wrap; }
  .chip {
    padding: 8px 14px; border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.15); background: rgba(255, 255, 255, 0.045);
    font-size: 14px; font-weight: 500; color: rgba(255, 255, 255, 0.78);
  }
</style>
</head>
<body>
  <div class="card">
    <div class="orbit orbit-one"></div>
    <div class="orbit orbit-two"></div>
    <div class="dot-grid"></div>

    <div class="brand">
      <div class="brand-mark"><img src="${logo}" alt=""></div>
      <span class="brand-name">OrbitDesk</span>
      <span class="live-pill"><span class="live-dot"></span>Try the live demo</span>
    </div>

    <div class="hero-row">
      <div class="copy">
        <div class="eyebrow">Global work, in sync</div>
        <h1>Your command<br>center for<br>global work.</h1>
        <p class="sub">World clocks, timezone-aware tasks, finance and live FX — in one offline-first PWA.</p>
      </div>
      <div class="preview-wrap">
        <div class="preview-glow"></div>
        <div class="preview">
          <div class="browser-bar">
            <span class="browser-dot"></span><span class="browser-dot"></span><span class="browser-dot"></span>
            <span class="browser-url">orbit-desk-vp.vercel.app</span>
          </div>
          <img src="${hero}" alt="">
        </div>
      </div>
    </div>

    <div class="features">
      <span class="chip">World clocks + meeting planner</span>
      <span class="chip">Timezone-aware tasks</span>
      <span class="chip">Finance + live FX</span>
      <span class="chip">Offline-first PWA</span>
    </div>
  </div>
</body>
</html>`;
}

async function captureDashboardHero(page) {
	await page.setViewportSize({ width: HERO_WIDTH, height: HERO_HEIGHT });
	await page.waitForTimeout(1200);
	const hero = await page.screenshot({
		type: "jpeg",
		quality: 84,
		animations: "disabled",
	});
	await page.setViewportSize({ width: CSS_WIDTH, height: cssHeight(1000) });
	await page.waitForTimeout(500);
	await writeAsset("landing.jpg", hero);
	return hero;
}

async function captureOgImage(browser, heroBuffer) {
	const ogPage = await browser.newPage({
		viewport: { width: OG_WIDTH, height: OG_HEIGHT },
		deviceScaleFactor: 1,
	});
	try {
		await ogPage.setContent(buildOgImageHtml(heroBuffer), {
			waitUntil: "load",
		});
		await ogPage.evaluate(async () => {
			await document.fonts.ready;
			await Promise.all(
				Array.from(document.images).map((image) =>
					image.complete
						? Promise.resolve()
						: new Promise((resolve) => {
								image.addEventListener("load", resolve, { once: true });
								image.addEventListener("error", resolve, { once: true });
							})
				)
			);
		});
		await ogPage.waitForTimeout(250);
		const og = await ogPage.screenshot({
			type: "jpeg",
			quality: 88,
			animations: "disabled",
		});
		await writeAsset("og-image.jpg", og);
	} finally {
		await ogPage.close().catch(() => {});
	}
}

async function captureLandingPage(browser) {
	const landingContext = await browser.newContext({
		viewport: { width: CSS_WIDTH, height: cssHeight(1000) },
		deviceScaleFactor: 1,
		colorScheme: "dark",
		serviceWorkers: "block",
	});
	await landingContext.addInitScript(() =>
		localStorage.setItem("theme", "dark")
	);
	const landingPage = await landingContext.newPage();
	try {
		await landingPage.goto(`${baseURL}/landing`, {
			waitUntil: "domcontentloaded",
		});
		await landingPage
			.getByRole("button", { name: /Try the live demo/i })
			.waitFor({ state: "visible" });
		await landingPage.waitForFunction(() => {
			const image = document.querySelector('img[src="/landing.jpg"]');
			return image && image.complete && image.naturalWidth > 0;
		});
		await shot(landingPage, "landing.jpg", { wait: 1200 });
	} finally {
		await landingContext.close().catch(() => {});
	}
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
		// Sign into the seeded demo workspace through the landing CTA.
		await page.goto(`${baseURL}/landing`, { waitUntil: "domcontentloaded" });
		const demoButton = page.getByRole("button", {
			name: /Try the live demo/i,
		});
		await demoButton.waitFor({ state: "visible" });
		await page.waitForTimeout(1200);
		await demoButton.click();
		await page.waitForURL("**/dashboard", { timeout: 30_000 });
		await page.getByText(/Welcome back, Demo/i).waitFor({ timeout: 20_000 });
		await page.waitForTimeout(2200);
		await dismissNotificationPrompt(page);
		await page.waitForTimeout(500);

		// 1. Landing hero dashboard preview (1920x1080) + 1200x630 OG share card.
		const hero = await captureDashboardHero(page);
		await captureOgImage(browser, hero);
		// Recapture the public landing page with the refreshed hero image in place.
		await captureLandingPage(browser);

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
