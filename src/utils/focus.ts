export const FOCUS_PRESETS = [15, 25, 50] as const;
export const FOCUS_MIN_MINUTES = 1;
export const FOCUS_MAX_MINUTES = 180;
export const DEFAULT_FOCUS_MINUTES = 25;
export const FOCUS_DURATION_SECONDS = DEFAULT_FOCUS_MINUTES * 60;

/** Clamp a requested focus block length to 1–180 whole minutes. */
export const clampFocusMinutes = (value: number): number => {
	if (!Number.isFinite(value)) return DEFAULT_FOCUS_MINUTES;
	return Math.min(
		FOCUS_MAX_MINUTES,
		Math.max(FOCUS_MIN_MINUTES, Math.round(value))
	);
};

/** Format seconds as a zero-padded MM:SS countdown label. */
export const formatFocusTime = (totalSeconds: number): string => {
	const safe = Math.max(
		0,
		Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0)
	);
	const minutes = Math.floor(safe / 60);
	const seconds = safe % 60;
	return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};
