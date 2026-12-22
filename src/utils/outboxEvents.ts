export const OUTBOX_CHANGED_EVENT = "orbitdesk:outbox-changed";

/** Dispatch a window event whenever any IndexedDB outbox changes. */
export const notifyOutboxChanged = (): void => {
	if (typeof window === "undefined") return;
	window.dispatchEvent(new Event(OUTBOX_CHANGED_EVENT));
};

export const subscribeOutboxChanges = (listener: () => void): (() => void) => {
	if (typeof window === "undefined") return () => {};
	window.addEventListener(OUTBOX_CHANGED_EVENT, listener);
	return () => window.removeEventListener(OUTBOX_CHANGED_EVENT, listener);
};
