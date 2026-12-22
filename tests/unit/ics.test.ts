import { describe, expect, it } from "vitest";
import {
	buildIcsFilename,
	buildTaskCalendar,
	buildTasksCalendar,
	escapeIcsText,
	foldIcsLine,
	formatIcsUtc,
} from "@/utils/ics";
import type { Task } from "@/context/TaskManagerContext";

const baseTask: Task = {
	id: "task-1",
	title: "Design review, with client; Q1",
	description: "Walk through\nnew concepts",
	date: "22nd December 2026",
	time: "03:00 PM",
	dueAt: "2026-12-22T14:00:00.000Z",
	dueTimezone: "Africa/Lagos",
	priority: "High",
	category: "Work",
	client: "Northwind",
	projectName: "Orbit redesign",
	isCompleted: false,
	hasReminder: true,
};

const now = new Date("2026-12-22T09:00:00.000Z");

describe("iCalendar helpers", () => {
	it("escapes text, folds long lines and formats UTC timestamps", () => {
		expect(escapeIcsText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
		expect(formatIcsUtc("2026-12-22T14:00:00.000Z")).toBe("20261222T140000Z");
		expect(formatIcsUtc(now)).toBe("20261222T090000Z");
		expect(() => formatIcsUtc("not-a-date")).toThrow();

		const folded = foldIcsLine(`DESCRIPTION:${"a".repeat(120)}`);
		const parts = folded.split("\r\n");
		expect(parts.length).toBeGreaterThan(1);
		expect(parts[0].length).toBeLessThanOrEqual(75);
		expect(parts.slice(1).every((part) => part.startsWith(" "))).toBe(true);
		expect(
			parts.map((part, index) => (index === 0 ? part : part.slice(1))).join("")
		).toBe(`DESCRIPTION:${"a".repeat(120)}`);
	});

	it("builds a single-task VEVENT in UTC with alarm and escape rules", () => {
		const ics = buildTaskCalendar(baseTask, now);
		expect(ics).toBeTruthy();
		expect(ics).toContain("BEGIN:VCALENDAR\r\n");
		expect(ics).toContain("VERSION:2.0\r\n");
		expect(ics).toContain("BEGIN:VEVENT\r\n");
		expect(ics).toContain("UID:task-1@orbitdesk.app\r\n");
		expect(ics).toContain("DTSTAMP:20261222T090000Z\r\n");
		expect(ics).toContain("DTSTART:20261222T140000Z\r\n");
		expect(ics).toContain("DTEND:20261222T143000Z\r\n");
		expect(ics).toContain(
			"SUMMARY:Design review\\, with client\\; Q1\r\n"
		);
		expect(ics).toContain("Walk through\\nnew concepts");
		expect(ics).toContain("CATEGORIES:Work\r\n");
		expect(ics).toContain("PRIORITY:1\r\n");
		expect(ics).toContain("STATUS:CONFIRMED\r\n");
		expect(ics).toContain("BEGIN:VALARM\r\n");
		expect(ics).toContain("TRIGGER:-PT15M\r\n");
		expect(ics).toContain("END:VCALENDAR\r\n");
	});

	it("falls back to legacy wall time and marks completed events", () => {
		const legacy: Task = {
			...baseTask,
			id: "legacy task",
			dueAt: undefined,
			date: "22nd December 2026",
			time: "03:00 PM",
			dueTimezone: "Europe/London",
			priority: "Low",
			isCompleted: true,
			hasReminder: false,
		};
		const ics = buildTaskCalendar(legacy, now);
		expect(ics).toContain("UID:legacy-task@orbitdesk.app");
		// London in December is UTC+0, so 15:00 local = 15:00Z.
		expect(ics).toContain("DTSTART:20261222T150000Z");
		expect(ics).toContain("PRIORITY:9");
		expect(ics).toContain("STATUS:COMPLETED");
		expect(ics).not.toContain("BEGIN:VALARM");
	});

	it("builds multi-event calendars, skips undated tasks and handles empty input", () => {
		const undated: Task = {
			...baseTask,
			id: "no-date",
			dueAt: undefined,
			date: "",
			time: "",
		};
		const ics = buildTasksCalendar([baseTask, undated], now);
		expect(ics).toContain("X-WR-CALNAME:OrbitDesk Tasks");
		expect((ics?.match(/BEGIN:VEVENT/g) ?? []).length).toBe(1);
		expect(buildTasksCalendar([undated], now)).toBeNull();
		expect(buildTasksCalendar([], now)).toBeNull();
	});

	it("makes safe filenames", () => {
		expect(buildIcsFilename("Design review, with client!")).toBe(
			"design-review-with-client.ics"
		);
		expect(buildIcsFilename("   ")).toBe("orbitdesk-tasks.ics");
	});
});
