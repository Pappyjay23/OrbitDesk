import CurrencyDropdown from "@/components/ui/CurrencyDropdown";
import { UseCurrency } from "@/context/CurrencyContext";
import { UseTheme } from "@/context/ThemeContext";
import { formatExchangeRate } from "@/utils/currency";
import { invertRate } from "@/utils/rates";
import { FiRefreshCw } from "react-icons/fi";
import { ImLoop2 } from "react-icons/im";
import { Link } from "react-router-dom";

const MiniCurrency = () => {
	const { theme } = UseTheme();
	const isDark = theme === "dark";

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

	const inverseRate = invertRate(exchangeRate);

	return (
		<div
			className={`flex h-full min-w-0 flex-1 flex-col rounded-[20px] border border-foreground/20 p-4 ${
				isDark
					? "bg-foreground/[0.03] shadow-[inset_0_2px_10px_rgba(255,255,255,0.10),0_2px_8px_rgba(0,0,0,0.16)]"
					: "bg-background shadow-lg"
			}`}>
			{/* Compact header with live rate */}
			<div className='mb-3 flex items-center justify-between gap-3'>
				<div className='flex min-w-0 items-center gap-2.5'>
					<div className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-foreground text-background'>
						<FiRefreshCw className='text-sm' />
					</div>
					<div className='min-w-0'>
						<h1 className='truncate text-sm font-bold leading-tight'>
							Currency Exchange
						</h1>
						<p className='truncate text-[11px] text-foreground/55'>
							{loading && !exchangeRate
								? "Loading rates…"
								: error
								? error
								: exchangeRate
								? `1 ${fromCurrency} = ${formatExchangeRate(exchangeRate)} ${toCurrency}`
								: "Fiat conversion"}
						</p>
					</div>
				</div>
				<Link
					to='/dashboard/currency'
					className='shrink-0 text-[11px] font-semibold text-foreground/70 underline underline-offset-4 transition-colors hover:text-foreground'>
					Open →
				</Link>
			</div>

			{/* Converter */}
			<div className='flex flex-col gap-2'>
				<label className='flex flex-col gap-1 rounded-xl border border-foreground/15 bg-foreground/5 px-3 py-2 transition-colors focus-within:border-foreground/50'>
					<span className='text-[10px] font-semibold uppercase tracking-wider text-foreground/55'>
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
							className='w-0 min-w-0 flex-1 bg-transparent text-right text-lg font-bold outline-none'
						/>
					</div>
				</label>

				<button
					type='button'
					onClick={handleSwap}
					aria-label='Swap currencies'
					className='mx-auto shrink-0 cursor-pointer rounded-full bg-foreground p-1.5 text-background shadow-sm transition-transform duration-300 hover:rotate-180 active:scale-95'>
					<ImLoop2 className='text-xs' />
				</button>

				<label className='flex flex-col gap-1 rounded-xl border border-foreground/15 bg-foreground/5 px-3 py-2 transition-colors focus-within:border-foreground/50'>
					<span className='text-[10px] font-semibold uppercase tracking-wider text-foreground/55'>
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
							className='w-0 min-w-0 flex-1 bg-transparent text-right text-lg font-bold outline-none'
						/>
					</div>
				</label>
			</div>

			{inverseRate && (
				<p className='mt-2.5 text-[11px] text-foreground/50'>
					1 {toCurrency} = {formatExchangeRate(inverseRate)} {fromCurrency}
				</p>
			)}
		</div>
	);
};

export default MiniCurrency;
