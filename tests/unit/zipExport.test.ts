import { describe, expect, it } from "vitest";
import { crc32, createZip } from "@/utils/zip";
import { buildOrbitDeskExport } from "@/utils/dataExport";
import type { Task } from "@/context/TaskManagerContext";

const textEncoder = new TextEncoder();
const decoder = new TextDecoder();

type ParsedEntry = { name: string; content: string; crc: number };

/** Minimal local-header reader used only to validate our own writer. */
const readZipEntries = (bytes: Uint8Array): ParsedEntry[] => {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const entries: ParsedEntry[] = [];
	let offset = 0;
	while (
		offset + 30 <= bytes.length &&
		view.getUint32(offset, true) === 0x04034b50
	) {
		const method = view.getUint16(offset + 8, true);
		const crc = view.getUint32(offset + 14, true);
		const size = view.getUint32(offset + 18, true);
		const nameLength = view.getUint16(offset + 26, true);
		const extraLength = view.getUint16(offset + 28, true);
		expect(method).toBe(0);
		const name = decoder.decode(
			bytes.subarray(offset + 30, offset + 30 + nameLength)
		);
		const contentStart = offset + 30 + nameLength + extraLength;
		const content = bytes.subarray(contentStart, contentStart + size);
		expect(crc32(content)).toBe(crc);
		entries.push({ name, content: decoder.decode(content), crc });
		offset = contentStart + size;
	}
	return entries;
};

describe("createZip", () => {
	it("computes standard CRC-32 values", () => {
		expect(crc32(textEncoder.encode("hello"))).toBe(0x3610a686);
		expect(crc32(new Uint8Array())).toBe(0);
	});

	it("writes a valid STORE archive with local headers, central directory and EOCD", () => {
		const date = new Date("2026-12-22T12:00:00");
		const bytes = createZip(
			[
				{ name: "hello.txt", content: "hello world" },
				{ name: "/data/notes.txt", content: "second file" },
			],
			{ date }
		);
		expect(Array.from(bytes.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
		const entries = readZipEntries(bytes);
		expect(entries.map((entry) => entry.name)).toEqual([
			"hello.txt",
			"data/notes.txt",
		]);
		expect(entries.map((entry) => entry.content)).toEqual([
			"hello world",
			"second file",
		]);

		const view = new DataView(bytes.buffer);
		expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50);
		expect(view.getUint16(bytes.length - 12, true)).toBe(2); // total entries
	});

	it("handles UTF-8 names/content and empty archives", () => {
		const bytes = createZip([
			{ name: "café.txt", content: "₦42,000 — ünïcode" },
		]);
		const entries = readZipEntries(bytes);
		expect(entries[0].name).toBe("café.txt");
		expect(entries[0].content).toBe("₦42,000 — ünïcode");

		const empty = createZip([]);
		expect(Array.from(empty.subarray(0, 4))).toEqual([0x50, 0x4b, 0x05, 0x06]);
		expect(empty.length).toBe(22);
	});
});

describe("buildOrbitDeskExport", () => {
	const task: Task = {
		id: "task-1",
		title: "Design review",
		description: "Walk through concepts",
		date: "22nd December 2026",
		time: "2:00 PM",
		dueAt: "2026-12-22T19:00:00.000Z",
		dueTimezone: "America/New_York",
		priority: "High",
		category: "Work",
		isCompleted: false,
		hasReminder: true,
	};

	it("bundles profile, preferences, tasks, transactions, cities and .ics", () => {
		const exported = buildOrbitDeskExport({
			profile: { id: "u1", email: "demo@orbitdesk.app", fullName: "Demo User" },
			tasks: [task],
			transactions: [
				{
					id: "tx-1",
					transactionType: "income",
					category: "salary",
					description: "Salary",
					amount: 1000,
					currency: "USD",
					date: "22nd December 2026",
					time: "09:00 AM",
				},
			],
			cities: [
				{
					city: "London",
					timezone: "Europe/London",
					active: false,
					pinned: true,
				},
			],
			preferences: {
				theme: "dark",
				viewerTimeZone: "Africa/Lagos",
				displayCurrency: "USD",
			},
			now: new Date("2026-12-22T16:45:00.000Z"),
		});

		expect(exported.filename).toBe("orbitdesk-export-2026-12-22.zip");
		expect(exported.files.map((file) => file.name)).toEqual([
			"README.txt",
			"profile.json",
			"preferences.json",
			"tasks.json",
			"transactions.json",
			"cities.json",
			"tasks.ics",
		]);

		const entries = readZipEntries(exported.bytes);
		const byName = new Map(entries.map((entry) => [entry.name, entry.content]));
		expect(JSON.parse(byName.get("profile.json")!).email).toBe(
			"demo@orbitdesk.app"
		);
		expect(JSON.parse(byName.get("tasks.json")!)[0].dueTimezone).toBe(
			"America/New_York"
		);
		expect(
			JSON.parse(byName.get("transactions.json")!)[0].currency
		).toBe("USD");
		expect(JSON.parse(byName.get("cities.json")!)[0].pinned).toBe(true);
		expect(JSON.parse(byName.get("preferences.json")!).viewerTimeZone).toBe(
			"Africa/Lagos"
		);
		expect(byName.get("tasks.ics")).toContain("DTSTART:20261222T190000Z");
		expect(byName.get("README.txt")).toContain("OrbitDesk data export");
	});

	it("omits tasks.ics when there are no dated tasks", () => {
		const exported = buildOrbitDeskExport({
			profile: {},
			tasks: [],
			transactions: [],
			cities: [],
			preferences: {
				theme: "light",
				viewerTimeZone: "UTC",
				displayCurrency: "USD",
			},
			now: new Date("2026-12-22T16:45:00.000Z"),
		});
		expect(exported.files.some((file) => file.name === "tasks.ics")).toBe(false);
		expect(exported.files).toHaveLength(6);
	});
});
