import { test, expect, type Page } from "@playwright/test";

/**
 * Smoke suite for OrbitDesk. Runs against the built app (`npm run preview`)
 * and signs into the seeded public demo account (supabase/seed.sql).
 */

async function dismissNotificationPrompt(page: Page) {
	const overlay = page.locator("div.fixed.inset-0.z-\\[999\\]").first();
	const close = overlay.locator("button").first();
	try {
		await close.waitFor({ state: "visible", timeout: 2500 });
		// Let the bottom sheet finish sliding in (its close button sits below the
		// viewport while animating), close it, then wait for the backdrop to go.
		await page.waitForTimeout(450);
		await close.evaluate((el) => (el as HTMLElement).click());
		await overlay.waitFor({ state: "detached", timeout: 2500 });
	} catch {
		// Prompt did not appear (permission already granted/not shown).
	}
}

async function enterDemo(page: Page) {
	await page.goto("/landing");
	await page.getByRole("button", { name: /Try the live demo/i }).click();
	await page.waitForURL("**/dashboard", { timeout: 30_000 });
	await expect(page.getByText(/Welcome back, Demo/i)).toBeVisible({
		timeout: 15_000,
	});
	await dismissNotificationPrompt(page);
}

test.describe("OrbitDesk smoke", () => {
	test("auth guard redirects logged-out visitors to login", async ({ page }) => {
		await page.goto("/dashboard");
		await expect(page).toHaveURL(/\/login$/);
	});

	test("one-click demo opens the seeded dashboard", async ({ page }) => {
		await enterDemo(page);
		await expect(page.getByText(/Demo workspace/i)).toBeVisible();
		await expect(page.getByText("Current City:")).toBeVisible();
		await expect(
			page.getByRole("link", { name: "World Clock" })
		).toBeVisible();
		// Focus entry lives in the left header slot, not inside the music pill.
		await expect(
			page.getByRole("link", { name: "Open focus mode" })
		).toBeVisible();
	});

	test("focus page opens from the dashboard header and runs a custom session", async ({
		page,
	}) => {
		await enterDemo(page);
		await page.getByRole("link", { name: "Open focus mode" }).click();
		await page.waitForURL("**/focus");
		await expect(
			page.getByRole("heading", { name: "Your own world" })
		).toBeVisible();

		await page.getByRole("button", { name: "15 min" }).click();
		await expect(page.locator('[role="timer"]')).toHaveText("15:00");

		await page.getByRole("button", { name: "Start focus" }).click();
		await page.waitForTimeout(1300);
		await expect(page.locator('[role="timer"]')).not.toHaveText("15:00");
		await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

		await page.keyboard.press("Escape");
		await page.waitForURL("**/dashboard");
	});

	test("currency page and home dashboard stay inside small and tablet viewports", async ({
		page,
	}) => {
		await enterDemo(page);

		// Small phone: currency cards (fiat + crypto) must not overflow, and the
		// copy button must stay inside the "You get" field.
		await page.setViewportSize({ width: 360, height: 780 });
		await page.goto("/dashboard/currency", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await page.waitForTimeout(2500);

		const docOverflow = await page.evaluate(() => ({
			scroll: document.documentElement.scrollWidth,
			inner: window.innerWidth,
		}));
		expect(docOverflow.scroll).toBeLessThanOrEqual(docOverflow.inner + 1);

		const youGet = page.locator("label:has-text('You get')").first();
		const copyBtn = page
			.getByRole("button", { name: "Copy converted amount" })
			.first();
		const fieldBox = await youGet.boundingBox();
		const copyBox = await copyBtn.boundingBox();
		expect(fieldBox).not.toBeNull();
		expect(copyBox).not.toBeNull();
		expect(copyBox!.x + copyBox!.width).toBeLessThanOrEqual(
			fieldBox!.x + fieldBox!.width + 0.5
		);

		// Tablet: home dashboard with demo banner must not overlap the fixed
		// mobile menu button (banner sits below the 48px top bar) and must not
		// scroll horizontally.
		await page.setViewportSize({ width: 768, height: 1024 });
		await page.goto("/dashboard", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await page.waitForTimeout(1500);
		const tablet = await page.evaluate(() => {
			const banner = document.querySelector("main strong")?.closest("div");
			const menu = document.querySelector("header button[aria-label='Open menu']");
			const br = banner?.getBoundingClientRect();
			const mr = menu?.getBoundingClientRect();
			return {
				scroll: document.documentElement.scrollWidth,
				inner: window.innerWidth,
				bannerTop: br?.top ?? null,
				menuBottom: mr ? mr.bottom : null,
			};
		});
		expect(tablet.scroll).toBeLessThanOrEqual(tablet.inner + 1);
		expect(tablet.bannerTop).not.toBeNull();
		expect(tablet.menuBottom).not.toBeNull();
		expect(tablet.bannerTop!).toBeGreaterThanOrEqual(
			tablet.menuBottom! - 0.5
		);
	});

	test("meeting planner surfaces compromise windows, highlighting and pairwise overlaps", async ({
		page,
	}) => {
		await enterDemo(page);
		await page.goto("/dashboard/world-clock", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);

		const planner = page.locator("section").filter({ hasText: "Meeting planner" });
		await expect(planner).toBeVisible();

		// Green overlaps use a styled custom tooltip instead of the native title.
		const coverageRun = planner.locator("[data-coverage-run]").first();
		await expect(coverageRun).toBeVisible();
		expect(await coverageRun.getAttribute("title")).toBeNull();
		await coverageRun.hover();
		const tooltip = page.getByRole("tooltip");
		await expect(tooltip).toBeVisible();
		await expect(tooltip).toContainText(/\d+ of 4 working/);
		await expect(tooltip).toContainText(/\d{2}:\d{2}–\d{2}:\d{2}/);
		await page.mouse.move(5, 5);
		await expect(tooltip).toBeHidden();

		// Lagos, London, New York and Tokyo cannot all share 09:00–17:00, so
		// the planner must offer ranked compromise windows instead of a dead end.
		await expect(
			planner.getByText("No single window works for everyone today")
		).toBeVisible();
		const option = planner.locator("button[aria-pressed]").first();
		await expect(option).toBeVisible();
		await option.click();
		await expect(option).toHaveAttribute("aria-pressed", "true");
		await expect(
			planner.getByText(/your time \(\d+ of \d+ cities working\)/)
		).toBeVisible();
		await planner.getByRole("button", { name: "Clear highlight" }).click();
		await expect(option).toHaveAttribute("aria-pressed", "false");

		await planner.locator("details summary").click();
		await expect(planner.getByText("Lagos ↔ London")).toBeVisible();
		await expect(planner.getByText("No shared window").first()).toBeVisible();

		// The timeline and option cards must also fit a small phone cleanly.
		await page.setViewportSize({ width: 360, height: 780 });
		const overflow = await page.evaluate(() => ({
			scroll: document.documentElement.scrollWidth,
			inner: window.innerWidth,
		}));
		expect(overflow.scroll).toBeLessThanOrEqual(overflow.inner + 1);
	});

	test("clock digits use equal fixed-width slots and the card stays put while ticking", async ({
		page,
	}) => {
		await enterDemo(page);
		const clock = page.locator("h1:has([data-digit])").first();
		await expect(clock).toBeVisible();

		const widths = await clock
			.locator("[data-digit]")
			.evaluateAll((els) =>
				els.map((el) => el.getBoundingClientRect().width)
			);
		expect(widths.length).toBeGreaterThanOrEqual(6);
		for (const width of widths) {
			expect(Math.abs(width - widths[0])).toBeLessThan(0.75);
		}

		const before = await clock.boundingBox();
		await page.waitForTimeout(2200);
		const after = await clock.boundingBox();
		expect(before).not.toBeNull();
		expect(after).not.toBeNull();
		expect(Math.abs(after!.x - before!.x)).toBeLessThan(0.75);
		expect(Math.abs(after!.width - before!.width)).toBeLessThan(0.75);
	});

	test("sidebar overlay closes after a nav click, and the pin toggle persists", async ({
		page,
	}) => {
		await enterDemo(page);
		const panel = page.locator("aside.group\\/sidebar > div").first();
		await expect(panel).toBeVisible();

		const collapsed = await panel.boundingBox();
		expect(collapsed).not.toBeNull();
		expect(collapsed!.width).toBeCloseTo(88, 0);

		// force: true skips Playwright's stability wait, which otherwise races with
		// the expansion this very hover triggers (the link widens mid-animation).
		const worldClockLink = page.getByRole("link", { name: "World Clock" });
		await worldClockLink.hover({ force: true });
		await page.waitForTimeout(350);
		const hovered = await panel.boundingBox();
		expect(hovered!.width).toBeCloseTo(216, 0);

		await worldClockLink.click();
		await page.waitForURL("**/dashboard/world-clock");
		await page.mouse.move(900, 500);
		await page.waitForTimeout(350);
		const afterLeave = await panel.boundingBox();
		expect(afterLeave!.width).toBeCloseTo(88, 0);

		await page.getByRole("button", { name: "Pin sidebar open" }).click();
		await page.waitForTimeout(350);
		const pinned = await panel.boundingBox();
		expect(pinned!.width).toBeCloseTo(216, 0);

		await page.reload({ waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await page.waitForTimeout(350);
		const afterReload = await panel.boundingBox();
		expect(afterReload!.width).toBeCloseTo(216, 0);

		await page.getByRole("button", { name: "Collapse sidebar" }).click();
		// The pointer is still over the rail, so hover keeps the overlay open
		// until it leaves; moving away should settle it back to 88px.
		await page.mouse.move(900, 500);
		await page.waitForTimeout(350);
		const unpinned = await panel.boundingBox();
		expect(unpinned!.width).toBeCloseTo(88, 0);
	});

	test("pinning two cities controls the Home cards, uses the white card style, persists and enforces the limit", async ({
		page,
	}) => {
		await enterDemo(page);
		await dismissNotificationPrompt(page);

		const homeCard = (tz: string) => page.locator(`[data-city-card="${tz}"]`);
		await expect(homeCard("America/New_York")).toBeVisible();
		await expect(homeCard("Europe/London")).toBeVisible();
		await expect(homeCard("Asia/Tokyo")).toHaveCount(0);
		expect(
			await homeCard("America/New_York").getAttribute("class")
		).toContain("bg-foreground");
		expect(await homeCard("Europe/London").getAttribute("class")).toContain(
			"bg-foreground"
		);

		await page.goto("/dashboard/world-clock", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		const clockCard = (tz: string) => page.locator(`[data-city-card="${tz}"]`);
		const isCityPatch = (response: { url: () => string; request: () => { method: () => string } }) =>
			response.url().includes("/rest/v1/cities") &&
			response.request().method() === "PATCH";

		await expect(clockCard("America/New_York")).toHaveAttribute(
			"data-pinned",
			"true"
		);
		await expect(clockCard("Europe/London")).toHaveAttribute(
			"data-pinned",
			"true"
		);
		await expect(clockCard("Asia/Tokyo")).toHaveAttribute(
			"data-pinned",
			"false"
		);
		expect(await clockCard("Europe/London").getAttribute("class")).toContain(
			"bg-foreground"
		);
		expect(await clockCard("Asia/Tokyo").getAttribute("class")).not.toContain(
			"bg-foreground"
		);

		// A third pinned city is blocked with a clear message.
		await page.getByRole("button", { name: "Pin Tokyo to Home" }).click();
		await expect(
			page.getByText("You can pin up to 2 cities. Unpin one first.")
		).toBeVisible();
		await expect(clockCard("Asia/Tokyo")).toHaveAttribute(
			"data-pinned",
			"false"
		);

		// Swap London for Tokyo and wait for both server writes.
		const unpinLondon = page.waitForResponse(isCityPatch);
		await page.getByRole("button", { name: "Unpin London from Home" }).click();
		expect((await unpinLondon).ok()).toBeTruthy();
		await expect(clockCard("Europe/London")).toHaveAttribute(
			"data-pinned",
			"false"
		);

		const pinTokyo = page.waitForResponse(isCityPatch);
		await page.getByRole("button", { name: "Pin Tokyo to Home" }).click();
		expect((await pinTokyo).ok()).toBeTruthy();
		await expect(clockCard("Asia/Tokyo")).toHaveAttribute(
			"data-pinned",
			"true"
		);

		// Home reflects the new pinned set and keeps it after a reload.
		await page.goto("/dashboard", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(homeCard("America/New_York")).toBeVisible();
		await expect(homeCard("Asia/Tokyo")).toBeVisible();
		await expect(homeCard("Europe/London")).toHaveCount(0);
		expect(await homeCard("Asia/Tokyo").getAttribute("class")).toContain(
			"bg-foreground"
		);

		await page.reload({ waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(homeCard("Asia/Tokyo")).toBeVisible();
		await expect(homeCard("Europe/London")).toHaveCount(0);

		await page.setViewportSize({ width: 360, height: 780 });
		const overflow = await page.evaluate(() => ({
			scroll: document.documentElement.scrollWidth,
			inner: window.innerWidth,
		}));
		expect(overflow.scroll).toBeLessThanOrEqual(overflow.inner + 1);
		await page.setViewportSize({ width: 1280, height: 900 });

		// Restore the seeded demo state: New York + London pinned.
		await page.goto("/dashboard/world-clock", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		const unpinTokyo = page.waitForResponse(isCityPatch);
		await page.getByRole("button", { name: "Unpin Tokyo from Home" }).click();
		expect((await unpinTokyo).ok()).toBeTruthy();
		await expect(clockCard("Asia/Tokyo")).toHaveAttribute(
			"data-pinned",
			"false"
		);

		const repinLondon = page.waitForResponse(isCityPatch);
		await page.getByRole("button", { name: "Pin London to Home" }).click();
		expect((await repinLondon).ok()).toBeTruthy();
		await expect(clockCard("Europe/London")).toHaveAttribute(
			"data-pinned",
			"true"
		);
	});
});
