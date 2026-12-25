type RetryOnlineFetchOptions = {
	/** Number of retries after the initial attempt. Defaults to 1. */
	retries?: number;
	/** Delay before retrying, in milliseconds. Defaults to 800ms. */
	delayMs?: number;
	/** Injectable online check for tests; defaults to navigator.onLine. */
	isOnline?: () => boolean;
};

const browserIsOnline = (): boolean =>
	typeof navigator === "undefined" || navigator.onLine !== false;

/**
 * Retry a server fetch once after a brief delay while the browser is online.
 * This absorbs transient reconnect/token-refresh failures before falling back
 * to cached data; if the browser goes offline we stop immediately.
 */
export const retryOnlineFetch = async <T>(
	request: () => Promise<T>,
	options: RetryOnlineFetchOptions = {}
): Promise<T> => {
	const retries = Math.max(0, options.retries ?? 1);
	const delayMs = options.delayMs ?? 800;
	const isOnline = options.isOnline ?? browserIsOnline;
	let lastError: unknown;

	for (let attempt = 0; attempt <= retries; attempt += 1) {
		try {
			return await request();
		} catch (error) {
			lastError = error;
			if (attempt >= retries || !isOnline()) throw error;
			await new Promise<void>((resolve) => {
				setTimeout(resolve, delayMs);
			});
			if (!isOnline()) throw lastError;
		}
	}

	throw lastError;
};
