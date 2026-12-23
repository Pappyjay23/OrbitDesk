import { describe, expect, it } from "vitest";
import {
	getQueuedTransactionId,
	normalizeTransactionId,
} from "@/utils/transactionQueue";

describe("transaction queue identity", () => {
	it("normalizes only non-empty string ids", () => {
		expect(normalizeTransactionId("  tx-123 ")).toBe("tx-123");
		expect(normalizeTransactionId("")).toBeNull();
		expect(normalizeTransactionId("   ")).toBeNull();
		expect(normalizeTransactionId(undefined)).toBeNull();
		expect(normalizeTransactionId(null)).toBeNull();
		expect(normalizeTransactionId(42)).toBeNull();
	});

	it("resolves queued create, update and delete ids", () => {
		const transaction = { id: "tx-1" };
		expect(
			getQueuedTransactionId({
				transactionId: "tx-1",
				type: "create",
				payload: transaction,
			})
		).toBe("tx-1");
		expect(
			getQueuedTransactionId({
				transactionId: "tx-1",
				type: "update",
				payload: transaction,
			})
		).toBe("tx-1");
		expect(
			getQueuedTransactionId({
				transactionId: "tx-1",
				type: "delete",
				payload: { id: "tx-1" },
			})
		).toBe("tx-1");
	});

	it("falls back to transactionId for delete ops and rejects malformed ops", () => {
		expect(
			getQueuedTransactionId({
				transactionId: "tx-legacy",
				type: "delete",
				payload: {},
			})
		).toBe("tx-legacy");
		expect(
			getQueuedTransactionId({
				transactionId: undefined,
				type: "delete",
				payload: { id: undefined },
			})
		).toBeNull();
		expect(
			getQueuedTransactionId({
				transactionId: "tx-1",
				type: "update",
				payload: { id: "" },
			})
		).toBeNull();
		expect(
			getQueuedTransactionId({
				transactionId: "tx-1",
				type: "create",
				payload: null,
			})
		).toBeNull();
	});
});
