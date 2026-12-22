import { describe, expect, it } from "vitest";
import { summarizeOutbox } from "@/utils/outbox";

describe("summarizeOutbox", () => {
	it("counts pending ops per area for the active user and finds the oldest", () => {
		const summary = summarizeOutbox(
			{
				tasks: [
					{ userId: "u1", timestamp: 1000 },
					{ userId: "u1", timestamp: 3000 },
					{ userId: "u2", timestamp: 50 },
				],
				finance: [{ userId: "u1", timestamp: 500 }],
				cities: [
					{ userId: "u1", timestamp: 2000 },
					{ userId: "u2", timestamp: 10 },
				],
			},
			"u1"
		);
		expect(summary).toEqual({
			total: 4,
			tasks: 2,
			finance: 1,
			cities: 1,
			oldestTimestamp: 500,
		});
	});

	it("returns an empty summary when queues are empty or user has no ops", () => {
		expect(
			summarizeOutbox({ tasks: [], finance: [], cities: [] }, "u1")
		).toEqual({
			total: 0,
			tasks: 0,
			finance: 0,
			cities: 0,
			oldestTimestamp: null,
		});
		expect(
			summarizeOutbox(
				{ tasks: [{ userId: "u2", timestamp: 1 }], finance: [], cities: [] },
				"u1"
			).total
		).toBe(0);
	});

	it("counts every operation when no user filter is supplied", () => {
		const summary = summarizeOutbox({
			tasks: [{ timestamp: 10 }],
			finance: [{ timestamp: 20 }],
			cities: [{ timestamp: 5 }],
		});
		expect(summary.total).toBe(3);
		expect(summary.oldestTimestamp).toBe(5);
	});
});
