import type { ClockCity } from "@/context/WorldClockContext";
import { openDB } from "idb";

type CitySyncPayload = {
	timezone: string;
	user_id: string;
	pinned?: boolean;
};

type CitySyncOperation = {
	type: "delete" | "pin";
	table: "cities";
	payload: CitySyncPayload;
	timestamp: number;
};

// Database name and stores
const DB_NAME = "worldClockDB";
const DB_VERSION = 1;
const CITIES_STORE = "cities";
const DELETE_SYNC_STORE = "deleteSyncQueue";

// Initialize IndexedDB
const initDB = async () => {
	return openDB(DB_NAME, DB_VERSION, {
		upgrade(db) {
			if (!db.objectStoreNames.contains(CITIES_STORE)) {
				db.createObjectStore(CITIES_STORE, { keyPath: "timezone" });
			}
			if (!db.objectStoreNames.contains(DELETE_SYNC_STORE)) {
				db.createObjectStore(DELETE_SYNC_STORE, { keyPath: "timestamp" });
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

export const deleteCityFromIndexedDB = async (timezone: string) => {
	await ensureDBReady();
	const db = await initDB();
	await db.delete(CITIES_STORE, timezone);
};

export const addToDeleteSyncQueue = async (
	operation: CitySyncOperation
): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	await db.put(DELETE_SYNC_STORE, operation);
};

export const getDeleteSyncQueue = async (): Promise<CitySyncOperation[]> => {
	await ensureDBReady();
	const db = await initDB();
	return db.getAll(DELETE_SYNC_STORE);
};

export const removeFromDeleteSyncQueue = async (
	timestamp: number
): Promise<void> => {
	await ensureDBReady();
	const db = await initDB();
	await db.delete(DELETE_SYNC_STORE, timestamp);
};
