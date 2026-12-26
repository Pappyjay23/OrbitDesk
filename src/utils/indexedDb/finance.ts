import type { TransactionType } from "@/context/FinanceContext";
import { normalizeTransactionCurrency } from "@/utils/currency";
import { notifyOutboxChanged } from "@/utils/outboxEvents";
import { openDB } from "idb";

type TransactionSyncAction = "create" | "update" | "delete";

export type TransactionSyncOperation = {
	/** Auto-incrementing key (assigned by IndexedDB) */
	opId?: number;
	/** Outbox entries are scoped to the user who created them */
	userId: string;
	transactionId: string;
	type: TransactionSyncAction;
	table: "transactions";
	payload: TransactionType | { id: string };
	timestamp: number;
};

// Database name and stores
const DB_NAME = "financeDB";
const DB_VERSION = 2;
const TRANSACTIONS_STORE = "transactions";
const LEGACY_SYNC_STORE = "transactionSyncQueue";
const TRANSACTION_OUTBOX_STORE = "transactionOutbox";

// Initialize IndexedDB
const initDB = async () => {
	return openDB(DB_NAME, DB_VERSION, {
		upgrade(db, oldVersion) {
			if (!db.objectStoreNames.contains(TRANSACTIONS_STORE)) {
				db.createObjectStore(TRANSACTIONS_STORE, { keyPath: "id" });
			}
			// Kept so existing databases keep opening; new outbox replaces its use
			if (!db.objectStoreNames.contains(LEGACY_SYNC_STORE)) {
				db.createObjectStore(LEGACY_SYNC_STORE, { keyPath: "id" });
			}
			if (
				oldVersion < 2 &&
				!db.objectStoreNames.contains(TRANSACTION_OUTBOX_STORE)
			) {
				db.createObjectStore(TRANSACTION_OUTBOX_STORE, {
					keyPath: "opId",
					autoIncrement: true,
				});
			}
		},
	});
};

let dbReadyPromise: Promise<void> | null = null;

/**
 * Ensures IndexedDB is initialized and ready before any operation runs.
 */
export const ensureDBReady = async () => {
	if (!dbReadyPromise) {
		dbReadyPromise = (async () => {
			await initDB();
		})();
	}
	return dbReadyPromise;
};

export const getTransactionsFromIndexedDB = async (): Promise<
	TransactionType[]
> => {
	await ensureDBReady();
	const db = await initDB();
	const rows =
		((await db.getAll(TRANSACTIONS_STORE)) as TransactionType[]) || [];
	return rows.map((transaction) => ({
		...transaction,
		currency: normalizeTransactionCurrency(transaction.currency),
	}));
};

export const saveTransactionToIndexedDB = async (
	transaction: TransactionType
) => {
	await ensureDBReady();
	const db = await initDB();
	await db.put(TRANSACTIONS_STORE, {
		...transaction,
		currency: normalizeTransactionCurrency(transaction.currency),
	});
};

// Replace the local cache with the authoritative server list (even if empty).
export const saveTransactionsToIndexedDB = async (
	transactions: TransactionType[]
) => {
	await ensureDBReady();
	const db = await initDB();
	const tx = db.transaction(TRANSACTIONS_STORE, "readwrite");
	const store = tx.objectStore(TRANSACTIONS_STORE);

	await store.clear();
	for (const transaction of transactions) {
		store.put({
			...transaction,
			currency: normalizeTransactionCurrency(transaction.currency),
		});
	}
	await tx.done;
};

export const updateTransactionInIndexedDB = async (
	transaction: TransactionType
) => {
	await ensureDBReady();
	const db = await initDB();
	await db.put(TRANSACTIONS_STORE, {
		...transaction,
		currency: normalizeTransactionCurrency(transaction.currency),
	});
};

export const deleteTransactionFromIndexedDB = async (
	transactionId: string
) => {
	await ensureDBReady();
	const db = await initDB();
	await db.delete(TRANSACTIONS_STORE, transactionId);
};

// Ordered outbox: one row per operation, auto-increment key preserves order.
export const addToTransactionSyncQueue = async (
	operation: Omit<TransactionSyncOperation, "opId">
): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	await db.add(TRANSACTION_OUTBOX_STORE, operation);
	notifyOutboxChanged();
};

export const getTransactionSyncQueue = async (): Promise<
	TransactionSyncOperation[]
> => {
	await ensureDBReady();
	const db = await initDB();
	return db.getAll(TRANSACTION_OUTBOX_STORE);
};

export const removeFromSyncQueue = async (opId: number): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	await db.delete(TRANSACTION_OUTBOX_STORE, opId);
	notifyOutboxChanged();
};

/** Drop cached transactions and queued operations for a user (demo cleanup). */
export const clearTransactionsLocalData = async (
	userId: string
): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	const tx = db.transaction(
		[TRANSACTIONS_STORE, TRANSACTION_OUTBOX_STORE, LEGACY_SYNC_STORE],
		"readwrite"
	);
	await tx.objectStore(TRANSACTIONS_STORE).clear();
	const outbox = tx.objectStore(TRANSACTION_OUTBOX_STORE);
	const operations = (await outbox.getAll()) as TransactionSyncOperation[];
	for (const operation of operations) {
		if (
			operation.userId === userId &&
			typeof operation.opId === "number"
		) {
			await outbox.delete(operation.opId);
		}
	}
	await tx.objectStore(LEGACY_SYNC_STORE).clear();
	await tx.done;
	notifyOutboxChanged();
};
