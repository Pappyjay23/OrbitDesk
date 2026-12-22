import CryptoDropdown from "@/components/ui/CryptoDropdown";
import CurrencyDropdown from "@/components/ui/CurrencyDropdown";
import { UseCrypto } from "@/context/CryptoContext";
import { UseTheme } from "@/context/ThemeContext";
import { getRangeStats } from "@/utils/rates";
import { useMemo, useState } from "react";
import { FaBitcoin } from "react-icons/fa";
import {
	FiCheck,
	FiCopy,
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

type TimeRange = "24h" | "7d" | "30d";
const RANGES: TimeRange[] = ["24h", "7d", "30d"];
const QUICK_AMOUNTS = [0.1, 0.5, 1];

const CryptoSection = () => {
	const { theme } = UseTheme();
	const isDark = theme === "dark";
	const [copied, setCopied] = useState(false);

	const {
		cryptos,
		fiatCurrencies,
		fromCrypto,
		toCurrency,
		fromAmount,
		displayAmount,
		toAmount,
		price,
		loading,
		error,
		historicalData,
		timeRange,
		handleSwap,
		handleFromAmountChange,
		setFromAmountValue,
		setFromCrypto,
		setToCurrency,
		setTimeRange,
	} = UseCrypto();

	const currentCrypto = cryptos.find((c) => c.id === fromCrypto);
	const displaySymbol = currentCrypto?.symbol || fromCrypto.toUpperCase();

	const stats = useMemo(
		() => getRangeStats(historicalData.map((point) => point.price)),
		[historicalData]
	);
	const trendUp = (stats?.changePct ?? 0) > 0;
	const trendDown = (stats?.changePct ?? 0) < 0;
	const lineColor = trendDown ? "#f87171" : trendUp ? "#34d399" : "#818cf8";
	const formattedPrice = price
		? price.toLocaleString("en-US", {
				maximumFractionDigits: price < 1 ? 6 : 2,
		  })
		: null;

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
					<FaBitcoin className='text-base sm:text-lg' />
				</div>
				<div>
					<h1 className='text-base font-bold leading-tight md:text-lg'>
						Crypto Market
					</h1>
					<p className='text-xs text-foreground/60'>
						Live CoinGecko prices · crypto to fiat
					</p>
				</div>
			</div>

			{/* Converter — stacked Sell / Swap / Get so it scales from 320px up */}
			<div className='flex flex-col gap-2'>
				<label className='flex flex-col gap-1.5 rounded-2xl border border-foreground/15 bg-foreground/5 px-3 py-2.5 transition-colors focus-within:border-foreground/50 sm:px-3.5 sm:py-3'>
					<span className='text-[11px] font-semibold uppercase tracking-wider text-foreground/55'>
						You sell
					</span>
					<div className='flex items-center gap-2'>
						<div className='shrink-0'>
							<CryptoDropdown
								value={fromCrypto}
								onChange={setFromCrypto}
								cryptos={cryptos}
							/>
						</div>
						<input
							type='text'
							value={displayAmount}
							onChange={handleFromAmountChange}
							placeholder='1.00'
							aria-label={`Amount in ${displaySymbol}`}
							className='w-0 min-w-0 flex-1 bg-transparent text-right text-lg font-bold outline-none sm:text-xl lg:text-2xl'
						/>
					</div>
				</label>

				<button
					type='button'
					onClick={handleSwap}
					disabled
					title='Swap is disabled for crypto ↔ fiat conversion'
					aria-label='Swap is disabled for crypto to fiat conversion'
					className='mx-auto shrink-0 cursor-not-allowed rounded-full bg-foreground/20 p-2.5 text-foreground opacity-50'>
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
								currencies={fiatCurrencies}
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

			{/* Quick amounts + price strip */}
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
						{amount} {displaySymbol}
					</button>
				))}
			</div>

			<div className='mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-foreground/10 bg-foreground/5 px-3.5 py-2.5 text-xs'>
				{loading && !price ? (
					<div className='h-4 w-44 animate-pulse rounded bg-foreground/15' />
				) : error ? (
					<span className='text-red-400'>{error}</span>
				) : formattedPrice ? (
					<span className='font-bold'>
						1 {displaySymbol} = {formattedPrice} {toCurrency}
					</span>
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
							{stats.changePct}% · {timeRange}
						</span>
					)}
					<span className='text-[11px] text-foreground/50'>CoinGecko</span>
				</div>
			</div>

			{/* Live Price Chart */}
			<div className='mt-5'>
				<div className='mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center'>
					<div>
						<h2 className='text-base font-bold'>Price Chart</h2>
						{stats && (
							<p className='text-[11px] text-foreground/55'>
								Low {stats.low.toLocaleString("en-US", { maximumFractionDigits: 4 })} ·
								High {stats.high.toLocaleString("en-US", { maximumFractionDigits: 4 })}{" "}
								{toCurrency}
							</p>
						)}
					</div>
					<div
						className='flex w-fit items-center gap-1 rounded-full border border-foreground/15 bg-foreground/5 p-1'
						role='group'
						aria-label='Price range'>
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

				{historicalData.length > 0 ? (
					<ResponsiveContainer width='100%' height={250}>
						<AreaChart
							data={historicalData}
							margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
							<defs>
								<linearGradient
									id='cryptoAreaGradient'
									x1='0'
									y1='0'
									x2='0'
									y2='1'>
									<stop
										offset='0%'
										stopColor={lineColor}
										stopOpacity={0.35}
									/>
									<stop
										offset='100%'
										stopColor={lineColor}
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
								tickFormatter={(value: number) =>
									value.toLocaleString("en-US", {
										maximumFractionDigits: 2,
									})
								}
							/>
							<Tooltip
								formatter={(value) => [
									`${Number(value).toLocaleString("en-US", {
										maximumFractionDigits: 6,
									})} ${toCurrency}`,
									displaySymbol,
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
								dataKey='price'
								stroke={lineColor}
								strokeWidth={2.5}
								fill='url(#cryptoAreaGradient)'
								activeDot={{ r: 4, strokeWidth: 0 }}
								dot={false}
								isAnimationActive={false}
							/>
						</AreaChart>
					</ResponsiveContainer>
				) : loading ? (
					<div className='flex h-[250px] items-center justify-center rounded-2xl border border-foreground/10 p-4'>
						<div className='h-full w-full animate-pulse rounded-xl bg-foreground/10' />
					</div>
				) : (
					<div className='flex h-[250px] items-center justify-center rounded-2xl border border-dashed border-foreground/20'>
						<p className='text-sm text-foreground/60'>
							No chart data available.
						</p>
					</div>
				)}
				<p className='mt-2 text-center text-[11px] text-foreground/50'>
					Prices from CoinGecko · range change measured first → last point.
				</p>
			</div>
		</div>
	);
};

export default CryptoSection;
