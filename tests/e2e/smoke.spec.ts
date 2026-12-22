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
});
