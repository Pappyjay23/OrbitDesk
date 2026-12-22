import type { TransactionType } from "@/context/FinanceContext";
import { normalizeTransactionCurrency } from "./currency";

export type CategoryInsight = {
	category: string;
	label: string;
	amount: number;
	/** Share of total converted expenses (0–100) */
	share: number;
};

export type ExpenseInsight = {
	id: string;
	description: string;
	category: string;
	label: string;
	amount: number;
};

export type FinanceInsights = {
	income: number;
	expenses: number;
	net: number;
	/** Percent of income kept (nullable when income is 0) */
	savingsRate: number | null;
	topCategory: CategoryInsight | null;
	largestExpense: ExpenseInsight | null;
	transactionCount: number;
	missingCurrencies: string[];
};

export const formatCategoryLabel = (category: string): string => {
	const cleaned = category.replace(/_/g, " ").trim();
	if (!cleaned) return "Other";
	return cleaned.replace(/\b\w/g, (char) => char.toUpperCase());
};

const isInMonth = (dateStr: string, month: string, year: string): boolean => {
	const parts = dateStr.trim().split(/\s+/);
	return parts[1] === month && parts[2] === year;
};

/**
 * Compute month insights from the ledger using the same converted amounts as
 * the summary card. Missing rates are reported instead of silently counted
 * as zero.
 */
export const getFinanceInsights = (
	transactions: TransactionType[],
	month: string,
	year: string,
	convertAmount: (amount: number, fromCurrency?: string | null) => number | null
): FinanceInsights => {
	let income = 0;
	let expenses = 0;
	let transactionCount = 0;
	const missing = new Set<string>();
	const byCategory = new Map<string, number>();
	let largestExpense: ExpenseInsight | null = null;

	for (const transaction of transactions) {
		if (!isInMonth(transaction.date, month, year)) continue;
		if (
			transaction.transactionType !== "income" &&
			transaction.transactionType !== "expense"
		) {
			continue;
		}

		const converted = convertAmount(transaction.amount, transaction.currency);
		if (converted === null) {
			missing.add(normalizeTransactionCurrency(transaction.currency));
			continue;
		}
		transactionCount += 1;

		if (transaction.transactionType === "income") {
			income += converted;
			continue;
		}

		expenses += converted;
		const category = transaction.category || "others";
		byCategory.set(category, (byCategory.get(category) ?? 0) + converted);

		if (!largestExpense || converted > largestExpense.amount) {
			const label = formatCategoryLabel(category);
			largestExpense = {
				id: transaction.id,
				description: transaction.description?.trim() || label,
				category,
				label,
				amount: converted,
			};
		}
	}

	const topEntry = Array.from(byCategory.entries()).sort(
		(a, b) => b[1] - a[1]
	)[0];
	const topCategory: CategoryInsight | null = topEntry
		? {
				category: topEntry[0],
				label: formatCategoryLabel(topEntry[0]),
				amount: topEntry[1],
				share: expenses > 0 ? (topEntry[1] / expenses) * 100 : 0,
			}
		: null;

	const net = income - expenses;
	const savingsRate = income > 0 ? (net / income) * 100 : null;

	return {
		income,
		expenses,
		net,
		savingsRate,
		topCategory,
		largestExpense,
		transactionCount,
		missingCurrencies: Array.from(missing),
	};
};
