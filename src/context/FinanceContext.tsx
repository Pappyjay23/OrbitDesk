import useNetworkStatus from "@/hooks/useNetworkStatus";
import {
	addToTransactionSyncQueue,
	deleteTransactionFromIndexedDB,
	getTransactionsFromIndexedDB,
	getTransactionSyncQueue,
	removeFromSyncQueue,
	saveTransactionsToIndexedDB,
	saveTransactionToIndexedDB,
	updateTransactionInIndexedDB,
} from "@/utils/indexedDb/finance";
import { supabase } from "@/utils/supabase/supabaseClient";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useState,
} from "react";
import { UserAuth } from "./AuthContext";
import { UseFxRates } from "./FxRatesContext";
import {
	addTransactionToSupabase,
	buildTransactionInsertRow,
	buildTransactionUpdateRow,
	deleteTransactionFromSupabase,
	fetchUserTransactionsFromSupabase,
	updateTransactionInSupabase,
} from "@/utils/supabase/supabaseService";
import { toast } from "sonner";
import {
	convertCurrencyAmount,
	normalizeTransactionCurrency,
} from "@/utils/currency";
import { sortTransactions } from "@/utils";
import {
	getQueuedTransactionId,
	normalizeTransactionId,
} from "@/utils/transactionQueue";
import { retryOnlineFetch } from "@/utils/retryOnlineFetch";

export type SelectedDropdownOption = {
	incomeMonth: string;
	expenseMonth: string;
	summaryMonth: string;
	incomeYear: string;
	expenseYear: string;
	summaryYear: string;
};

export type TransactionType = {
	id: string;
	transactionType: string;
	category: string;
	description: string;
	amount: number;
	/** ISO code the amount is denominated in; legacy rows have none */
	currency?: string;
	date: string;
	time: string;
};

interface FinanceContextType {
	showBalance: boolean;
	setShowBalance: React.Dispatch<React.SetStateAction<boolean>>;
	showFinanceModal: boolean;
	setShowFinanceModal: React.Dispatch<React.SetStateAction<boolean>>;
	selectedDropdownOption: SelectedDropdownOption;
	setSelectedDropdownOption: React.Dispatch<
		React.SetStateAction<SelectedDropdownOption>
	>;
	transactions: TransactionType[];
	setTransactionToUpdate: React.Dispatch<
		React.SetStateAction<TransactionType | null>
	>;
	transactionToUpdate: TransactionType | null;
	globalFinanceCurrency: string;
	setGlobalFinanceCurrency: React.Dispatch<React.SetStateAction<string>>;
	handleAddTransaction: (transaction: TransactionType) => Promise<void>;
	handleEditTransaction: (transaction: TransactionType) => Promise<void>;
	handleDeleteTransaction: (transaction: TransactionType) => Promise<void>;
	isUpdateTransaction: boolean;
	setIsUpdateTransaction: React.Dispatch<React.SetStateAction<boolean>>;
	loadTransactions: () => Promise<void>;
	/**
	 * Convert an amount from its own currency into `globalFinanceCurrency`.
	 * Returns null when no exchange rate is available (offline / unsupported).
	 */
	convertAmount: (amount: number, fromCurrency?: string | null) => number | null;
	/** Sum transactions in the display currency, reporting unconvertible ones. */
	convertTotal: (transactions: TransactionType[]) => {
		total: number;
		missingCurrencies: string[];
	};
	ratesLoading: boolean;
	/** When the cached rate table for the current display currency was fetched */
	fxRatesUpdatedAt: number | null;
}

const FinanceContext = createContext<FinanceContextType | null>(null);

