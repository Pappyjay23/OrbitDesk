import { describe, expect, it } from "vitest";
import {
	computeFloatingPosition,
	type FloatingRect,
} from "@/utils/floatingPosition";

const rect = (
	top: number,
	left: number,
	width = 120,
	height = 32
): FloatingRect => ({
	top,
	bottom: top + height,
	left,
	right: left + width,
	width,
	height,
});

describe("computeFloatingPosition", () => {
	it("opens below when the menu fits below the trigger", () => {
		const position = computeFloatingPosition({
			trigger: rect(100, 40, 100),
			menuHeight: 200,
			menuWidth: 160,
			viewportWidth: 800,
			viewportHeight: 600,
		});

		expect(position).toEqual({
			placement: "bottom",
			left: 40,
			top: 140,
			width: 160,
			maxWidth: 784,
			maxHeight: 200,
			scrolls: false,
		});
	});

	it("flips above when there is not enough room below", () => {
		const position = computeFloatingPosition({
			trigger: rect(540, 40, 100),
			menuHeight: 180,
			menuWidth: 160,
			viewportWidth: 800,
			viewportHeight: 600,
		});

		expect(position.placement).toBe("top");
		// Trigger top (540) minus gap (8) → bottom edge at 532 = 600 - 68.
		expect(position.bottom).toBe(68);
		expect(position.top).toBeUndefined();
		expect(position.maxHeight).toBe(180);
		expect(position.scrolls).toBe(false);
	});

	it("picks the side with more room and caps height when neither side fits", () => {
		// Below: 400 - 232 - 8 - 8 = 152; above: 200 - 8 - 8 = 184 → top.
		const topPosition = computeFloatingPosition({
			trigger: rect(200, 40),
			menuHeight: 300,
			menuWidth: 160,
			viewportWidth: 800,
			viewportHeight: 400,
		});
		expect(topPosition.placement).toBe("top");
		expect(topPosition.maxHeight).toBe(184);
		expect(topPosition.bottom).toBe(208);
		expect(topPosition.scrolls).toBe(true);

		// Below: 172; above: 164 → bottom, capped to 172.
		const bottomPosition = computeFloatingPosition({
			trigger: rect(180, 40),
			menuHeight: 300,
			menuWidth: 160,
			viewportWidth: 800,
			viewportHeight: 400,
		});
		expect(bottomPosition.placement).toBe("bottom");
		expect(bottomPosition.top).toBe(220);
		expect(bottomPosition.maxHeight).toBe(172);
		expect(bottomPosition.scrolls).toBe(true);
	});

	it("keeps the menu height when there is extra space", () => {
		const position = computeFloatingPosition({
			trigger: rect(100, 40),
			menuHeight: 80,
			menuWidth: 160,
			viewportWidth: 800,
			viewportHeight: 600,
		});
		expect(position.maxHeight).toBe(80);
		expect(position.scrolls).toBe(false);
	});

	it("treats an exact fit as fitting below", () => {
		// spaceBelow = 600 - 132 - 8 - 8 = 452
		const position = computeFloatingPosition({
			trigger: rect(100, 40),
			menuHeight: 452,
			menuWidth: 160,
			viewportWidth: 800,
			viewportHeight: 600,
		});
		expect(position.placement).toBe("bottom");
		expect(position.maxHeight).toBe(452);
		expect(position.scrolls).toBe(false);
	});

	it("flags scrolling only when the menu is taller than the available side", () => {
		const fits = computeFloatingPosition({
			trigger: rect(100, 40),
			menuHeight: 200,
			menuWidth: 160,
			viewportWidth: 800,
			viewportHeight: 600,
		});
		expect(fits.scrolls).toBe(false);

		// Available below = 600 - 132 - 16 = 452; overflow by 1px forces scroll.
		const scrolls = computeFloatingPosition({
			trigger: rect(100, 40),
			menuHeight: 453,
			menuWidth: 160,
			viewportWidth: 800,
			viewportHeight: 600,
		});
		expect(scrolls.placement).toBe("bottom");
		expect(scrolls.maxHeight).toBe(452);
		expect(scrolls.scrolls).toBe(true);
	});

	it("clamps start-aligned menus inside the right viewport margin", () => {
		const position = computeFloatingPosition({
			trigger: rect(100, 700, 100),
			menuHeight: 200,
			menuWidth: 200,
			viewportWidth: 800,
			viewportHeight: 600,
			align: "start",
		});
		// 800 - margin(8) - width(200) = 592
		expect(position.left).toBe(592);
		expect(position.left + position.width).toBe(792);
	});

	it("right-aligns end menus and clamps inside both viewport margins", () => {
		const rightAligned = computeFloatingPosition({
			trigger: rect(100, 600, 120),
			menuHeight: 200,
			menuWidth: 200,
			viewportWidth: 800,
			viewportHeight: 600,
			align: "end",
		});
		expect(rightAligned.left).toBe(520);
		expect(rightAligned.left + rightAligned.width).toBe(720);

		const clampedLeft = computeFloatingPosition({
			trigger: rect(100, 20, 100),
			menuHeight: 200,
			menuWidth: 200,
			viewportWidth: 800,
			viewportHeight: 600,
			align: "end",
		});
		expect(clampedLeft.left).toBe(8);
	});

	it("caps width and keeps margins on narrow viewports", () => {
		const position = computeFloatingPosition({
			trigger: rect(100, 100, 100),
			menuHeight: 200,
			menuWidth: 500,
			viewportWidth: 360,
			viewportHeight: 600,
		});
		expect(position.width).toBe(344);
		expect(position.maxWidth).toBe(344);
		expect(position.left).toBe(8);
	});

	it("caps tall menus without letting their natural height shrink or lose scrolling", () => {
		// Natural content (e.g. 166 currencies) is far taller than the cap,
		// even when the viewport has plenty of room on the chosen side.
		const capped = computeFloatingPosition({
			trigger: rect(100, 40),
			menuHeight: 6000,
			menuWidth: 256,
			viewportWidth: 800,
			viewportHeight: 900,
			maxHeightCap: 320,
		});
		expect(capped.placement).toBe("bottom");
		expect(capped.maxHeight).toBe(320);
		expect(capped.scrolls).toBe(true);

		// Short lists still fit naturally without scrolling.
		const short = computeFloatingPosition({
			trigger: rect(100, 40),
			menuHeight: 72,
			menuWidth: 180,
			viewportWidth: 800,
			viewportHeight: 900,
			maxHeightCap: 240,
		});
		expect(short.placement).toBe("bottom");
		expect(short.maxHeight).toBe(72);
		expect(short.scrolls).toBe(false);
	});

	it("respects custom gap and margin values", () => {
		const position = computeFloatingPosition({
			trigger: rect(500, 40, 100),
			menuHeight: 100,
			menuWidth: 160,
			viewportWidth: 800,
			viewportHeight: 600,
			gap: 12,
			margin: 16,
		});
		// Below: 600 - 532 - 12 - 16 = 40; above: 500 - 12 - 16 = 472 → top.
		expect(position.placement).toBe("top");
		expect(position.bottom).toBe(112);
		expect(position.maxWidth).toBe(768);
		expect(position.left).toBe(40);
	});
});
