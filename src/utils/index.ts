import type { TransactionType } from "@/context/FinanceContext";
import { useEffect, useState } from "react";
import { getZoneInfo } from "./timezone";

export const formatNumberForDisplay = (value: string): string => {
	if (!value) return "";
	const cleanedValue = value.replace(/,/g, "");
	const parts = cleanedValue.split(".");
	const integerPart = parts[0];
	const decimalPart = parts[1] ?? "";
	const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	return parts.length > 1
		? `${formattedInteger}.${decimalPart}`
		: formattedInteger;
};

export const parseFormattedInput = (formattedValue: string): string => {
	return formattedValue?.replace(/,/g, "") ?? "";
};

export const formatCalculatedAmount = (amount: number): string => {
	if (isNaN(amount) || amount === 0) return "0.00";
	return new Intl.NumberFormat("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 6,
	}).format(amount);
};

export const useDebounce = <T>(value: T, delay: number): T => {
	const [debouncedValue, setDebouncedValue] = useState<T>(value);

	useEffect(() => {
		const handler = setTimeout(() => {
			setDebouncedValue(value);
		}, delay);

		return () => {
			clearTimeout(handler);
		};
	}, [value, delay]);

	return debouncedValue;
};

export const formatIntlTime = (timezone: string, date: Date): string => {
	const info = getZoneInfo(timezone, date);
	return `${info.time} ${info.ampm}`;
};

export const formatIntlDate = (timezone: string, date: Date): string => {
	return getZoneInfo(timezone, date).date;
};

export const formatIntlHourInZone = (timezone: string, date: Date): number => {
	// hourCycle h23 through getZoneInfo guarantees 0–23 (never "24" at midnight).
	return getZoneInfo(timezone, date).hour24;
};

export const formatReadableBalance = (
	num: number,
	isLarge: boolean = false
) => {
	const sign = num < 0 ? "-" : "";
	const absNum = Math.abs(num);

	if (absNum >= 1_000_000_000_000) {
		if (isLarge) {
			return (
				sign + (absNum / 1_000_000_000_000).toFixed(1).replace(/\.0$/, "") + "T"
			);
		} else {
			return (
				sign + (absNum / 1_000_000_000_000).toFixed(1).replace(/\.0$/, "") + "T"
			);
		}
	}

	if (absNum >= 1_000_000_000) {
		if (isLarge) {
			return (
				sign + (absNum / 1_000_000_000).toFixed(1).replace(/\.0$/, "") + "B"
			);
		} else {
			return (
				sign + (absNum / 1_000_000_000).toFixed(1).replace(/\.0$/, "") + "B"
			);
		}
	}

	if (!isLarge && absNum >= 1_000_000) {
		return sign + (absNum / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
	}

	// if (!isLarge && absNum >= 1_000) {
	// 	return (
	// 		sign +
	// 		(absNum / 1_000)
	// 			.toFixed(1)
	// 			.replace(/\.0$/, "") +
	// 		"K"
	// 	);
	// }

	return (
		sign +
		absNum.toLocaleString("en-US", {
			minimumFractionDigits: 2,
			maximumFractionDigits: 2,
		})
	);
};

/**
 * Parse a date-only string ("YYYY-MM-DD") as a LOCAL calendar date.
 * `new Date("2026-12-21")` is UTC midnight, so `.getDate()` returns the 20th in
 * every negative UTC offset (all of the Americas). Never use that for
 * date-only values — use this instead.
 */
export const parseDateOnly = (value: string): Date | null => {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const date = new Date(year, month - 1, day);
	if (
		Number.isNaN(date.getTime()) ||
		date.getFullYear() !== year ||
		date.getMonth() !== month - 1 ||
		date.getDate() !== day
	) {
		return null;
	}
	return date;
};

export const formatReadableDate = (dateString: string) => {
	const date = parseDateOnly(dateString) ?? new Date(dateString);
	if (Number.isNaN(date.getTime())) return "";

	const day = date.getDate();
	const month = date.toLocaleString("en-US", { month: "long" });
	const year = date.getFullYear();

	const ordinal =
		day % 10 === 1 && day !== 11
			? "st"
			: day % 10 === 2 && day !== 12
			? "nd"
			: day % 10 === 3 && day !== 13
			? "rd"
			: "th";

	return `${day}${ordinal} ${month} ${year}`;
};

export const parseReadableDateToInput = (dateStr: string): string => {
	const regex = /^(\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]+) (\d{4})$/;
	const match = dateStr.match(regex);
	if (!match) return "";

	const day = match[1].padStart(2, "0");
	const monthName = match[2];
	const year = match[3];

	const monthIndex = [
		"January",
		"February",
		"March",
		"April",
		"May",
		"June",
		"July",
		"August",
		"September",
		"October",
		"November",
		"December",
	].findIndex((m) => m.toLowerCase() === monthName.toLowerCase());

	if (monthIndex === -1) return "";

	const month = String(monthIndex + 1).padStart(2, "0");
	return `${year}-${month}-${day}`;
};

