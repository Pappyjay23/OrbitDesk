import { getTransactionSyncQueue } from "./indexedDb/finance";
import { getTaskSyncQueue } from "./indexedDb/taskManager";
import { getCitySyncQueue } from "./indexedDb/worldClock";

export type OutboxSummary = {
	total: number;
	tasks: number;
	finance: number;
	cities: number;
	oldestTimestamp: number | null;
};

export const EMPTY_OUTBOX_SUMMARY: OutboxSummary = {
	total: 0,
	tasks: 0,
	finance: 0,
	cities: 0,
	oldestTimestamp: null,
};

type OutboxOp = { timestamp: number; userId?: string };

/** Pure aggregation used by the sync-status chip and unit tests. */
export const summarizeOutbox = (
	collections: {
		tasks: OutboxOp[];
		finance: OutboxOp[];
		cities: OutboxOp[];
	},
	userId?: string
): OutboxSummary => {
	const matches = (op: OutboxOp) => !userId || op.userId === userId;
	const tasks = collections.tasks.filter(matches).length;
	const finance = collections.finance.filter(matches).length;
	const cities = collections.cities.filter(matches).length;
	const all = [
		...collections.tasks.filter(matches),
		...collections.finance.filter(matches),
		...collections.cities.filter(matches),
	];
	const oldestTimestamp =
		all.length > 0 ? Math.min(...all.map((op) => op.timestamp)) : null;

	return {
		total: tasks + finance + cities,
		tasks,
		finance,
		cities,
		oldestTimestamp,
	};
};

const safeRead = async <T,>(read: () => Promise<T[]>): Promise<T[]> => {
	try {
		return await read();
	} catch (error) {
		console.error("Failed to read outbox:", error);
		return [];
	}
};

/** Read all three outboxes (tasks, finance, cities) for a user. */
export const getOutboxSummary = async (
	userId?: string
): Promise<OutboxSummary> => {
	if (!userId) return { ...EMPTY_OUTBOX_SUMMARY };
	const [tasks, finance, cities] = await Promise.all([
		safeRead(getTaskSyncQueue),
		safeRead(getTransactionSyncQueue),
		safeRead(getCitySyncQueue),
	]);
	return summarizeOutbox({ tasks, finance, cities }, userId);
};
