import { UseFinance } from "@/context/FinanceContext";
import { UseTheme } from "@/context/ThemeContext";
import { formatMoney } from "@/utils/currency";
import { getFinanceInsights } from "@/utils/financeInsights";
import { FiTrendingDown, FiTrendingUp } from "react-icons/fi";
import { MdOutlineInsertChart } from "react-icons/md";

const FinanceInsightsCard = ({
	month,
	year,
}: {
	month: string;
	year: string;
}) => {
	const { theme } = UseTheme();
	const isDark = theme === "dark";
	const {
		transactions,
		convertAmount,
		globalFinanceCurrency,
		showBalance,
		ratesLoading,
	} = UseFinance();

	const insights = getFinanceInsights(
		transactions,
		month,
		year,
		convertAmount,
		globalFinanceCurrency
	);

	const money = (value: number) =>
		showBalance ? formatMoney(value, globalFinanceCurrency) : "••••••";
	const signedMoney = (value: number) => {
		if (!showBalance) return "••••••";
		const formatted = formatMoney(Math.abs(value), globalFinanceCurrency);
		if (value > 0) return `+${formatted}`;
		if (value < 0) return `-${formatted}`;
		return formatted;
	};

	const netPositive = insights.net >= 0;
	const savingsLabel =
		insights.savingsRate === null
			? "No income recorded"
			: insights.savingsRate >= 0
			? `${insights.savingsRate.toFixed(0)}% of income saved`
			: `${Math.abs(insights.savingsRate).toFixed(0)}% over income`;

	const tile =
		"flex min-w-0 flex-col gap-1 rounded-xl border border-foreground/10 bg-foreground/[0.03] p-3";

	return (
		<section
			className={`rounded-2xl border border-foreground/20 p-4 sm:p-5 ${
				isDark
					? "bg-foreground/[0.03] shadow-[inset_0_2px_10px_rgba(255,255,255,0.10),0_2px_8px_rgba(0,0,0,0.16)]"
					: "bg-background shadow-lg"
			}`}>
			<div className='mb-4 flex items-center justify-between gap-3'>
				<div className='flex items-center gap-3'>
					<div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-background sm:h-10 sm:w-10'>
						<MdOutlineInsertChart className='text-base sm:text-lg' />
					</div>
					<div className='min-w-0'>
						<h2 className='text-base font-bold leading-tight md:text-lg'>
							Monthly insights
						</h2>
						<p className='text-xs text-foreground/60 mt-1'>
							{month} {year} · {insights.transactionCount}{" "}
							{insights.transactionCount === 1 ? "transaction" : "transactions"}
							{ratesLoading ? " · updating rates…" : ""}
						</p>
					</div>
				</div>
			</div>

			{insights.transactionCount === 0 ? (
				<div className='rounded-xl border border-dashed border-foreground/20 px-4 py-6 text-center text-sm text-foreground/60'>
					No transactions recorded for {month} {year} yet. Add income or an
					expense to see your monthly insights.
				</div>
			) : (
				<div className='grid gap-3 sm:grid-cols-3'>
					<div className={tile}>
						<div className='flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-foreground/50'>
							Net cash flow
							<span
								className={
									netPositive ? "text-emerald-500" : "text-red-500"
								}>
								{netPositive ? (
									<FiTrendingUp />
								) : (
									<FiTrendingDown />
								)}
							</span>
						</div>
						<p
							className={`truncate text-lg font-bold ${
								netPositive ? "text-emerald-500" : "text-red-500"
							}`}>
							{signedMoney(insights.net)}
						</p>
						<p className='text-xs text-foreground/55'>{savingsLabel}</p>
					</div>

					<div className={tile}>
						<p className='text-[11px] font-semibold uppercase tracking-wider text-foreground/50'>
							Top spending category
						</p>
						<p className='truncate text-lg font-bold'>
							{insights.topCategory ? insights.topCategory.label : "—"}
						</p>
						<p className='text-xs text-foreground/55'>
							{insights.topCategory
								? `${money(insights.topCategory.amount)} · ${insights.topCategory.share.toFixed(0)}% of spending`
								: "No expenses recorded"}
						</p>
					</div>

					<div className={tile}>
						<p className='text-[11px] font-semibold uppercase tracking-wider text-foreground/50'>
							Largest expense
						</p>
						<p className='truncate text-lg font-bold'>
							{insights.largestExpense
								? insights.largestExpense.description
								: "—"}
						</p>
						<p className='text-xs text-foreground/55'>
							{insights.largestExpense
								? `${money(insights.largestExpense.amount)} · ${insights.largestExpense.label}`
								: "No expenses recorded"}
						</p>
					</div>
				</div>
			)}

			{insights.missingCurrencies.length > 0 && (
				<p className='mt-3 text-[11px] text-foreground/55'>
					Insights exclude transactions in{" "}
					{insights.missingCurrencies.join(", ")} — no exchange rate available
					yet.
				</p>
			)}
		</section>
	);
};

export default FinanceInsightsCard;