export const formatReadableTime = (time24: string): string => {
	if (!time24) return "";

	const [hourStr, minute] = time24.split(":");
	let hour = parseInt(hourStr, 10);

	const period = hour >= 12 ? "PM" : "AM";
	hour = hour % 12 || 12;

	return `${hour}:${minute} ${period}`;
};

/** Current wall-clock time formatted like stored transaction times ("09:42 PM"). */
export const getCurrentReadableTime = (date: Date = new Date()): string =>
	date.toLocaleTimeString("en-US", {
		hour: "2-digit",
		minute: "2-digit",
	});

/**
 * Editing a transaction must preserve its original time; only fall back to
 * the current time when an older row has no stored time.
 */
export const resolveEditedTransactionTime = (
	existingTime?: string | null,
	now: Date = new Date()
): string => existingTime?.trim() || getCurrentReadableTime(now);

export const parseReadableTimeToInput = (timeStr: string): string => {
	if (!timeStr) return "";

	const regex = /^(\d{1,2}):(\d{2})\s?(AM|PM)$/i;
	const match = timeStr.match(regex);
	if (!match) return "";

	const [, hourStr, minute, period] = match;
	let hour = parseInt(hourStr, 10);

	if (period.toUpperCase() === "PM" && hour !== 12) hour += 12;
	if (period.toUpperCase() === "AM" && hour === 12) hour = 0;

	return `${String(hour).padStart(2, "0")}:${minute}`;
};

export const generateSmartYearOptions = (
	transactions: TransactionType[],
	pastYears = 20,
	futureYears = 5
) => {
	const currentYear = new Date().getFullYear();

	let startYear = currentYear - pastYears;
	const endYear = currentYear + futureYears;

	if (transactions.length > 0) {
		const years = transactions
			.map((t) => {
				const isoDate = parseReadableDateToInput(t.date);
				return parseDateOnly(isoDate || t.date)?.getFullYear();
			})
			.filter((year): year is number => typeof year === "number");

		if (years.length > 0) {
			const earliestTransactionYear = Math.min(...years);
			if (earliestTransactionYear < startYear) {
				startYear = earliestTransactionYear;
			}
		}
	}

	return Array.from({ length: endYear - startYear + 1 }, (_, i) => {
		const year = endYear - i;
		return { id: year, name: String(year) };
	});
};

const parseTransactionDate = (dateStr: string, timeStr: string) => {
	const isoDate =
		parseReadableDateToInput(dateStr) || (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : "");
	const date = isoDate ? parseDateOnly(isoDate) : null;
	if (!date) return new Date(NaN);

	const isoTime =
		parseReadableTimeToInput(timeStr) ||
		(/^\d{2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : "");
	if (isoTime) {
		const [hours, minutes] = isoTime.split(":").map(Number);
		date.setHours(hours, minutes, 0, 0);
	}
	return date;
};

export const sortTransactions = (transactions: TransactionType[]) => {
	return [...transactions].sort((a, b) => {
		const dateA = parseTransactionDate(a.date, a.time);
		const dateB = parseTransactionDate(b.date, b.time);
		const diff = dateB.getTime() - dateA.getTime(); // newest → oldest
		if (Number.isFinite(diff) && diff !== 0) return diff;
		// Stable tie-break so online/offline order and exports are deterministic.
		return a.id.localeCompare(b.id);
	});
};

export const stripTime = (date: Date) => {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};
