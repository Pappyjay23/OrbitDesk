import type { ClockCity } from "@/context/WorldClockContext";
import { getLegacyCityId } from "@/utils/cityPlaces";
import { notifyOutboxChanged } from "@/utils/outboxEvents";
import { openDB, unwrap } from "idb";

export type CitySyncOperation = {
	/** Auto-incrementing key (assigned by IndexedDB) */
	opId?: number;
	/** Outbox entries are scoped to the user who created them */
	userId: string;
	/** Server UUID for identity-based sync; absent on legacy queued ops */
	cityId?: string;
	timezone: string;
	type: "delete" | "pin";
	table: "cities";
	payload: { pinned?: boolean };
	timestamp: number;
};

// Database name and stores
const DB_NAME = "worldClockDB";
const DB_VERSION = 3;
const CITIES_STORE = "cities";
const LEGACY_DELETE_SYNC_STORE = "deleteSyncQueue";
const CITY_OUTBOX_STORE = "cityOutbox";

// Initialize IndexedDB
const initDB = async () => {
	return openDB(DB_NAME, DB_VERSION, {
		upgrade(db, oldVersion, _newVersion, transaction) {
			if (!db.objectStoreNames.contains(CITIES_STORE)) {
				db.createObjectStore(CITIES_STORE, { keyPath: "id" });
			} else if (oldVersion > 0 && oldVersion < 3) {
				// v2 keyed saved cities by timezone, which makes two places in
				// the same zone overwrite each other. Re-key by id and keep the
				// cached rows until the next online fetch replaces them with
				// their real server UUIDs.
				const legacyStore = unwrap(transaction).objectStore(
					CITIES_STORE
				);
				const migration = legacyStore.getAll();
				migration.onsuccess = () => {
					const legacyRows = (migration.result ?? []) as Array<
						Partial<ClockCity> & { timezone?: string }
					>;
					db.deleteObjectStore(CITIES_STORE);
					const store = db.createObjectStore(CITIES_STORE, {
						keyPath: "id",
					});
					for (const row of legacyRows) {
						if (!row?.timezone) continue;
						const id = row.id || getLegacyCityId(row.timezone);
						store.put({
							...row,
							id,
							active: false,
						});
					}
				};
			}
			// Kept so existing databases keep opening; the ordered cityOutbox
			// replaces the legacy timestamp-keyed deleteSyncQueue.
			if (!db.objectStoreNames.contains(LEGACY_DELETE_SYNC_STORE)) {
				db.createObjectStore(LEGACY_DELETE_SYNC_STORE, {
					keyPath: "timestamp",
				});
			}
			if (!db.objectStoreNames.contains(CITY_OUTBOX_STORE)) {
				db.createObjectStore(CITY_OUTBOX_STORE, {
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

// Save a city
export const saveCityToIndexedDB = async (city: ClockCity) => {
	await ensureDBReady();
	const db = await initDB();
	await db.put(CITIES_STORE, city);
};

// Replace all saved cities atomically (server list is authoritative)
export const saveCitiesToIndexedDB = async (cities: ClockCity[]) => {
	await ensureDBReady();
	const db = await initDB();
	const tx = db.transaction(CITIES_STORE, "readwrite");
	const store = tx.objectStore(CITIES_STORE);

	await store.clear();
	for (const city of cities) {
		store.put(city);
	}

	await tx.done;
};

// Get all saved cities
export const getCitiesFromIndexedDB = async (): Promise<ClockCity[]> => {
	await ensureDBReady();
	const db = await initDB();
	return (await db.getAll(CITIES_STORE)) || [];
};

export const deleteCityFromIndexedDB = async (cityId: string) => {
	await ensureDBReady();
	const db = await initDB();
	await db.delete(CITIES_STORE, cityId);
};

// Ordered city outbox: one row per operation, auto-increment key preserves order.
export const addToCityOutbox = async (
	operation: Omit<CitySyncOperation, "opId">
): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	await db.add(CITY_OUTBOX_STORE, operation);
	notifyOutboxChanged();
};

export const getCitySyncQueue = async (): Promise<CitySyncOperation[]> => {
	await ensureDBReady();
	const db = await initDB();
	return db.getAll(CITY_OUTBOX_STORE);
};

export const removeFromCityOutbox = async (opId: number): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	await db.delete(CITY_OUTBOX_STORE, opId);
	notifyOutboxChanged();
};

/** Drop cached cities and queued operations for a user (demo cleanup). */
export const clearCitiesLocalData = async (userId: string): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	const tx = db.transaction(
		[CITIES_STORE, CITY_OUTBOX_STORE, LEGACY_DELETE_SYNC_STORE],
		"readwrite"
	);
	await tx.objectStore(CITIES_STORE).clear();
	const outbox = tx.objectStore(CITY_OUTBOX_STORE);
	const operations = (await outbox.getAll()) as CitySyncOperation[];
	for (const operation of operations) {
		if (
			operation.userId === userId &&
			typeof operation.opId === "number"
		) {
			await outbox.delete(operation.opId);
		}
	}
	await tx.objectStore(LEGACY_DELETE_SYNC_STORE).clear();
	await tx.done;
	notifyOutboxChanged();
};
