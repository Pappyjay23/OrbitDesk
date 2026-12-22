import { fetchUsdRates } from "@/api/endpoints/currencyExchange";
import useNetworkStatus from "@/hooks/useNetworkStatus";
import {
	FX_BASE_CURRENCY,
	isFxCacheFresh,
	normalizeUsdRates,
	readFxCache,
	writeFxCache,
	type UsdRatesTable,
} from "@/utils/fxRates";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
	type ReactNode,
} from "react";

const STALE_CHECK_INTERVAL_MS = 60 * 1000;

interface FxRatesContextType {
	usdRates: Record<string, number> | null;
	fetchedAt: number | null;
	loading: boolean;
	error: string | null;
	isStale: boolean;
	refreshRates: () => Promise<void>;
}

const FxRatesContext = createContext<FxRatesContextType | null>(null);

export const FxRatesProvider = ({ children }: { children: ReactNode }) => {
	const { isOnline } = useNetworkStatus();
	const [table, setTable] = useState<UsdRatesTable | null>(() => readFxCache());
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [now, setNow] = useState<number>(() => Date.now());
	const inFlightRef = useRef<Promise<void> | null>(null);

	const loadRates = useCallback((): Promise<void> => {
		if (inFlightRef.current) return inFlightRef.current;

		const request = (async () => {
			setLoading(true);
			try {
				const data = await fetchUsdRates();
				if (data?.base && data.base.toUpperCase() !== FX_BASE_CURRENCY) {
					throw new Error(`Unexpected FX base currency: ${data.base}`);
				}
				const rates = normalizeUsdRates(data?.rates);
				if (!rates) throw new Error("Invalid exchange-rate response");

				const nextTable: UsdRatesTable = {
					base: FX_BASE_CURRENCY,
					rates,
					fetchedAt: Date.now(),
					date: typeof data?.date === "string" ? data.date : undefined,
				};
				writeFxCache(nextTable);
				setTable(nextTable);
				setError(null);
			} catch (ratesError) {
				console.error("Failed to fetch FX rates:", ratesError);
				setError("Failed to fetch currency exchange rates");
			} finally {
				setLoading(false);
				inFlightRef.current = null;
			}
		})();

		inFlightRef.current = request;
		return request;
	}, []);

	// Initial load / reconnect when cache is missing or stale.
	useEffect(() => {
		if (!isOnline) return;
		if (isFxCacheFresh(table)) return;
		void loadRates();
	}, [isOnline, table, loadRates]);

	// Periodically re-check freshness and refresh on tab/app focus.
	useEffect(() => {
		const checkFreshness = () => {
			const current = Date.now();
			setNow(current);
			if (isOnline && !isFxCacheFresh(table, current)) {
				void loadRates();
			}
		};
		const onVisibilityChange = () => {
			if (document.visibilityState === "visible") {
				checkFreshness();
			} else {
				setNow(Date.now());
			}
		};

		const interval = window.setInterval(
			checkFreshness,
			STALE_CHECK_INTERVAL_MS
		);
		window.addEventListener("focus", checkFreshness);
		document.addEventListener("visibilitychange", onVisibilityChange);

		return () => {
			window.clearInterval(interval);
			window.removeEventListener("focus", checkFreshness);
			document.removeEventListener("visibilitychange", onVisibilityChange);
		};
	}, [isOnline, table, loadRates]);

	const value: FxRatesContextType = {
		usdRates: table?.rates ?? null,
		fetchedAt: table?.fetchedAt ?? null,
		loading,
		error,
		isStale: table ? !isFxCacheFresh(table, now) : false,
		refreshRates: loadRates,
	};

	return (
		<FxRatesContext.Provider value={value}>{children}</FxRatesContext.Provider>
	);
};

export const UseFxRates = () => {
	const ctx = useContext(FxRatesContext);
	if (!ctx) {
		throw new Error("UseFxRates must be used within an FxRatesProvider");
	}
	return ctx;
};
