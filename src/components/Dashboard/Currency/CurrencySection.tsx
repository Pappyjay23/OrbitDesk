import CurrencyDropdown from "@/components/ui/CurrencyDropdown";
import { UseCurrency } from "@/context/CurrencyContext";
import { UseTheme } from "@/context/ThemeContext";
import { fetchHistoricalRates } from "@/api/endpoints/currencyExchange";
import { parseDateOnly } from "@/utils";
import { useEffect, useState } from "react";
import { ImLoop2 } from "react-icons/im";
import {
	CartesianGrid,
	Line,
	LineChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";

interface HistoricalDataPoint {
	date: string;
	isoDate: string;
	rate: number;
}

const RANGE_TO_DAYS: Record<"7d" | "30d" | "90d", number> = {
	"7d": 7,
	"30d": 30,
	"90d": 90,
};

const CurrencySection = () => {
	const { theme } = UseTheme();
	const isDark = theme === "dark";

	const [historicalData, setHistoricalData] = useState<HistoricalDataPoint[]>(
		[]
	);
	const [historyLoading, setHistoryLoading] = useState(false);
	const [historyError, setHistoryError] = useState<string | null>(null);
	const [timeRange, setTimeRange] = useState<"7d" | "30d" | "90d">("7d");

	const {
		currencies,
		fromCurrency,
		toCurrency,
		displayAmount,
		toAmount,
		exchangeRate,
		loading,
		error,
		handleSwap,
		handleFromAmountChange,
		setFromCurrency,
		setToCurrency,
	} = UseCurrency();

	// Fetch real historical rates (ECB daily reference rates via Frankfurter)
	useEffect(() => {
		let cancelled = false;

		const loadHistoricalData = async () => {
			setHistoryLoading(true);
			setHistoryError(null);
			try {
				const points = await fetchHistoricalRates(
					fromCurrency,
					toCurrency,
					RANGE_TO_DAYS[timeRange]
				);
				if (cancelled) return;

				const formatted: HistoricalDataPoint[] = points.map((point) => {
					const parsed = parseDateOnly(point.isoDate);
					return {
						date: parsed
							? parsed.toLocaleDateString("en-US", {
									month: "short",
									day: "numeric",
							  })
							: point.isoDate,
						isoDate: point.isoDate,
						rate: Number(point.rate.toFixed(4)),
					};
				});
				setHistoricalData(formatted);
				if (formatted.length === 0) {
					setHistoryError(
						"No reference rates were published for this range."
					);
				}
			} catch (err) {
				if (cancelled) return;
				console.error("Failed to fetch historical rates:", err);
				setHistoricalData([]);
				setHistoryError(
					`Historical rates aren't available for ${fromCurrency} → ${toCurrency}. ECB reference rates cover major currencies on business days only.`
				);
			} finally {
				if (!cancelled) setHistoryLoading(false);
			}
		};

		void loadHistoricalData();
		return () => {
			cancelled = true;
		};
	}, [fromCurrency, toCurrency, timeRange]);

	return (
		<div
			className={`flex-1 border border-foreground/20 border-foreground-20 rounded-lg p-4 h-full ${
				isDark
					? "shadow-[inset_0_2px_10px_rgba(255,255,255,0.10),0_2px_8px_rgba(0,0,0,0.16)]"
					: "shadow-lg"
			}`}>
			{/* Header */}
			<div className='flex flex-col items-center gap-2 mb-4'>
				<h1 className='text-base md:text-xl font-bold text-center'>
					Currency Exchange
				</h1>
				{exchangeRate && !loading && !error && (
					<h1 className='text-2xl md:text-3xl font-bold text-center'>
						1 {fromCurrency} = {exchangeRate.toFixed(4)} {toCurrency}
					</h1>
				)}
				{loading && (
					<p className='text-sm text-foreground/60 text-foreground-60 text-center'>
						Loading rates...
					</p>
				)}
				{error && <p className='text-sm text-red-500 text-center'>{error}</p>}
			</div>

			{/* Converter */}
			<div className='flex flex-col sm:flex-row items-center justify-between gap-3'>
				{/* From Input */}
				<div className='flex items-center gap-2 justify-between border border-foreground/30 border-foreground-30 shadow p-3 rounded-lg flex-1 w-full'>
					<CurrencyDropdown
						value={fromCurrency}
						onChange={setFromCurrency}
						currencies={currencies}
					/>
					<input
						type='text'
						value={displayAmount}
						onChange={handleFromAmountChange}
						placeholder='1.00'
						className='border-none outline-none text-2xl text-right no-spinner w-[100px] sm:w-[120px] max-w-[45%] bg-transparent'
					/>
				</div>

				{/* Swap Icon */}
				<button
					onClick={handleSwap}
					aria-label='Swap currencies'
					className='rounded-full p-2 md:p-3 bg-foreground text-background flex-shrink-0 hover:opacity-80 transition-opacity cursor-pointer'>
					<ImLoop2 className='text-xs md:text-base' />
				</button>

				{/* To Input */}
				<div className='flex items-center gap-2 justify-between border border-foreground/30 border-foreground-30 shadow p-3 rounded-lg flex-1 w-full'>
					<CurrencyDropdown
						value={toCurrency}
						onChange={setToCurrency}
						currencies={currencies}
					/>
					<input
						type='text'
						value={toAmount}
						readOnly
						placeholder='0.00'
						className='border-none outline-none text-2xl text-right no-spinner w-[100px] sm:w-[120px] max-w-[45%] bg-transparent'
					/>
				</div>
			</div>

			{/* Historical Trend Chart */}
			<div className='mt-6'>
				<div className='flex flex-col md:flex-row gap-3 items-center justify-between mb-4'>
					<h2 className='text-lg font-semibold'>Historical Trend</h2>
					<div className='flex gap-2'>
						{(["7d", "30d", "90d"] as const).map((range) => (
							<button
								key={range}
								onClick={() => setTimeRange(range)}
								aria-pressed={timeRange === range}
								className={`px-3 py-1 rounded text-sm ${
									timeRange === range
										? "bg-foreground text-background"
										: "border border-foreground/30 border-foreground-30 hover:bg-foreground/10 hover:bg-foreground-10"
								}`}>
								{range.toUpperCase()}
							</button>
						))}
					</div>
				</div>

				{historyLoading ? (
					<div className='h-[250px] flex items-center justify-center border border-foreground/20 border-foreground-20 rounded'>
						<p className='text-foreground/60 text-foreground-60 text-sm'>
							Loading historical rates...
						</p>
					</div>
				) : historyError ? (
					<div className='h-[250px] flex items-center justify-center border border-foreground/20 border-foreground-20 rounded px-4'>
						<p className='text-foreground/60 text-foreground-60 text-sm text-center'>
							{historyError}
						</p>
					</div>
				) : historicalData.length > 0 ? (
					<>
						<ResponsiveContainer width='100%' height={250}>
							<LineChart data={historicalData}>
								<CartesianGrid strokeDasharray='3 3' opacity={0.3} />
								<XAxis
									dataKey='date'
									tick={{ fontSize: 12 }}
									minTickGap={24}
								/>
								<YAxis
									tick={{ fontSize: 12 }}
									domain={["auto", "auto"]}
									tickFormatter={(value: number) => value.toFixed(3)}
								/>
								<Tooltip
									labelFormatter={(_label, payload) =>
										payload?.[0]?.payload?.isoDate ?? String(_label)
									}
									formatter={(value) => [
										`${Number(value).toFixed(4)} ${toCurrency}`,
										`1 ${fromCurrency}`,
									]}
									contentStyle={{
										backgroundColor: "rgba(0,0,0,0.8)",
										border: "none",
										borderRadius: "8px",
										color: "#fff",
									}}
								/>
								<Line
									type='monotone'
									dataKey='rate'
									stroke='#3b82f6'
									strokeWidth={2}
									dot={false}
								/>
							</LineChart>
						</ResponsiveContainer>
						<p className='mt-2 text-[11px] text-foreground/60 text-center'>
							Source: European Central Bank daily reference rates via
							Frankfurter (business days only).
						</p>
					</>
				) : (
					<div className='h-[250px] flex items-center justify-center border border-foreground/20 border-foreground-20 rounded'>
						<p className='text-foreground/60 text-foreground-60 text-sm'>
							No historical data for this pair.
						</p>
					</div>
				)}
			</div>
		</div>
	);
};

export default CurrencySection;
