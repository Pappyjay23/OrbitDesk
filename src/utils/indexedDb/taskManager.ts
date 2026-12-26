import type { Task } from "@/context/TaskManagerContext";
import { notifyOutboxChanged } from "@/utils/outboxEvents";
import { openDB } from "idb";

type TaskSyncAction = "create" | "update" | "delete";

export type TaskSyncOperation = {
	/** Auto-incrementing key (assigned by IndexedDB) */
	opId?: number;
	/** Outbox entries are scoped to the user who created them */
	userId: string;
	taskId: string;
	type: TaskSyncAction;
	table: "tasks";
	payload: Task | { id: string };
	timestamp: number;
};

// Database name and stores
const DB_NAME = "taskManagerDB";
const DB_VERSION = 2;
const TASKS_STORE = "tasks";
const LEGACY_SYNC_STORE = "taskSyncQueue";
const TASK_OUTBOX_STORE = "taskOutbox";

// Initialize IndexedDB
const initDB = async () => {
	return openDB(DB_NAME, DB_VERSION, {
		upgrade(db, oldVersion) {
			if (!db.objectStoreNames.contains(TASKS_STORE)) {
				db.createObjectStore(TASKS_STORE, { keyPath: "id" });
			}
			// Kept so existing databases keep opening; new outbox replaces its use
			if (!db.objectStoreNames.contains(LEGACY_SYNC_STORE)) {
				db.createObjectStore(LEGACY_SYNC_STORE, { keyPath: "id" });
			}
			if (
				oldVersion < 2 &&
				!db.objectStoreNames.contains(TASK_OUTBOX_STORE)
			) {
				db.createObjectStore(TASK_OUTBOX_STORE, {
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

export const getTasksFromIndexedDB = async (): Promise<Task[]> => {
	await ensureDBReady();
	const db = await initDB();
	return (await db.getAll(TASKS_STORE)) || [];
};

export const saveTaskToIndexedDB = async (task: Task) => {
	await ensureDBReady();
	const db = await initDB();
	await db.put(TASKS_STORE, task);
};

// Replace the local cache with the authoritative server list (even if empty).
export const saveTasksToIndexedDB = async (tasks: Task[]) => {
	await ensureDBReady();
	const db = await initDB();
	const tx = db.transaction(TASKS_STORE, "readwrite");
	const store = tx.objectStore(TASKS_STORE);

	await store.clear();
	for (const task of tasks) {
		store.put(task);
	}
	await tx.done;
};

export const updateTaskInIndexedDB = async (task: Task) => {
	await ensureDBReady();
	const db = await initDB();
	await db.put(TASKS_STORE, task);
};

export const deleteTaskFromIndexedDB = async (taskId: string) => {
	await ensureDBReady();
	const db = await initDB();
	await db.delete(TASKS_STORE, taskId);
};

// Ordered outbox: one row per operation, auto-increment key preserves order.
export const addToTaskSyncQueue = async (
	operation: Omit<TaskSyncOperation, "opId">
): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	await db.add(TASK_OUTBOX_STORE, operation);
	notifyOutboxChanged();
};

export const getTaskSyncQueue = async (): Promise<TaskSyncOperation[]> => {
	await ensureDBReady();
	const db = await initDB();
	return db.getAll(TASK_OUTBOX_STORE);
};

export const removeFromTaskSyncQueue = async (opId: number): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	await db.delete(TASK_OUTBOX_STORE, opId);
	notifyOutboxChanged();
};

/** Drop cached tasks and queued operations for a user (demo cleanup). */
export const clearTasksLocalData = async (userId: string): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	const tx = db.transaction(
		[TASKS_STORE, TASK_OUTBOX_STORE, LEGACY_SYNC_STORE],
		"readwrite"
	);
	await tx.objectStore(TASKS_STORE).clear();
	const outbox = tx.objectStore(TASK_OUTBOX_STORE);
	const operations = (await outbox.getAll()) as TaskSyncOperation[];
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
