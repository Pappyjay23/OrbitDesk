import { DEMO_USER_ID } from "@/utils/demo";
import { clearTransactionsLocalData } from "@/utils/indexedDb/finance";
import { clearTasksLocalData } from "@/utils/indexedDb/taskManager";
import { clearCitiesLocalData } from "@/utils/indexedDb/worldClock";
import { NOTIFICATION_PREFERENCES_STORAGE_KEY } from "@/utils/notificationPreferences";

/**
 * Discard demo-only browser data so a fresh demo entry cannot show cached rows
 * or replay stale outbox operations from a previous session on this browser.
 */
export const clearDemoLocalState = async (): Promise<void> => {
	try {
		localStorage.removeItem(NOTIFICATION_PREFERENCES_STORAGE_KEY);
	} catch (error) {
		console.warn("Failed to clear cached demo preferences:", error);
	}

	const results = await Promise.allSettled([
		clearTransactionsLocalData(DEMO_USER_ID),
		clearTasksLocalData(DEMO_USER_ID),
		clearCitiesLocalData(DEMO_USER_ID),
	]);
	for (const result of results) {
		if (result.status === "rejected") {
			console.warn("Failed to clear cached demo data:", result.reason);
		}
	}
};
