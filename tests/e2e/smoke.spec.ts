import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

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
		const londonCard = page.locator('[data-city-card="Europe/London"]');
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