export const FinanceProvider = ({
	children,
}: {
	children: React.ReactNode;
}) => {
	const { isOnline } = useNetworkStatus();
	const { session } = UserAuth();
	const user = session?.user;

	const [globalFinanceCurrency, setGlobalFinanceCurrency] = useState<string>(
		localStorage.getItem("globalFinanceCurrency") || "USD"
	);
	const [showFinanceModal, setShowFinanceModal] = useState<boolean>(false);
	const [showBalance, setShowBalance] = useState<boolean>(true);

	// Shared USD-based FX snapshot used by both Converter and Finance.
	const {
		usdRates,
		loading: ratesLoading,
		fetchedAt: fxRatesUpdatedAt,
	} = UseFxRates();

	const convertAmount = useCallback(
		(amount: number, fromCurrency?: string | null): number | null =>
			convertCurrencyAmount(
				amount,
				normalizeTransactionCurrency(fromCurrency),
				globalFinanceCurrency,
				usdRates
			),
		[usdRates, globalFinanceCurrency]
	);

	const convertTotal = useCallback(
		(txs: TransactionType[]) => {
			let total = 0;
			const missing = new Set<string>();
			for (const t of txs) {
				const converted = convertAmount(t.amount, t.currency);
				if (converted === null) {
					missing.add(normalizeTransactionCurrency(t.currency));
				} else {
					total += converted;
				}
			}
			return { total, missingCurrencies: Array.from(missing) };
		},
		[convertAmount]
	);

	const defaultMonth = new Intl.DateTimeFormat("en-US", {
		month: "long",
	}).format(new Date());

	const defaultYear = new Intl.DateTimeFormat("en-US", {
		year: "numeric",
	}).format(new Date());

	const [selectedDropdownOption, setSelectedDropdownOption] =
		useState<SelectedDropdownOption>({
			incomeMonth: defaultMonth,
			expenseMonth: defaultMonth,
			summaryMonth: defaultMonth,
			incomeYear: defaultYear,
			expenseYear: defaultYear,
			summaryYear: defaultYear,
		});
	const [transactions, setTransactions] = useState<TransactionType[]>([]);

	const [transactionToUpdate, setTransactionToUpdate] =
		useState<TransactionType | null>(null);
	const [isUpdateTransaction, setIsUpdateTransaction] =
		useState<boolean>(false);

	const enqueueTransactionOp = useCallback(
		async (
			userId: string,
			transactionId: string,
			type: "create" | "update" | "delete",
			payload: TransactionType | { id: string }
		) => {
			await addToTransactionSyncQueue({
				userId,
				transactionId,
				type,
				table: "transactions",
				payload,
				timestamp: Date.now(),
			});
		},
		[]
	);

	const handleAddTransaction = useCallback(
		async (transaction: TransactionType) => {
			// Freeze the currency at entry time so later display-currency changes
			// convert instead of relabelling historical amounts.
			const record: TransactionType = {
				...transaction,
				currency: normalizeTransactionCurrency(
					transaction.currency || globalFinanceCurrency
				),
			};
			setTransactions((prev) => sortTransactions([...prev, record]));
			try {
				await saveTransactionToIndexedDB(record);
			} catch (cacheError) {
				console.error("Failed to cache transaction locally:", cacheError);
			}

			if (!user) return;

			if (!isOnline) {
				await enqueueTransactionOp(user.id, record.id, "create", record);
				return;
			}

			try {
				await addTransactionToSupabase(record, user);
			} catch (syncError) {
				console.error(
					"Failed to sync new transaction — queued for retry:",
					syncError
				);
				await enqueueTransactionOp(user.id, record.id, "create", record);
				toast.error(
					"Saved on this device — we'll sync it when the connection recovers."
				);
			}
		},
		[enqueueTransactionOp, globalFinanceCurrency, isOnline, user]
	);

	const handleEditTransaction = useCallback(
		async (transaction: TransactionType) => {
			const record: TransactionType = {
				...transaction,
				currency: normalizeTransactionCurrency(
					transaction.currency || globalFinanceCurrency
				),
			};
			setTransactions((prev) =>
				sortTransactions(prev.map((t) => (t.id === record.id ? record : t)))
			);
			try {
				await updateTransactionInIndexedDB(record);
			} catch (cacheError) {
				console.error("Failed to update cached transaction:", cacheError);
			}

			if (!user) return;

			if (!isOnline) {
				await enqueueTransactionOp(user.id, record.id, "update", record);
				return;
			}

			try {
				await updateTransactionInSupabase(record, user);
			} catch (syncError) {
				console.error(
					"Failed to sync transaction edit — queued for retry:",
					syncError
				);
				await enqueueTransactionOp(user.id, record.id, "update", record);
				toast.error(
					"Change saved on this device — we'll sync it when the connection recovers."
				);
			}
		},
		[enqueueTransactionOp, globalFinanceCurrency, isOnline, user]
	);

	const handleDeleteTransaction = useCallback(
		async (transaction: TransactionType) => {
			const transactionId = normalizeTransactionId(
				(transaction as { id?: unknown } | null | undefined)?.id
			);
			if (!transactionId) {
				console.error(
					"Cannot delete transaction without a valid id:",
					transaction
				);
				toast.error(
					"Couldn't delete that transaction. Please refresh and try again."
				);
				return;
			}

			setTransactions((prev) =>
				prev.filter((t) => t.id !== transactionId)
			);
			try {
				await deleteTransactionFromIndexedDB(transactionId);
			} catch (cacheError) {
				console.error("Failed to remove cached transaction:", cacheError);
			}

			if (!user) return;

			if (!isOnline) {
				await enqueueTransactionOp(user.id, transactionId, "delete", {
					id: transactionId,
				});
				return;
			}

			try {
				await deleteTransactionFromSupabase(transactionId, user);
			} catch (syncError) {
				console.error(
					"Failed to sync transaction deletion — queued for retry:",
					syncError
				);
				await enqueueTransactionOp(user.id, transactionId, "delete", {
					id: transactionId,
				});
				toast.error(
					"Removed from this device — we'll retry syncing automatically."
				);
			}
		},
		[enqueueTransactionOp, isOnline, user]
	);

	// Flush queued transaction ops in insertion order; later ops for a
	// transaction wait if an earlier op for it fails.
	const processSyncQueue = useCallback(async () => {
		if (!user || !isOnline) return;

		const queue = await getTransactionSyncQueue();
		const blockedTransactions = new Set<string>();

		for (const op of queue) {
			if (!isOnline) break;
			if (op.userId !== user.id) continue; // another account's entries
			const queuedTransactionId = getQueuedTransactionId(op);
			if (!queuedTransactionId) {
				// Invalid legacy entries (e.g. an undefined id from the old delete
				// flow) can never sync; drop them instead of blocking the chip.
				console.warn(
					"Dropping malformed transaction outbox operation:",
					op
				);
				if (typeof op.opId === "number") {
					await removeFromSyncQueue(op.opId);
				}
				continue;
			}
			if (blockedTransactions.has(queuedTransactionId)) continue;

			let success = false;

			try {
				if (op.type === "create") {
					const tx = op.payload as TransactionType;
					const { error } = await supabase
						.from(op.table)
						.insert([
							buildTransactionInsertRow(
								{ ...tx, id: queuedTransactionId },
								user.id
							),
						]);
					if (!error) success = true;
					else console.error("Sync transaction create error:", error);
				} else if (op.type === "update") {
					const tx = op.payload as TransactionType;
					const { error } = await supabase
						.from(op.table)
						.update(buildTransactionUpdateRow(tx))
						.eq("id", queuedTransactionId)
						.eq("user_id", user.id);
					if (!error) success = true;
					else console.error("Sync transaction update error:", error);
				} else if (op.type === "delete") {
					const { error } = await supabase
						.from(op.table)
						.delete()
						.eq("id", queuedTransactionId)
						.eq("user_id", user.id);
					if (!error) success = true;
					else console.error("Sync transaction delete error:", error);
				}
			} catch (err) {
				console.error("Offline transaction sync error:", err);
			}

			if (success && typeof op.opId === "number") {
				await removeFromSyncQueue(op.opId);
			} else {
				blockedTransactions.add(queuedTransactionId);
				console.warn("Sync failed for transaction operation:", op);
			}
		}
	}, [isOnline, user]);

	const loadTransactions = useCallback(async () => {
		if (isOnline) {
			await processSyncQueue();
		}

		let savedTransactions: TransactionType[] = [];
		if (isOnline && user) {
			try {
				savedTransactions = sortTransactions(
					await retryOnlineFetch(() =>
						fetchUserTransactionsFromSupabase(user)
					)
				);
				await saveTransactionsToIndexedDB(savedTransactions);
			} catch (fetchError) {
				// Normal offline-first fallback: keep showing the cached copy
				// silently rather than toasting an error on reconnect.
				console.warn(
					"Failed to fetch transactions from Supabase, using local cache:",
					fetchError
				);
				savedTransactions = sortTransactions(
					await getTransactionsFromIndexedDB()
				);
			}
		} else {
			savedTransactions = sortTransactions(
				await getTransactionsFromIndexedDB()
			);
		}

		setTransactions(sortTransactions(savedTransactions));
	}, [isOnline, user, processSyncQueue]);

	useEffect(() => {
		if (user) {
			void loadTransactions();
			return;
		}
		setTransactions([]);
	}, [user, loadTransactions]);

	useEffect(() => {
		localStorage.setItem("globalFinanceCurrency", globalFinanceCurrency);
	}, [globalFinanceCurrency]);

	const values = {
		transactions,
		selectedDropdownOption,
		setSelectedDropdownOption,
		showBalance,
		setShowBalance,
		globalFinanceCurrency,
		setGlobalFinanceCurrency,
		showFinanceModal,
		setShowFinanceModal,
		handleAddTransaction,
		handleEditTransaction,
		handleDeleteTransaction,
		transactionToUpdate,
		setTransactionToUpdate,
		isUpdateTransaction,
		setIsUpdateTransaction,
		loadTransactions,
		convertAmount,
		convertTotal,
		ratesLoading,
		fxRatesUpdatedAt,
	};

	return (
		<FinanceContext.Provider value={values}>{children}</FinanceContext.Provider>
	);
};

export const UseFinance = () => {
	const ctx = useContext(FinanceContext);
	if (!ctx)
		throw new Error("UseFinance must be used within FinanceContextProvider");
	return ctx;
};
