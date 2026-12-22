import CurrencyDropdown from "@/components/ui/CurrencyDropdown";
import { fetchHistoricalRates } from "@/api/endpoints/currencyExchange";
import { UseCurrency } from "@/context/CurrencyContext";
import { UseFxRates } from "@/context/FxRatesContext";
import { UseTheme } from "@/context/ThemeContext";
import { parseDateOnly } from "@/utils";
import { formatExchangeRate, formatRateTimestamp } from "@/utils/currency";
import { getRangeStats, invertRate } from "@/utils/rates";
import { useEffect, useMemo, useState } from "react";
import {
	FiCheck,
	FiCopy,
	FiRefreshCw,
	FiTrendingDown,
	FiTrendingUp,
} from "react-icons/fi";
import { ImLoop2 } from "react-icons/im";
import {
	Area,
	AreaChart,
	CartesianGrid,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { toast } from "sonner";

interface HistoricalDataPoint {
	date: string;
	isoDate: string;
	rate: number;
}

type TimeRange = "7d" | "30d" | "90d";

const RANGE_TO_DAYS: Record<TimeRange, number> = {
	"7d": 7,
	"30d": 30,
	"90d": 90,
};
const RANGES: TimeRange[] = ["7d", "30d", "90d"];
const QUICK_AMOUNTS = [100, 500, 1000];

const CurrencySection = () => {
	const { theme } = UseTheme();
	const isDark = theme === "dark";

	const [historicalData, setHistoricalData] = useState<HistoricalDataPoint[]>(
		[]
	);
	const [historyLoading, setHistoryLoading] = useState(false);
	const [historyError, setHistoryError] = useState<string | null>(null);
	const [timeRange, setTimeRange] = useState<TimeRange>("7d");
	const [copied, setCopied] = useState(false);

	const {
		currencies,
		fromCurrency,
		toCurrency,
		fromAmount,
		displayAmount,
		toAmount,
		exchangeRate,
		loading,
		error,
		handleSwap,
		handleFromAmountChange,
		setFromAmountValue,
		setFromCurrency,
		setToCurrency,
	} = UseCurrency();

	const { fetchedAt, isStale } = UseFxRates();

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

	const inverseRate = invertRate(exchangeRate);
	const stats = useMemo(
		() => getRangeStats(historicalData.map((point) => point.rate)),
		[historicalData]
	);
	const trendUp = (stats?.changePct ?? 0) > 0;
	const trendDown = (stats?.changePct ?? 0) < 0;
	const chartColor = trendDown ? "#f87171" : trendUp ? "#34d399" : "#818cf8";

	const handleCopy = async () => {
		if (!toAmount) return;
		try {
			await navigator.clipboard.writeText(toAmount.replace(/,/g, ""));
			setCopied(true);
			toast.success("Converted amount copied");
			setTimeout(() => setCopied(false), 1500);
		} catch {
			toast.error("Couldn't copy the amount");
		}
	};

	return (
		<div
			className={`flex h-full min-w-0 flex-1 flex-col rounded-2xl border border-foreground/20 p-3.5 sm:p-5 ${
				isDark
					? "bg-foreground/[0.03] shadow-[inset_0_2px_10px_rgba(255,255,255,0.10),0_2px_8px_rgba(0,0,0,0.16)]"
					: "bg-background shadow-lg"
			}`}>
			{/* Header */}
			<div className='mb-4 flex items-center gap-3'>
				<div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-background sm:h-10 sm:w-10'>
					<FiRefreshCw className='text-base sm:text-lg' />
				</div>
				<div>
					<h1 className='text-base font-bold leading-tight md:text-lg'>
						Currency Exchange
					</h1>
					<p className='text-xs text-foreground/60'>
						Fiat conversion with ECB reference history
					</p>
				</div>
			</div>

			{/* Converter — stacked Send / Swap / Get so it scales from 320px up */}
			<div className='flex flex-col gap-2'>
				<label className='flex flex-col gap-1.5 rounded-2xl border border-foreground/15 bg-foreground/5 px-3 py-2.5 transition-colors focus-within:border-foreground/50 sm:px-3.5 sm:py-3'>
					<span className='text-[11px] font-semibold uppercase tracking-wider text-foreground/55'>
						You send
					</span>
					<div className='flex items-center gap-2'>
						<div className='shrink-0'>
							<CurrencyDropdown
								value={fromCurrency}
								onChange={setFromCurrency}
								currencies={currencies}
							/>
						</div>
						<input
							type='text'
							value={displayAmount}
							onChange={handleFromAmountChange}
							placeholder='1.00'
							aria-label={`Amount in ${fromCurrency}`}
							className='w-0 min-w-0 flex-1 bg-transparent text-right text-lg font-bold outline-none sm:text-xl lg:text-2xl'
						/>
					</div>
				</label>

				<button
					type='button'
					onClick={handleSwap}
					aria-label='Swap currencies'
					className='mx-auto shrink-0 cursor-pointer rounded-full bg-foreground p-2.5 text-background shadow-md transition-transform duration-300 hover:rotate-180 active:scale-95'>
					<ImLoop2 className='text-sm' />
				</button>

				<label className='flex flex-col gap-1.5 rounded-2xl border border-foreground/15 bg-foreground/5 px-3 py-2.5 transition-colors focus-within:border-foreground/50 sm:px-3.5 sm:py-3'>
					<span className='text-[11px] font-semibold uppercase tracking-wider text-foreground/55'>
						You get
					</span>
					<div className='flex items-center gap-2'>
						<div className='shrink-0'>
							<CurrencyDropdown
								value={toCurrency}
								onChange={setToCurrency}
								currencies={currencies}
							/>
						</div>
						<input
							type='text'
							value={toAmount}
							readOnly
							placeholder='0.00'
							aria-label={`Converted amount in ${toCurrency}`}
							className='w-0 min-w-0 flex-1 bg-transparent text-right text-lg font-bold outline-none sm:text-xl lg:text-2xl'
						/>
						<button
							type='button'
							onClick={handleCopy}
							disabled={!toAmount}
							aria-label='Copy converted amount'
							className='shrink-0 cursor-pointer rounded-full p-1.5 text-foreground/60 transition-colors hover:bg-foreground/10 hover:text-foreground disabled:cursor-default disabled:opacity-30'>
							{copied ? (
								<FiCheck className='text-emerald-400' />
							) : (
								<FiCopy />
							)}
						</button>
					</div>
				</label>
			</div>

			{/* Quick amounts + rate strip */}
			<div className='mt-3 flex flex-wrap items-center gap-2'>
				<span className='text-[11px] text-foreground/50'>Quick</span>
				{QUICK_AMOUNTS.map((amount) => (
					<button
						key={amount}
						type='button'
						onClick={() => setFromAmountValue(String(amount))}
						className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
							Number(fromAmount) === amount
								? "border-foreground bg-foreground text-background"
								: "border-foreground/15 hover:bg-foreground/10"
						}`}>
						{amount.toLocaleString()} {fromCurrency}
					</button>
				))}
			</div>

			<div className='mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-foreground/10 bg-foreground/5 px-3.5 py-2.5 text-xs'>
				{exchangeRate ? (
					<div className='flex min-w-0 flex-col gap-0.5'>
						<div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
							<span className='font-bold'>
								1 {fromCurrency} = {formatExchangeRate(exchangeRate)}{" "}
								{toCurrency}
							</span>
							{inverseRate && fromCurrency !== toCurrency && (
								<span className='text-foreground/55'>
									1 {toCurrency} = {formatExchangeRate(inverseRate)}{" "}
									{fromCurrency}
								</span>
							)}
						</div>
						<span className='text-[10px] text-foreground/50'>
							{fetchedAt
								? `Rates as of ${formatRateTimestamp(fetchedAt)}${
										isStale ? " · saved copy" : ""
								  }`
								: "Live rates"}
							{error ? ` · ${error}` : ""}
						</span>
					</div>
				) : loading ? (
					<div className='h-4 w-48 animate-pulse rounded bg-foreground/15' />
				) : error ? (
					<span className='text-red-400'>{error}</span>
				) : null}
				<div className='flex items-center gap-2'>
					{stats && (
						<span
							className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
								trendUp
									? "bg-emerald-500/20 text-emerald-300"
									: trendDown
									? "bg-red-500/20 text-red-300"
									: "bg-foreground/10 text-foreground/70"
							}`}>
							{trendUp ? (
								<FiTrendingUp />
							) : trendDown ? (
								<FiTrendingDown />
							) : null}
							{stats.changePct > 0 ? "+" : ""}
							{stats.changePct}% · {timeRange.toUpperCase()}
						</span>
					)}
					<span className='text-[11px] text-foreground/50'>
						ECB reference
					</span>
				</div>
			</div>

			{/* Historical Trend Chart */}
			<div className='mt-5'>
				<div className='mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center'>
					<div>
						<h2 className='text-base font-bold'>Historical Trend</h2>
						{stats && (
							<p className='text-[11px] text-foreground/55'>
								Low {stats.low.toFixed(4)} · High {stats.high.toFixed(4)}{" "}
								{toCurrency}
							</p>
						)}
					</div>
					<div
						className='flex w-fit items-center gap-1 rounded-full border border-foreground/15 bg-foreground/5 p-1'
						role='group'
						aria-label='Historical range'>
						{RANGES.map((range) => (
							<button
								key={range}
								type='button'
								onClick={() => setTimeRange(range)}
								aria-pressed={timeRange === range}
								className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
									timeRange === range
										? "bg-foreground text-background"
										: "text-foreground/65 hover:bg-foreground/10"
								}`}>
								{range.toUpperCase()}
							</button>
						))}
					</div>
				</div>

				{historyLoading ? (
					<div className='flex h-[250px] items-center justify-center rounded-2xl border border-foreground/10 p-4'>
						<div className='h-full w-full animate-pulse rounded-xl bg-foreground/10' />
					</div>
				) : historyError ? (
					<div className='flex h-[250px] items-center justify-center rounded-2xl border border-dashed border-foreground/20 px-6'>
						<p className='text-center text-sm text-foreground/60'>
							{historyError}
						</p>
					</div>
				) : historicalData.length > 0 ? (
					<>
						<ResponsiveContainer width='100%' height={250}>
							<AreaChart
								data={historicalData}
								margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
								<defs>
									<linearGradient
										id='fiatAreaGradient'
										x1='0'
										y1='0'
										x2='0'
										y2='1'>
										<stop
											offset='0%'
											stopColor={chartColor}
											stopOpacity={0.35}
										/>
										<stop
											offset='100%'
											stopColor={chartColor}
											stopOpacity={0}
										/>
									</linearGradient>
								</defs>
								<CartesianGrid
									strokeDasharray='3 3'
									opacity={0.15}
									vertical={false}
								/>
								<XAxis
									dataKey='date'
									tick={{ fontSize: 11 }}
									tickLine={false}
									axisLine={false}
									minTickGap={24}
								/>
								<YAxis
									tick={{ fontSize: 11 }}
									tickLine={false}
									axisLine={false}
									width={64}
									domain={["auto", "auto"]}
									tickFormatter={(value: number) => {
										const abs = Math.abs(value);
										const decimals = abs >= 100 ? 2 : abs >= 1 ? 3 : 4;
										return value.toFixed(decimals);
									}}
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
										backgroundColor: "rgba(10,10,10,0.92)",
										border: "1px solid rgba(255,255,255,0.1)",
										borderRadius: "12px",
										color: "#fff",
										fontSize: "12px",
									}}
								/>
								<Area
									type='monotone'
									dataKey='rate'
									stroke={chartColor}
									strokeWidth={2.5}
									fill='url(#fiatAreaGradient)'
									activeDot={{ r: 4, strokeWidth: 0 }}
									dot={false}
								/>
							</AreaChart>
						</ResponsiveContainer>
						<p className='mt-2 text-center text-[11px] text-foreground/50'>
							Historical reference: European Central Bank daily rates via
							Frankfurter (business days only). Live conversions above use
							the current shared rates.
						</p>
					</>
				) : (
					<div className='flex h-[250px] items-center justify-center rounded-2xl border border-dashed border-foreground/20'>
						<p className='text-sm text-foreground/60'>
							No historical data for this pair.
						</p>
					</div>
				)}
			</div>
		</div>
	);
};

export default CurrencySection;
