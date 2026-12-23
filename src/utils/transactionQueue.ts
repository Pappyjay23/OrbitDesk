/** Normalize a runtime transaction id; rejects missing, blank or non-string values. */
export const normalizeTransactionId = (value: unknown): string | null => {
	if (typeof value !== "string") return null;
	const id = value.trim();
	return id.length > 0 ? id : null;
};

export type QueuedTransactionIdentity = {
	transactionId?: unknown;
	type?: unknown;
	payload?: unknown;
};

/**
 * Resolve the authoritative id for a queued transaction operation, returning
 * null for malformed legacy entries that must be dropped instead of synced.
 * Deletes may fall back to the operation's transactionId; create/update rows
 * require the payload record's own id.
 */
export const getQueuedTransactionId = (
	op: QueuedTransactionIdentity
): string | null => {
	const payloadId =
		op.payload && typeof op.payload === "object"
			? normalizeTransactionId((op.payload as { id?: unknown }).id)
			: null;
	const operationId = normalizeTransactionId(op.transactionId);

	if (op.type === "delete") {
		return payloadId ?? operationId;
	}
	return payloadId;
};
