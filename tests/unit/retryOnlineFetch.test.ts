import { describe, expect, it } from "vitest";
import { retryOnlineFetch } from "@/utils/retryOnlineFetch";

describe("retryOnlineFetch", () => {
	it("retries once and returns the successful result", async () => {
		let calls = 0;
		const result = await retryOnlineFetch(
			async () => {
				calls += 1;
				if (calls === 1) throw new Error("temporary reconnect failure");
				return "fresh";
			},
			{ delayMs: 0, isOnline: () => true }
		);
		expect(result).toBe("fresh");
		expect(calls).toBe(2);
	});

	it("gives up after the configured retry count", async () => {
		let calls = 0;
		await expect(
			retryOnlineFetch(
				async () => {
					calls += 1;
					throw new Error("still down");
				},
				{ delayMs: 0, isOnline: () => true }
			)
		).rejects.toThrow("still down");
		expect(calls).toBe(2);
	});

	it("does not retry when the browser is offline", async () => {
		let calls = 0;
		await expect(
			retryOnlineFetch(
				async () => {
					calls += 1;
					throw new Error("offline");
				},
				{ delayMs: 0, isOnline: () => false }
			)
		).rejects.toThrow("offline");
		expect(calls).toBe(1);
	});

	it("stops if connectivity drops during the retry delay", async () => {
		let calls = 0;
		let onlineChecks = 0;
		await expect(
			retryOnlineFetch(
				async () => {
					calls += 1;
					throw new Error("lost again");
				},
				{
					delayMs: 0,
					isOnline: () => {
						onlineChecks += 1;
						return onlineChecks === 1;
					},
				}
			)
		).rejects.toThrow("lost again");
		expect(calls).toBe(1);
	});

	it("supports disabling retries", async () => {
		let calls = 0;
		await expect(
			retryOnlineFetch(
				async () => {
					calls += 1;
					throw new Error("no retry");
				},
				{ retries: 0, isOnline: () => true }
			)
		).rejects.toThrow("no retry");
		expect(calls).toBe(1);
	});
});
