export const FOCUS_DURATION_SECONDS = 25 * 60;

/** Format seconds as a zero-padded MM:SS countdown label. */
export const formatFocusTime = (totalSeconds: number): string => {
	const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
	const minutes = Math.floor(safe / 60);
	const seconds = safe % 60;
	return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};
