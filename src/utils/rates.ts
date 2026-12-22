export type RangeStats = {
	/** Percentage change from first to last value in the series */
	changePct: number;
	high: number;
	low: number;
};

/** Reciprocal of a positive rate (e.g. USD→EUR becomes EUR→USD). */
export const invertRate = (rate: number | null | undefined): number | null => {
	if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
		return null;
	}
	return 1 / rate;
};

/** Change %, high and low for a numeric series. Returns null when empty. */
export const getRangeStats = (values: number[]): RangeStats | null => {
	const clean = values.filter((value) => Number.isFinite(value));
	if (clean.length === 0) return null;

	const first = clean[0];
	const last = clean[clean.length - 1];
	const changePct = first !== 0 ? ((last - first) / first) * 100 : 0;

	return {
		changePct: Number(changePct.toFixed(2)),
		high: Math.max(...clean),
		low: Math.min(...clean),
	};
};
