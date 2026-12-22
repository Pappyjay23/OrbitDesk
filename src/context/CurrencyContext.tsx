import {
	createContext,
	useContext,
	useEffect,
	useMemo,
	useState,
	type ReactNode,
} from "react";
import { UseFxRates } from "./FxRatesContext";
import { currencyToCountryCode } from "@/utils/constants";
import { getExchangeRate } from "@/utils/currency";
import {
	formatCalculatedAmount,
	formatNumberForDisplay,
	parseFormattedInput,
} from "@/utils";

export interface Currency {
	name: string;
	countryCode?: string;
}

interface CurrencyContextType {
	currencies: Currency[];
	fromCurrency: string;
	toCurrency: string;
	fromAmount: string;
	displayAmount: string;
	toAmount: string;
	exchangeRate: number | null;
	loading: boolean;
	error: string | null;
	getFlagUrl: (currencyCode: string) => string | null;
	handleSwap: () => void;
	handleFromAmountChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
	setFromAmountValue: (rawValue: string) => void;
	setFromCurrency: (value: string) => void;
	setToCurrency: (value: string) => void;
}

const CurrencyContext = createContext<CurrencyContextType | null>(null);

export const CurrencyProvider = ({ children }: { children: ReactNode }) => {
	const { usdRates, loading, error } = UseFxRates();

	const [fromCurrency, setFromCurrency] = useState("USD");
	const [toCurrency, setToCurrency] = useState("EUR");
	const [fromAmount, setFromAmount] = useState("1");
	const [displayAmount, setDisplayAmount] = useState("1");
	const [toAmount, setToAmount] = useState("");

	// Every pair is derived from the shared USD-based table, so Converter and
	// Finance always agree for the same amount, pair and rate snapshot.
	const currencies = useMemo<Currency[]>(
		() =>
			Object.keys(usdRates ?? {})
				.sort()
				.map((code) => ({
					name: code,
					countryCode: currencyToCountryCode[code],
				})),
		[usdRates]
	);

	const exchangeRate = useMemo(
		() => getExchangeRate(fromCurrency, toCurrency, usdRates),
		[fromCurrency, toCurrency, usdRates]
	);

	const getFlagUrl = (currencyCode: string): string | null => {
		const countryCode = currencyToCountryCode[currencyCode];
		return countryCode
			? `https://flagcdn.com/24x18/${countryCode.toLowerCase()}.png`
			: null;
	};

	// === Update conversion dynamically ===
	useEffect(() => {
		if (exchangeRate && fromAmount && !isNaN(Number(fromAmount))) {
			const converted = parseFloat(fromAmount) * exchangeRate;
			setToAmount(formatCalculatedAmount(converted));
		} else {
			setToAmount("");
		}
	}, [fromAmount, exchangeRate]);

	// === Swap currencies ===
	const handleSwap = () => {
		setFromCurrency(toCurrency);
		setToCurrency(fromCurrency);

		const newFromAmount = parseFormattedInput(toAmount);
		setFromAmount(newFromAmount);
		setDisplayAmount(formatNumberForDisplay(newFromAmount));
	};

	// === Handle amount change ===
	const setFromAmountValue = (rawValue: string) => {
		const cleanValue = parseFormattedInput(rawValue);
		const isNumeric = /^\d*(\.\d*)?$/.test(cleanValue);

		if (isNumeric || cleanValue === "") {
			setFromAmount(cleanValue);
			setDisplayAmount(formatNumberForDisplay(cleanValue));
		}
	};

	const handleFromAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		setFromAmountValue(e.target.value);
	};

	return (
		<CurrencyContext.Provider
			value={{
				currencies,
				fromCurrency,
				toCurrency,
				fromAmount,
				displayAmount,
				toAmount,
				exchangeRate,
				loading,
				error,
				getFlagUrl,
				handleSwap,
				handleFromAmountChange,
				setFromAmountValue,
				setFromCurrency,
				setToCurrency,
			}}>
			{children}
		</CurrencyContext.Provider>
	);
};

export const UseCurrency = () => {
	const context = useContext(CurrencyContext);
	if (!context) {
		throw new Error("useCurrency must be used within a CurrencyProvider");
	}
	return context;
};
