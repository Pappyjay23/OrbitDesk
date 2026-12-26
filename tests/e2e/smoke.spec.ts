import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

/**
 * Smoke suite for OrbitDesk. Runs against the built app (`npm run preview`)
 * and signs into the seeded public demo account (supabase/seed.sql).
 */

// Keep the one-time notification prompt out of unrelated smoke tests; the
// notification preferences test opens its own prefs modal explicitly.
test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		try {
			localStorage.setItem(
				"orbitdesk_notification_preferences_v1",
				JSON.stringify({ pushEnabled: false, leadMinutes: 0 })
			);
		} catch {
			// Ignore storage access on non-origin documents.
		}
	});
});

async function dismissNotificationPrompt(page: Page) {
	const overlay = page.locator("div.fixed.inset-0.z-\\[999\\]").first();
	if ((await overlay.count()) === 0) return;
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

let missedRemindersChecked = false;

async function dismissMissedReminders(page: Page) {
	if (missedRemindersChecked) return;
	missedRemindersChecked = true;
	const dismissAll = page.getByRole("button", {
		name: "Dismiss All",
		exact: true,
	});
	try {
		await dismissAll.waitFor({ state: "visible", timeout: 3000 });
		await dismissAll.click();
		await dismissAll.waitFor({ state: "detached", timeout: 3000 });
	} catch {
		// No overdue demo reminders for this run.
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
	await dismissMissedReminders(page);
}

/** A saved place card by label + zone (timezones are no longer unique). */
const savedCityCard = (page: Page, label: string, timezone: string) =>
	page.locator(
		`[data-city-card="${timezone}"][data-city-label="${label}"]:not([data-city-id="current-city"])`
	);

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

	test("reopening the live demo resets the shared workspace", async ({
		page,
	}) => {
		await enterDemo(page);
		await page.goto("/dashboard/world-clock", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(
			savedCityCard(page, "Tokyo", "Asia/Tokyo")
		).toBeVisible();

		// Add a city that would otherwise persist in the shared demo account.
		await page.getByRole("button", { name: /Add another city/i }).click();
		await expect(
			page.getByRole("heading", { name: "Add New City" })
		).toBeVisible();
		await page.getByLabel("Search cities or timezones").fill("Cincinnati");
		const cincinnati = page
			.getByRole("button", { name: /Cincinnati/ })
			.first();
		await expect(cincinnati).toBeVisible({ timeout: 10_000 });
		const cityInsert = page.waitForResponse(
			(response) =>
				response.url().includes("/rest/v1/cities") &&
				response.request().method() === "POST"
		);
		await cincinnati.click();
		expect((await cityInsert).ok()).toBeTruthy();
		await expect(
			savedCityCard(page, "Cincinnati", "America/New_York")
		).toBeVisible();

		await page
			.getByRole("button", { name: "Sign out" })
			.filter({ visible: true })
			.first()
			.click();
		await page.waitForURL("**/login", { timeout: 15_000 });

		// Delay the reset RPC to make the session-gating race deterministic:
		// providers must not fetch/render pre-reset rows while it runs.
		await page.route("**/rest/v1/rpc/reset_demo_workspace", async (route) => {
			await new Promise((resolve) => setTimeout(resolve, 700));
			const response = await route.fetch();
			await route.fulfill({ response });
		});

		// A fresh demo entry resets the workspace back to its seeded state.
		await enterDemo(page);
		// Navigate client-side without a full reload so stale React state or
		// cached/queued rows would be caught immediately.
		const worldClockLink = page.getByRole("link", { name: "World Clock" });
		await worldClockLink.hover({ force: true });
		await worldClockLink.click();
		await page.waitForURL("**/dashboard/world-clock");
		await expect(
			savedCityCard(page, "Cincinnati", "America/New_York")
		).toHaveCount(0);
		await expect(
			savedCityCard(page, "Tokyo", "Asia/Tokyo")
		).toBeVisible();
		await expect(
			savedCityCard(page, "New York", "America/New_York")
		).toHaveAttribute("data-pinned", "true");
		await expect(
			savedCityCard(page, "London", "Europe/London")
		).toHaveAttribute("data-pinned", "true");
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

	test("floating dropdowns flip above, stay in the viewport, and close with Escape", async ({
		page,
	}) => {
		await enterDemo(page);
		await page.setViewportSize({ width: 1280, height: 640 });

		await page.goto("/dashboard/currency", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		const sendLabel = page
			.locator("label")
			.filter({ hasText: "You send" })
			.first();
		await expect(sendLabel).toBeVisible();

		// Move the trigger to the bottom edge so the menu has to flip upward.
		await sendLabel.evaluate((element) =>
			element.scrollIntoView({ block: "end" })
		);
		await page.waitForTimeout(250);
		const trigger = sendLabel.locator("button").first();
		await trigger.click();

		const menu = page.locator("body > [data-floating-menu]");
		await expect(menu).toBeVisible();
		await expect(menu).toHaveAttribute("data-placement", "top");
		const viewport = page.viewportSize()!;
		const menuBox = await menu.boundingBox();
		expect(menuBox).not.toBeNull();
		expect(menuBox!.x).toBeGreaterThanOrEqual(8);
		expect(menuBox!.y).toBeGreaterThanOrEqual(8);
		expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(
			viewport.width - 8 + 0.5
		);
		expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual(
			viewport.height - 8 + 0.5
		);
		// Long option lists stay capped and scroll instead of growing offscreen.
		expect(menuBox!.height).toBeLessThanOrEqual(321);
		expect(menuBox!.height).toBeGreaterThan(120);
		await expect(page.getByLabel("Search currencies")).toBeVisible();
		await expect(page.getByLabel("Search currencies")).toBeFocused();

		// Escape closes only the dropdown and returns focus to its trigger.
		await page.keyboard.press("Escape");
		await expect(menu).toHaveCount(0);
		await expect(trigger).toBeFocused();

		// SelectDropdown inside the Add Transaction modal is portaled, visible
		// within the viewport, and selectable.
		await page.setViewportSize({ width: 1280, height: 800 });
		const modalViewport = page.viewportSize()!;
		await page.goto("/dashboard/finance", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await page.getByRole("button", { name: /^Add$/ }).first().click();
		await expect(page.getByText("Add Transaction")).toBeVisible();

		await page
			.getByRole("button", { name: /^Select Transaction Type$/ })
			.click();
		const selectMenu = page.locator("body > [data-floating-menu]");
		await expect(selectMenu).toBeVisible();
		const selectBox = await selectMenu.boundingBox();
		expect(selectBox).not.toBeNull();
		expect(selectBox!.x).toBeGreaterThanOrEqual(8);
		expect(selectBox!.y).toBeGreaterThanOrEqual(8);
		expect(selectBox!.x + selectBox!.width).toBeLessThanOrEqual(
			modalViewport.width - 8 + 0.5
		);
		expect(selectBox!.y + selectBox!.height).toBeLessThanOrEqual(
			modalViewport.height - 8 + 0.5
		);
		// A short fixed option list fits without an unnecessary scrollbar.
		const typeOverflow = await selectMenu.evaluate((element) => ({
			scrollHeight: element.scrollHeight,
			clientHeight: element.clientHeight,
			overflowY: getComputedStyle(element).overflowY,
		}));
		expect(typeOverflow.overflowY).toBe("hidden");
		expect(typeOverflow.scrollHeight).toBeLessThanOrEqual(
			typeOverflow.clientHeight + 1
		);
		await selectMenu.getByRole("option", { name: "Income" }).click();
		await expect(selectMenu).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Income" })).toBeVisible();

		// Escape closes a nested dropdown without closing the modal.
		await page.getByRole("button", { name: /^Select Category$/ }).click();
		await expect(selectMenu).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(selectMenu).toHaveCount(0);
		await expect(page.getByText("Add Transaction")).toBeVisible();
	});

	test("deleting a finance transaction removes it and syncs to Supabase", async ({
		page,
	}) => {
		await enterDemo(page);
		await dismissNotificationPrompt(page);
		await page.goto("/dashboard/finance/expense", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(
			page.getByRole("heading", { name: "Expense Overview" })
		).toBeVisible();

		const localDate = await page.evaluate(() => {
			const now = new Date();
			const month = String(now.getMonth() + 1).padStart(2, "0");
			const day = String(now.getDate()).padStart(2, "0");
			return `${now.getFullYear()}-${month}-${day}`;
		});
		const description = `Finance delete e2e ${Date.now()}`;

		await page.getByRole("button", { name: "Add Expense" }).click();
		await expect(page.getByText("Add Transaction")).toBeVisible();
		await page.locator("#date").fill(localDate);
		await page.locator("#description").fill(description);
		await page.locator("#amount").fill("123");

		await page.getByRole("button", { name: /^Select Category$/ }).click();
		const menu = page.locator("body > [data-floating-menu]");
		await expect(menu).toBeVisible();
		await menu.getByRole("option", { name: "Food" }).click();
		await expect(page.getByRole("button", { name: "Food" })).toBeVisible();

		await page
			.getByRole("button", { name: /^Select Transaction Type$/ })
			.click();
		await expect(menu).toBeVisible();
		await menu.getByRole("option", { name: "Expense" }).click();

		const create = page.waitForResponse(
			(response) =>
				response.url().includes("/rest/v1/transactions") &&
				response.request().method() === "POST"
		);
		await page.getByRole("button", { name: "Submit", exact: true }).click();
		expect((await create).ok()).toBeTruthy();
		await expect(page.getByText("Add Transaction")).toHaveCount(0);

		const transactionText = page.getByText(description, { exact: true });
		await expect(transactionText).toBeVisible();

		await page.getByLabel(`Delete ${description}`).click();
		await expect(
			page.getByRole("heading", { name: "Delete Transaction" })
		).toBeVisible();
		const deletion = page.waitForResponse(
			(response) =>
				response.url().includes("/rest/v1/transactions") &&
				response.request().method() === "DELETE"
		);
		await page.getByRole("button", { name: "Yes, Delete" }).click();
		expect((await deletion).ok()).toBeTruthy();

		await expect(
			page.getByRole("heading", { name: "Delete Transaction" })
		).toHaveCount(0);
		await expect(transactionText).toHaveCount(0);
		const chip = page.getByRole("button", { name: /Sync status:/ });
		await expect(chip).toHaveAttribute("aria-label", "Sync status: Synced", {
			timeout: 5000,
		});
		await expect(
			page.getByText(/retry syncing automatically|Couldn't delete/i)
		).toHaveCount(0);

		await page.reload({ waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(page.getByText(description, { exact: true })).toHaveCount(0);
	});

	test("timezone search resolves city names like Cincinnati in tasks and World Clock", async ({
		page,
	}) => {
		await enterDemo(page);

		// Task timezone picker: a city not present in IANA zone IDs maps to its zone.
		await page.goto("/dashboard/task-manager", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await page.getByRole("button", { name: /^Add Task$/i }).click();
		await page.locator("#title").waitFor({ state: "visible" });
		await page.locator("#task-timezone").click();
		await expect(page.getByLabel("Search timezones")).toBeFocused();
		await page.getByLabel("Search timezones").fill("Cincinnati");
		const cincinnatiOption = page
			.getByRole("option", { name: /Cincinnati/ })
			.first();
		await expect(cincinnatiOption).toBeVisible({ timeout: 10_000 });
		await expect(cincinnatiOption).toContainText("Ohio");
		await expect(cincinnatiOption).toContainText("America/New_York");
		await cincinnatiOption.click();
		await expect(page.locator("#task-timezone")).toContainText(
			"New York — EST · GMT-5"
		);
		await page.mouse.click(100, 500);
		await expect(page.locator("#title")).toHaveCount(0);

		// World Clock add-city modal: search the same city and keep display name.
		await page.goto("/dashboard/world-clock", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await page.getByRole("button", { name: /Add another city/i }).click();
		await expect(
			page.getByRole("heading", { name: "Add New City" })
		).toBeVisible();
		await page.getByLabel("Search cities or timezones").fill("Cincinnati");
		const cityResult = page
			.getByRole("button", { name: /Cincinnati/ })
			.first();
		await expect(cityResult).toBeVisible({ timeout: 10_000 });
		await expect(cityResult).toContainText("Ohio, United States");
		await expect(cityResult).toContainText("America/New_York");
		// Close without adding so the seeded demo workspace stays unchanged.
		await page
			.getByRole("button", { name: "Close add city dialog" })
			.click();
		await expect(
			page.getByRole("heading", { name: "Add New City" })
		).toHaveCount(0);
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
		await expect(tooltip).toContainText(/\d+ of \d+ working/);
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

		const homeCard = (label: string, tz: string) =>
			savedCityCard(page, label, tz);
		await expect(homeCard("New York", "America/New_York")).toBeVisible();
		await expect(homeCard("London", "Europe/London")).toBeVisible();
		await expect(homeCard("Tokyo", "Asia/Tokyo")).toHaveCount(0);
		expect(
			await homeCard("New York", "America/New_York").getAttribute("class")
		).toContain("bg-foreground");
		expect(
			await homeCard("London", "Europe/London").getAttribute("class")
		).toContain("bg-foreground");

		await page.goto("/dashboard/world-clock", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		const clockCard = (label: string, tz: string) =>
			savedCityCard(page, label, tz);
		const isCityPatch = (response: { url: () => string; request: () => { method: () => string } }) =>
			response.url().includes("/rest/v1/cities") &&
			response.request().method() === "PATCH";

		await expect(clockCard("New York", "America/New_York")).toHaveAttribute(
			"data-pinned",
			"true"
		);
		await expect(clockCard("London", "Europe/London")).toHaveAttribute(
			"data-pinned",
			"true"
		);
		await expect(clockCard("Tokyo", "Asia/Tokyo")).toHaveAttribute(
			"data-pinned",
			"false"
		);
		expect(
			await clockCard("London", "Europe/London").getAttribute("class")
		).toContain("bg-foreground");
		expect(
			await clockCard("Tokyo", "Asia/Tokyo").getAttribute("class")
		).not.toContain("bg-foreground");

		// A third pinned city is blocked with a clear message.
		await page.getByRole("button", { name: "Pin Tokyo to Home" }).click();
		await expect(
			page.getByText("You can pin up to 2 cities. Unpin one first.")
		).toBeVisible();
		await expect(clockCard("Tokyo", "Asia/Tokyo")).toHaveAttribute(
			"data-pinned",
			"false"
		);

		// Swap London for Tokyo and wait for both server writes.
		const unpinLondon = page.waitForResponse(isCityPatch);
		await page.getByRole("button", { name: "Unpin London from Home" }).click();
		expect((await unpinLondon).ok()).toBeTruthy();
		await expect(clockCard("London", "Europe/London")).toHaveAttribute(
			"data-pinned",
			"false"
		);

		const pinTokyo = page.waitForResponse(isCityPatch);
		await page.getByRole("button", { name: "Pin Tokyo to Home" }).click();
		expect((await pinTokyo).ok()).toBeTruthy();
		await expect(clockCard("Tokyo", "Asia/Tokyo")).toHaveAttribute(
			"data-pinned",
			"true"
		);

		// Home reflects the new pinned set and keeps it after a reload.
		await page.goto("/dashboard", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(homeCard("New York", "America/New_York")).toBeVisible();
		await expect(homeCard("Tokyo", "Asia/Tokyo")).toBeVisible();
		await expect(homeCard("London", "Europe/London")).toHaveCount(0);
		expect(
			await homeCard("Tokyo", "Asia/Tokyo").getAttribute("class")
		).toContain("bg-foreground");

		await page.reload({ waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(homeCard("Tokyo", "Asia/Tokyo")).toBeVisible();
		await expect(homeCard("London", "Europe/London")).toHaveCount(0);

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
		await expect(clockCard("Tokyo", "Asia/Tokyo")).toHaveAttribute(
			"data-pinned",
			"false"
		);

		const repinLondon = page.waitForResponse(isCityPatch);
		await page.getByRole("button", { name: "Pin London to Home" }).click();
		expect((await repinLondon).ok()).toBeTruthy();
		await expect(clockCard("London", "Europe/London")).toHaveAttribute(
			"data-pinned",
			"true"
		);
	});

	test("command palette searches pages and tasks, runs actions and toggles with Ctrl+K", async ({
		page,
	}) => {
		await enterDemo(page);
		await dismissNotificationPrompt(page);
		await page.keyboard.press("Control+k");
		const dialog = page.getByRole("dialog", { name: "Command palette" });
		await expect(dialog).toBeVisible();
		await expect(dialog.getByRole("option").first()).toBeVisible();

		const input = dialog.getByRole("combobox");
		await input.fill("world");
		await expect(dialog.getByRole("option")).toHaveCount(1);
		await input.press("Enter");
		await page.waitForURL("**/dashboard/world-clock");
		await expect(dialog).toHaveCount(0);
		await dismissNotificationPrompt(page);

		await page.keyboard.press("Control+k");
		await expect(dialog).toBeVisible();
		await dialog.getByRole("combobox").fill("Book flights");
		await expect(dialog.getByRole("option")).toHaveCount(1);
		await expect(dialog.getByRole("option")).toContainText(
			"Book flights for Tokyo trip"
		);
		await dialog.getByRole("combobox").press("Enter");
		await page.waitForURL(/\/dashboard\/task-manager/);
		await expect(page.getByText("Task Details")).toBeVisible();
		await expect(
			page.getByText("Book flights for Tokyo trip").last()
		).toBeVisible();
		await page.mouse.click(100, 500);
		await expect(page.getByText("Task Details")).toBeHidden();

		const initialTheme = await page.evaluate(() =>
			document.documentElement.getAttribute("data-theme")
		);
		const toggledTheme = initialTheme === "dark" ? "light" : "dark";

		await page.keyboard.press("Control+k");
		await expect(dialog).toBeVisible();
		await dialog.getByRole("combobox").fill("theme");
		await expect(dialog.getByRole("option")).toHaveCount(1);
		await dialog.getByRole("combobox").press("Enter");
		await expect
			.poll(() =>
				page.evaluate(() => document.documentElement.getAttribute("data-theme"))
			)
			.toBe(toggledTheme);

		await page.keyboard.press("Control+k");
		await expect(dialog).toBeVisible();
		await dialog.getByRole("combobox").fill("theme");
		await expect(dialog.getByRole("option")).toHaveCount(1);
		await dialog.getByRole("combobox").press("Enter");
		await expect
			.poll(() =>
				page.evaluate(() => document.documentElement.getAttribute("data-theme"))
			)
			.toBe(initialTheme);

		// Export my data (.zip) runs from the palette and downloads a valid ZIP.
		await page.keyboard.press("Control+k");
		await expect(dialog).toBeVisible();
		await dialog.getByRole("combobox").fill("export");
		await expect(dialog.getByRole("option")).toHaveCount(1);
		await expect(dialog.getByRole("option")).toContainText(
			"Export my data (.zip)"
		);
		const [zipDownload] = await Promise.all([
			page.waitForEvent("download"),
			dialog.getByRole("combobox").press("Enter"),
		]);
		expect(zipDownload.suggestedFilename()).toMatch(
			/^orbitdesk-export-\d{4}-\d{2}-\d{2}\.zip$/
		);
		const zipBytes = await readFile((await zipDownload.path()) as string);
		expect(zipBytes.subarray(0, 4).toString("hex")).toBe("504b0304");

		await page.keyboard.press("Control+k");
		await expect(dialog).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(dialog).toHaveCount(0);

		// Escape inside the palette must not also unpin the sidebar.
		await page.getByRole("button", { name: "Pin sidebar open" }).click();
		await expect(
			page.getByRole("button", { name: "Collapse sidebar" })
		).toBeVisible();
		await page.keyboard.press("Control+k");
		await expect(dialog).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(dialog).toHaveCount(0);
		await expect(
			page.getByRole("button", { name: "Collapse sidebar" })
		).toBeVisible();
	});

	test("notification preferences persist lead time and Escape stays scoped", async ({
		page,
	}) => {
		await enterDemo(page);
		await dismissNotificationPrompt(page);

		const isPrefsWrite = (response: {
			url: () => string;
			request: () => { method: () => string };
		}) =>
			response.url().includes("/rest/v1/notification_preferences") &&
			["POST", "PATCH"].includes(response.request().method());

		const openPrefs = async () => {
			await page.keyboard.press("Control+k");
			const palette = page.getByRole("dialog", { name: "Command palette" });
			await expect(palette).toBeVisible();
			await palette.getByRole("combobox").fill("notifications");
			await expect(palette.getByRole("option")).toHaveCount(1);
			await expect(palette.getByRole("option")).toContainText(
				"Notification preferences"
			);
			await palette.getByRole("combobox").press("Enter");
			const prefs = page.getByRole("dialog", {
				name: "Notification preferences",
			});
			await expect(prefs).toBeVisible();
			return prefs;
		};

		let prefsDialog = await openPrefs();
		await expect(
			prefsDialog.getByRole("switch", { name: "Push reminders" })
		).toBeVisible();

		const setLead = page.waitForResponse(isPrefsWrite);
		await prefsDialog.getByRole("button", { name: "15 min before" }).click();
		expect((await setLead).ok()).toBeTruthy();
		await expect(
			prefsDialog.getByRole("button", { name: "15 min before" })
		).toHaveAttribute("aria-pressed", "true");

		// Persisted across reload.
		await page.reload({ waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		prefsDialog = await openPrefs();
		await expect(
			prefsDialog.getByRole("button", { name: "15 min before" })
		).toHaveAttribute("aria-pressed", "true");

		// Escape closes only the preferences dialog, not the pinned sidebar.
		await prefsDialog
			.getByRole("button", { name: "Close notification preferences" })
			.click();
		await expect(prefsDialog).toHaveCount(0);
		await page.getByRole("button", { name: "Pin sidebar open" }).click();
		await expect(
			page.getByRole("button", { name: "Collapse sidebar" })
		).toBeVisible();
		prefsDialog = await openPrefs();
		await page.keyboard.press("Escape");
		await expect(prefsDialog).toHaveCount(0);
		await expect(
			page.getByRole("button", { name: "Collapse sidebar" })
		).toBeVisible();

		// Restore the demo default so later runs start clean.
		prefsDialog = await openPrefs();
		const restoreLead = page.waitForResponse(isPrefsWrite);
		await prefsDialog.getByRole("button", { name: "At due time" }).click();
		expect((await restoreLead).ok()).toBeTruthy();
		await expect(
			prefsDialog.getByRole("button", { name: "At due time" })
		).toHaveAttribute("aria-pressed", "true");
		await prefsDialog
			.getByRole("button", { name: "Close notification preferences" })
			.click();
		await expect(prefsDialog).toHaveCount(0);
	});

	test("sync status chip shows offline pending changes and flushes when back online", async ({
		page,
	}) => {
		await enterDemo(page);
		await dismissNotificationPrompt(page);

		const chip = page.getByRole("button", { name: /Sync status:/ });
		await expect(chip).toHaveAttribute("aria-label", "Sync status: Synced");

		await page.goto("/dashboard/world-clock", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		const londonCard = savedCityCard(page, "London", "Europe/London");
		await expect(londonCard).toHaveAttribute("data-pinned", "true");

		// Simulate offline work: the existing offline pill owns connectivity,
		// while the sync chip reports only pending operations.
		await page.context().setOffline(true);
		await expect(
			page.getByText("Offline", { exact: true }).filter({ visible: true })
		).toBeVisible();
		await page.getByRole("button", { name: "Unpin London from Home" }).click();
		await expect(londonCard).toHaveAttribute("data-pinned", "false");
		await expect(chip).toHaveAttribute("aria-label", "Sync status: 1 pending");

		// Mobile: the portaled popover must paint above the music widget.
		await page.setViewportSize({ width: 390, height: 844 });
		await chip.click();
		const popover = page.getByRole("dialog", {
			name: "Sync status details",
		});
		await expect(popover).toBeVisible();
		await expect(popover).toContainText(
			"Changes are saved on this device"
		);
		await expect(
			popover.locator('[data-outbox-area="cities"]')
		).toContainText("1");
		await expect(
			popover.getByRole("button", { name: "Sync now" })
		).toHaveCount(0);
		const popoverOnTop = await popover.evaluate((element) => {
			const rect = element.getBoundingClientRect();
			const topNode = document.elementFromPoint(
				rect.left + rect.width / 2,
				rect.top + 16
			);
			return Boolean(topNode && element.contains(topNode));
		});
		expect(popoverOnTop).toBe(true);
		await page.keyboard.press("Escape");
		await expect(popover).toHaveCount(0);
		await page.setViewportSize({ width: 1280, height: 720 });

		// Back online: the city outbox auto-flushes and the chip returns to Synced.
		await page.context().setOffline(false);
		await expect(chip).toHaveAttribute("aria-label", "Sync status: Synced", {
			timeout: 15_000,
		});

		// Server state actually persisted.
		await page.reload({ waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(londonCard).toHaveAttribute("data-pinned", "false");

		// Restore the seeded demo state.
		const restore = page.waitForResponse(
			(response) =>
				response.url().includes("/rest/v1/cities") &&
				response.request().method() === "PATCH"
		);
		await page.getByRole("button", { name: "Pin London to Home" }).click();
		expect((await restore).ok()).toBeTruthy();
		await expect(londonCard).toHaveAttribute("data-pinned", "true");
	});

	test("clock and task order stays identical when offline", async ({ page }) => {
		await enterDemo(page);
		await dismissNotificationPrompt(page);

		await page.goto("/dashboard/world-clock", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(page.locator("[data-city-card]").first()).toBeVisible();
		const onlineCities = await page
			.locator("[data-city-card]")
			.evaluateAll((elements) =>
				elements.map((element) => element.getAttribute("data-city-card"))
			);

		await page.goto("/dashboard/task-manager", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await page.getByRole("button", { name: /Upcoming/i }).click();
		const taskCards = page.locator("div.group");
		await expect(taskCards.first()).toBeVisible();
		const onlineTasks = await taskCards.locator("h3").allInnerTexts();
		expect(onlineTasks.length).toBeGreaterThan(0);

		await page.context().setOffline(true);
		await expect(
			page.getByText("Offline", { exact: true }).filter({ visible: true })
		).toBeVisible();
		await expect
			.poll(() => taskCards.locator("h3").allInnerTexts())
			.toEqual(onlineTasks);

		// Client-side navigation works offline and reads cities from IndexedDB.
		await page.getByRole("link", { name: "World Clock" }).click({
			force: true,
		});
		await page.waitForURL("**/dashboard/world-clock");
		await expect(page.locator("[data-city-card]").first()).toBeVisible();
		const offlineCities = await page
			.locator("[data-city-card]")
			.evaluateAll((elements) =>
				elements.map((element) => element.getAttribute("data-city-card"))
			);
		expect(offlineCities).toEqual(onlineCities);

		await page.context().setOffline(false);
	});
});

test.describe("home clock fit and reconnect resilience", () => {
	test.use({ timezoneId: "Africa/Lagos" });

	test("home clocks stay inside their cards at small widths for 06:41:29", async ({
		page,
	}) => {
		await enterDemo(page);
		await dismissNotificationPrompt(page);
		await expect(
			savedCityCard(page, "London", "Europe/London")
		).toBeVisible();

		// 18:41:29 WAT -> 06:41:29 PM in the fixed-width clock.
		await page.clock.setFixedTime(new Date("2026-12-25T17:41:29.000Z"));
		const currentClock = page.locator('[data-home-clock="current"]');
		await expect(currentClock).toContainText("06:41:29", {
			timeout: 3000,
		});
		await expect(currentClock).toContainText("PM");

		for (const width of [320, 360, 375]) {
			await page.setViewportSize({ width, height: 844 });
			await page.waitForTimeout(150);

			const layout = await page.evaluate(() => {
				return Array.from(
					document.querySelectorAll<HTMLElement>("[data-home-clock]")
				).map((row) => {
					const card = row.closest<HTMLElement>(
						"[data-home-clock-card], [data-city-id]"
					);
					if (!card) return null;
					const style = getComputedStyle(card);
					const cardRect = card.getBoundingClientRect();
					const clock = row.querySelector<HTMLElement>("h1, h3") ?? row;
					const clockRect = clock.getBoundingClientRect();
					const ampmRect = row.children[1]?.getBoundingClientRect();
					const paddingLeft = parseFloat(style.paddingLeft) || 0;
					const paddingRight = parseFloat(style.paddingRight) || 0;
					const borderLeft = parseFloat(style.borderLeftWidth) || 0;
					const borderRight = parseFloat(style.borderRightWidth) || 0;
					return {
						label: card.getAttribute("data-city-label") || "current",
						cardOverflow: card.scrollWidth - card.clientWidth,
						left: Math.min(
							clockRect.left,
							ampmRect?.left ?? clockRect.left
						),
						right: Math.max(
							clockRect.right,
							ampmRect?.right ?? clockRect.right
						),
						contentLeft: cardRect.left + paddingLeft + borderLeft,
						contentRight: cardRect.right - paddingRight - borderRight,
					};
				});
			});

			const measured = layout.filter(Boolean) as Array<{
				label: string;
				cardOverflow: number;
				left: number;
				right: number;
				contentLeft: number;
				contentRight: number;
			}>;
			expect(measured.length).toBeGreaterThanOrEqual(3);
			for (const item of measured) {
				expect(
					item.cardOverflow,
					`${item.label} card scroll width at ${width}px`
				).toBeLessThanOrEqual(1);
				expect(
					item.left,
					`${item.label} clock left edge at ${width}px`
				).toBeGreaterThanOrEqual(item.contentLeft - 0.5);
				expect(
					item.right,
					`${item.label} clock right edge at ${width}px`
				).toBeLessThanOrEqual(item.contentRight + 0.5);
			}
		}
	});

	test("reconnect refresh failures retry silently without saved-copy errors", async ({
		page,
	}) => {
		const isGet = (response: {
			url: () => string;
			request: () => { method: () => string };
		}) => response.request().method() === "GET";
		const isEndpoint = (
			response: { url: () => string },
			endpoint: "tasks" | "transactions" | "cities"
		) => response.url().includes(`/rest/v1/${endpoint}`);
		const initial = {
			tasks: page.waitForResponse(
				(response) =>
					isGet(response) &&
					isEndpoint(response, "tasks") &&
					response.ok()
			),
			transactions: page.waitForResponse(
				(response) =>
					isGet(response) &&
					isEndpoint(response, "transactions") &&
					response.ok()
			),
			cities: page.waitForResponse(
				(response) =>
					isGet(response) &&
					isEndpoint(response, "cities") &&
					response.ok()
			),
		};

		await enterDemo(page);
		await Promise.all([
			initial.tasks,
			initial.transactions,
			initial.cities,
		]);
		await dismissNotificationPrompt(page);

		// Mount the World Clock screen before reconnecting so the old inline
		// "Couldn't reach the server" fallback banner would be visible too.
		await page.goto("/dashboard/world-clock", {
			waitUntil: "domcontentloaded",
		});
		await dismissNotificationPrompt(page);
		await expect(
			savedCityCard(page, "London", "Europe/London")
		).toBeVisible();
		await page.waitForTimeout(300);

		const forcedFailures = { tasks: 0, transactions: 0, cities: 0 };
		const failNext = { tasks: true, transactions: true, cities: true };
		const endpointPatterns = [
			["tasks", "**/rest/v1/tasks*"],
			["transactions", "**/rest/v1/transactions*"],
			["cities", "**/rest/v1/cities*"],
		] as const;
		for (const [endpoint, pattern] of endpointPatterns) {
			await page.route(pattern, async (route) => {
				if (route.request().method() !== "GET") {
					await route.continue();
					return;
				}
				if (failNext[endpoint]) {
					failNext[endpoint] = false;
					forcedFailures[endpoint] += 1;
					await route.fulfill({
						status: 503,
						contentType: "application/json",
						body: JSON.stringify({ message: "temporary reconnect failure" }),
					});
					return;
				}
				await route.continue();
			});
		}

		await page.context().setOffline(true);
		await expect(
			page.getByText("Offline", { exact: true }).filter({ visible: true })
		).toBeVisible();

		const retrySuccess = {
			tasks: page.waitForResponse(
				(response) =>
					isGet(response) &&
					isEndpoint(response, "tasks") &&
					response.ok()
			),
			transactions: page.waitForResponse(
				(response) =>
					isGet(response) &&
					isEndpoint(response, "transactions") &&
					response.ok()
			),
			cities: page.waitForResponse(
				(response) =>
					isGet(response) &&
					isEndpoint(response, "cities") &&
					response.ok()
			),
		};
		await page.context().setOffline(false);
		await Promise.all([
			retrySuccess.tasks,
			retrySuccess.transactions,
			retrySuccess.cities,
		]);
		expect(forcedFailures).toEqual({
			tasks: 1,
			transactions: 1,
			cities: 1,
		});

		await expect(
			page
				.locator("[data-sonner-toast]")
				.filter({ hasText: /Couldn't refresh|saved copy/i })
		).toHaveCount(0);
		await expect(
			page.getByText(/Couldn't reach the server/i)
		).toHaveCount(0);
		await expect(
			savedCityCard(page, "London", "Europe/London")
		).toBeVisible();
	});
});

test.describe("multiple places in one timezone", () => {
	// Keep the detected current city distinct from Lagos so saved places use
	// clean labels in selectors.
	test.use({ timezoneId: "America/Chicago" });

	test("saves Lagos and Abeokuta independently, allows custom labels, pins and deletes one", async ({
		page,
	}) => {
		await enterDemo(page);
		await dismissNotificationPrompt(page);
		await page.goto("/dashboard/world-clock", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);

		const isCityInsert = (response: {
			url: () => string;
			request: () => { method: () => string };
		}) =>
			response.url().includes("/rest/v1/cities") &&
			response.request().method() === "POST";
		const isCityPatch = (response: {
			url: () => string;
			request: () => { method: () => string };
		}) =>
			response.url().includes("/rest/v1/cities") &&
			response.request().method() === "PATCH";
		const isCityDelete = (response: {
			url: () => string;
			request: () => { method: () => string };
		}) =>
			response.url().includes("/rest/v1/cities") &&
			response.request().method() === "DELETE";

		const cityCard = (label: string) =>
			page.locator(
				`[data-city-id]:not([data-city-id="current-city"])[data-city-label="${label}"]`
			);
		const searchInput = page.getByLabel("Search cities or timezones");
		const openAddCity = async () => {
			await page.getByRole("button", { name: /Add another city/i }).click();
			await expect(
				page.getByRole("heading", { name: "Add New City" })
			).toBeVisible();
		};
		const addCityResult = async (
			query: string,
			detail: string,
			customName?: string
		) => {
			await openAddCity();
			await searchInput.fill(query);
			if (customName) {
				await page.getByLabel("Optional city display name").fill(customName);
			}
			const option = page
				.getByRole("button", { name: new RegExp(query, "i") })
				.filter({ hasText: detail })
				.first();
			await expect(option).toBeVisible({ timeout: 10_000 });
			await expect(option).toBeEnabled();
			const insert = page.waitForResponse(isCityInsert);
			await option.click();
			expect((await insert).ok()).toBeTruthy();
			return option;
		};
		const deleteSavedCity = async (label: string) => {
			const card = cityCard(label);
			await expect(card).toBeVisible();
			await page.getByRole("button", { name: `Remove ${label}` }).click();
			const removal = page.waitForResponse(isCityDelete);
			await page.getByRole("button", { name: "Yes, Delete" }).click();
			expect((await removal).ok()).toBeTruthy();
			await expect(card).toHaveCount(0);
		};
		const setPinned = async (label: string, pinned: boolean) => {
			const patch = page.waitForResponse(isCityPatch);
			await page
				.getByRole("button", {
					name: pinned
						? `Pin ${label} to Home`
						: `Unpin ${label} from Home`,
				})
				.click();
			expect((await patch).ok()).toBeTruthy();
			await expect(cityCard(label)).toHaveAttribute(
				"data-pinned",
				pinned ? "true" : "false"
			);
		};

		// Both places exist in the lazy city index and resolve to Africa/Lagos.
		await addCityResult("Lagos", "Lagos, Nigeria");
		await expect(cityCard("Lagos")).toBeVisible();

		await openAddCity();
		await searchInput.fill("Abeokuta");
		const abeokutaOption = page
			.getByRole("button", { name: /Abeokuta/ })
			.filter({ hasText: "Ogun, Nigeria" })
			.first();
		await expect(abeokutaOption).toBeVisible({ timeout: 10_000 });
		await expect(abeokutaOption).toBeEnabled();
		await expect(abeokutaOption).toContainText("Same zone as Lagos");
		const abeokutaInsert = page.waitForResponse(isCityInsert);
		await abeokutaOption.click();
		expect((await abeokutaInsert).ok()).toBeTruthy();

		await expect(cityCard("Abeokuta")).toBeVisible();
		await expect(page.locator('[data-city-card="Africa/Lagos"]')).toHaveCount(
			2
		);

		// Identical place is blocked; a custom display name makes it distinct.
		await openAddCity();
		await searchInput.fill("Lagos");
		const duplicateLagos = page
			.getByRole("button", { name: /Lagos/ })
			.filter({ hasText: "Lagos, Nigeria" })
			.first();
		await expect(duplicateLagos).toBeVisible({ timeout: 10_000 });
		await expect(duplicateLagos).toBeDisabled();
		await expect(duplicateLagos).toContainText("Added");

		await page
			.getByLabel("Optional city display name")
			.fill("Lagos — Office");
		await expect(duplicateLagos).toBeEnabled();
		await expect(duplicateLagos).toContainText("Same zone as Lagos");
		const officeInsert = page.waitForResponse(isCityInsert);
		await duplicateLagos.click();
		expect((await officeInsert).ok()).toBeTruthy();
		await expect(cityCard("Lagos — Office")).toBeVisible();
		await deleteSavedCity("Lagos — Office");

		// Pins are per saved place: same-zone places pin independently.
		await setPinned("New York", false);
		await setPinned("London", false);
		await setPinned("Lagos", true);
		await expect(cityCard("Abeokuta")).toHaveAttribute(
			"data-pinned",
			"false"
		);
		await setPinned("Abeokuta", true);
		await expect(cityCard("Lagos")).toHaveAttribute("data-pinned", "true");

		await page.goto("/dashboard", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(
			page.locator('[data-city-card="Africa/Lagos"][data-city-label="Lagos"]')
		).toBeVisible();
		await expect(
			page.locator(
				'[data-city-card="Africa/Lagos"][data-city-label="Abeokuta"]'
			)
		).toBeVisible();

		// Deleting Lagos leaves Abeokuta (same timezone) untouched on the server.
		await page.goto("/dashboard/world-clock", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await deleteSavedCity("Lagos");
		await expect(cityCard("Abeokuta")).toBeVisible();

		await page.reload({ waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		await expect(cityCard("Abeokuta")).toBeVisible();
		await expect(cityCard("Lagos")).toHaveCount(0);

		// Restore the seeded demo account: remove Abeokuta and re-pin NY + London.
		await deleteSavedCity("Abeokuta");
		await setPinned("New York", true);
		await setPinned("London", true);
	});
});

test.describe("task timezones and calendar export", () => {
	test.use({ timezoneId: "Africa/Lagos" });

	test("shows local times with the original zone, converts on edit, and exports .ics", async ({
		page,
	}) => {
		await enterDemo(page);
		await dismissNotificationPrompt(page);
		await page.goto("/dashboard/task-manager", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);

		// Seeded Tokyo task: 9:00 AM JST displays as 1:00 AM Lagos time.
		await page.getByRole("button", { name: /Upcoming/i }).click();
		const tokyoCard = page
			.locator("div.group")
			.filter({ hasText: "Book flights for Tokyo trip" })
			.first();
		await expect(tokyoCard).toContainText("1:00 AM");
		await expect(tokyoCard).toContainText("your time");
		await expect(tokyoCard).toContainText("Set for 9:00 AM GMT+9");

		await tokyoCard.click();
		await expect(page.getByText("Task Details")).toBeVisible();
		await expect(
			page.getByText(/your time · Africa\/Lagos/)
		).toBeVisible();
		await expect(
			page.getByText(/Set in Asia\/Tokyo \(GMT\+9\)/)
		).toBeVisible();

		const [singleDownload] = await Promise.all([
			page.waitForEvent("download"),
			page.getByRole("button", { name: /Add to calendar/i }).click(),
		]);
		expect(singleDownload.suggestedFilename()).toBe(
			"book-flights-for-tokyo-trip.ics"
		);
		const singleIcs = await readFile(
			(await singleDownload.path()) as string,
			"utf8"
		);
		expect(singleIcs).toContain("BEGIN:VEVENT");
		expect(singleIcs).toContain("SUMMARY:Book flights for Tokyo trip");
		expect(singleIcs).toMatch(/DTSTART:\d{8}T\d{6}Z/);

		// Close the details modal via the backdrop, then reload to test export.
		await page.mouse.click(100, 500);
		await page.goto("/dashboard/task-manager", { waitUntil: "networkidle" });
		await dismissNotificationPrompt(page);
		const [allDownload] = await Promise.all([
			page.waitForEvent("download"),
			page.getByRole("button", { name: /Export \.ics/i }).click(),
		]);
		expect(allDownload.suggestedFilename()).toBe("orbitdesk-tasks.ics");
		const allIcs = await readFile(
			(await allDownload.path()) as string,
			"utf8"
		);
		expect(allIcs).toContain("X-WR-CALNAME:OrbitDesk Tasks");
		expect(allIcs.match(/BEGIN:VEVENT/g)?.length).toBeGreaterThan(0);

		// Create a task in New York time (2:00 PM EST = 8:00 PM Lagos).
		await page.getByRole("button", { name: /^Add Task$/i }).click();
		await page.locator("#title").fill("Timezone e2e task");
		await page.locator("#description").fill("Check timezone conversion");
		await page.locator("#date").fill("2027-01-15");
		await page.locator("#time").fill("14:00");
		await page.locator("#task-timezone").click();
		await expect(page.getByLabel("Search timezones")).toBeFocused();
		await page.getByLabel("Search timezones").fill("New York");
		await page.getByRole("option", { name: /New York/ }).first().click();
		await expect(page.getByText(/Saved as/)).toContainText(
			"15th January 2027, 2:00 PM EST"
		);
		await expect(page.getByText(/Saved as/)).toContainText("8:00 PM");
		await page.getByRole("button", { name: /^Submit$/ }).click();
		await expect(page.locator("#title")).toHaveCount(0, { timeout: 8000 });

		await page.getByRole("button", { name: /Upcoming/i }).click();
		const createdCard = page
			.locator("div.group")
			.filter({ hasText: "Timezone e2e task" })
			.first();
		await expect(createdCard).toContainText("8:00 PM");
		await expect(createdCard).toContainText("your time");
		await expect(createdCard).toContainText("Set for 2:00 PM EST");

		// Edit: switching the timezone to UTC converts 2:00 PM EST -> 7:00 PM
		// UTC without moving the deadline instant.
		await createdCard.getByRole("button", { name: /Edit/i }).click();
		await expect(page.locator("#date")).toHaveValue("2027-01-15");
		await expect(page.locator("#time")).toHaveValue("14:00");
		await expect(page.locator("#task-timezone")).toContainText(
			"New York — EST · GMT-5"
		);
		await page.locator("#task-timezone").click();
		await page.getByLabel("Search timezones").fill("UTC");
		await page.getByRole("option", { name: /^UTC/ }).first().click();
		await expect(page.locator("#time")).toHaveValue("19:00");
		await expect(page.locator("#date")).toHaveValue("2027-01-15");
		await expect(page.getByText(/Saved as/)).toContainText(
			"15th January 2027, 7:00 PM UTC"
		);
		await expect(page.getByText(/Saved as/)).toContainText("8:00 PM");
		await page.getByRole("button", { name: /^Submit$/ }).click();
		await expect(page.locator("#title")).toHaveCount(0, { timeout: 8000 });

		const updatedCard = page
			.locator("div.group")
			.filter({ hasText: "Timezone e2e task" })
			.first();
		await expect(updatedCard).toContainText("8:00 PM");
		await expect(updatedCard).toContainText("Set for 7:00 PM UTC");

		// Clean up the demo account.
		await updatedCard.getByRole("button", { name: /Delete/i }).click();
		await page.getByRole("button", { name: /Yes, Delete/i }).click();
		await expect(
			page.locator("div.group").filter({ hasText: "Timezone e2e task" })
		).toHaveCount(0, { timeout: 8000 });
	});
});
