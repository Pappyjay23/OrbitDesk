import type { Task } from "@/context/TaskManagerContext";
import { resolveTaskDeadline } from "./tasks";

const CRLF = "\r\n";
const ICS_MAX_OCTETS = 75;
const encoder = new TextEncoder();

/** Escape a text value for an iCalendar property (RFC 5545 §3.3.11). */
export const escapeIcsText = (value: string): string =>
	value
		.replace(/\\/g, "\\\\")
		.replace(/\r\n|\r|\n/g, "\\n")
		.replace(/,/g, "\\,")
		.replace(/;/g, "\\;");

/** Fold a content line at 75 UTF-8 octets with a leading space continuation. */
export const foldIcsLine = (line: string): string => {
	if (encoder.encode(line).length <= ICS_MAX_OCTETS) return line;

	const chunks: string[] = [];
	let current = "";
	let bytes = 0;
	let limit = ICS_MAX_OCTETS;

	for (const char of line) {
		const size = encoder.encode(char).length;
		if (bytes + size > limit && current.length > 0) {
			chunks.push(current);
			current = char;
			bytes = size;
			limit = ICS_MAX_OCTETS - 1; // continuation lines start with a space
		} else {
			current += char;
			bytes += size;
		}
	}
	if (current.length > 0) chunks.push(current);
	return chunks.join(`${CRLF} `);
};

/** Format a Date (or ISO string) as a UTC iCalendar timestamp. */
export const formatIcsUtc = (date: Date | string): string => {
	const value = typeof date === "string" ? new Date(date) : date;
	if (Number.isNaN(value.getTime())) {
		throw new Error("Invalid iCalendar date");
	}
	return value
		.toISOString()
		.replace(/[-:]/g, "")
		.replace(/\.\d{3}Z$/, "Z");
};

export const buildIcsFilename = (base: string): string => {
	const slug = base
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9._-]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 60);
	return `${slug || "orbitdesk-tasks"}.ics`;
};

const sanitizeUid = (id: string): string =>
	id.replace(/[^A-Za-z0-9._@-]/g, "-") || "task";

const PRIORITY_MAP: Record<Task["priority"], number> = {
	High: 1,
	Medium: 5,
	Low: 9,
};

const EVENT_DURATION_MS = 30 * 60 * 1000;

const buildEventLines = (task: Task, stamp: Date): string[] | null => {
	const resolved = resolveTaskDeadline(task);
	if (!resolved.dueAt) return null;

	const start = new Date(resolved.dueAt);
	if (Number.isNaN(start.getTime())) return null;
	const end = new Date(start.getTime() + EVENT_DURATION_MS);

	const descriptionParts: string[] = [];
	if (task.description?.trim()) descriptionParts.push(task.description.trim());
	descriptionParts.push(
		`Priority: ${task.priority}`,
		`Category: ${task.category}`,
		`Deadline zone: ${resolved.dueTimezone}`
	);

	const lines = [
		"BEGIN:VEVENT",
		`UID:${sanitizeUid(task.id)}@orbitdesk.app`,
		`DTSTAMP:${formatIcsUtc(stamp)}`,
		`DTSTART:${formatIcsUtc(start)}`,
		`DTEND:${formatIcsUtc(end)}`,
		`SUMMARY:${escapeIcsText(task.title)}`,
		`DESCRIPTION:${escapeIcsText(descriptionParts.join("\n"))}`,
		`CATEGORIES:${escapeIcsText(task.category)}`,
		`PRIORITY:${PRIORITY_MAP[task.priority] ?? 5}`,
		`STATUS:${task.isCompleted ? "COMPLETED" : "CONFIRMED"}`,
	];

	if (task.hasReminder) {
		lines.push(
			"BEGIN:VALARM",
			"ACTION:DISPLAY",
			"TRIGGER:-PT15M",
			`DESCRIPTION:${escapeIcsText(task.title)}`,
			"END:VALARM"
		);
	}
	lines.push("END:VEVENT");
	return lines.map(foldIcsLine);
};

/**
 * Build an RFC 5545 calendar for one task, using the exact UTC instant so
 * every calendar app renders it in the user's local time.
 */
export const buildTaskCalendar = (
	task: Task,
	now: Date = new Date()
): string | null => {
	const eventLines = buildEventLines(task, now);
	if (!eventLines) return null;

	return [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//OrbitDesk//Task Manager//EN",
		"CALSCALE:GREGORIAN",
		"METHOD:PUBLISH",
		...eventLines,
		"END:VCALENDAR",
	]
		.map(foldIcsLine)
		.join(CRLF) + CRLF;
};

/** Build one calendar containing every task that has a valid deadline. */
export const buildTasksCalendar = (
	tasks: Task[],
	now: Date = new Date()
): string | null => {
	const events = tasks.flatMap((task) => buildEventLines(task, now) ?? []);
	if (events.length === 0) return null;

	return [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//OrbitDesk//Task Manager//EN",
		"CALSCALE:GREGORIAN",
		"METHOD:PUBLISH",
		"X-WR-CALNAME:OrbitDesk Tasks",
		...events,
		"END:VCALENDAR",
	]
		.map(foldIcsLine)
		.join(CRLF) + CRLF;
};

/** Trigger a browser download for an .ics payload. */
export const downloadIcs = (filename: string, content: string): void => {
	if (typeof document === "undefined") return;
	const blob = new Blob([content], {
		type: "text/calendar;charset=utf-8",
	});
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.style.display = "none";
	document.body.appendChild(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
};
