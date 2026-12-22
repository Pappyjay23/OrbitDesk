import CurrencyDropdown from "@/components/ui/CurrencyDropdown";
import SelectDropdown from "@/components/ui/SelectDropdown";
import { UseCurrency } from "@/context/CurrencyContext";
import { UseFinance } from "@/context/FinanceContext";
import { UseTheme } from "@/context/ThemeContext";
import { formatReadableBalance, generateSmartYearOptions } from "@/utils";
import { currencySymbols } from "@/utils/constants";
import { formatRateTimestamp } from "@/utils/currency";
import { IoEyeOffOutline, IoEyeOutline } from "react-icons/io5";
import { MdOutlineArrowForward, MdOutlineArrowOutward } from "react-icons/md";
import { Link } from "react-router-dom";

interface FinanceSummaryCardProps {
	showBalance: boolean;
	setShowBalance: React.Dispatch<React.SetStateAction<boolean>>;
	isWidget?: boolean;
}

const FinanceSummaryCard = ({
	showBalance,
	setShowBalance,
	isWidget = false,
}: FinanceSummaryCardProps) => {
	const { theme } = UseTheme();
	const { currencies } = UseCurrency();
	const {
		globalFinanceCurrency,
		setGlobalFinanceCurrency,
		setShowFinanceModal,
		selectedDropdownOption,
		setSelectedDropdownOption,
		transactions,
		convertTotal,
		fxRatesUpdatedAt,
		ratesLoading,
	} = UseFinance();

	const incomeTransactions = transactions.filter(
		(t) =>
			t.transactionType === "income" &&
			t.date.split(" ")[1] === selectedDropdownOption.summaryMonth &&
			t.date.split(" ")[2] === selectedDropdownOption.summaryYear
	);
	const expenseTransactions = transactions.filter(
		(t) =>
			t.transactionType === "expense" &&
			t.date.split(" ")[1] === selectedDropdownOption.summaryMonth &&
			t.date.split(" ")[2] === selectedDropdownOption.summaryYear
	);

	const { total: totalIncome, missingCurrencies: incomeMissing } =
		convertTotal(incomeTransactions);
	const { total: totalExpense, missingCurrencies: expenseMissing } =
		convertTotal(expenseTransactions);
	const missingCurrencies = Array.from(
		new Set([...incomeMissing, ...expenseMissing])
	);

	const total = totalIncome - totalExpense;

	const selectedMonth = selectedDropdownOption.summaryMonth;

	const selectedYear = selectedDropdownOption.summaryYear;

	const yearOptions = generateSmartYearOptions(transactions);

	const handleMonthChange = (val: string) => {
		setSelectedDropdownOption((prev) => ({
			...prev,
			summaryMonth: val,
			incomeMonth: val,
			expenseMonth: val,
			incomeYear: prev.summaryYear,
			expenseYear: prev.summaryYear,
		}));
	};

	const handleYearChange = (val: string) => {
		setSelectedDropdownOption((prev) => ({
			...prev,
			summaryYear: val,
			incomeYear: val,
			expenseYear: val,
			incomeMonth: prev.summaryMonth,
			expenseMonth: prev.summaryMonth,
		}));
	};

	const isDark = theme === "dark";

	return (
		<div
			className={`py-4 px-6 border border-foreground/20 border-foreground-20 w-full h-full md:min-w-[300px] max-w-[350px] rounded-[20px] ${
				isDark
					? "shadow-[inset_0_2px_10px_rgba(255,255,255,0.10),0_2px_8px_rgba(0,0,0,0.16)]"
					: "shadow-lg"
			}`}>
			<div className='flex gap-2 mb-4'>
				<SelectDropdown value={selectedMonth} onChange={handleMonthChange} />
				<SelectDropdown
					value={selectedYear}
					onChange={handleYearChange}
					options={yearOptions}
				/>
			</div>
			<p className='text-sm font-medium'>{`Total Balance for ${selectedMonth} ${selectedYear}`}</p>
			<div className='flex items-center gap-4'>
				<p className='text-[1.8rem] md:text-[2.5rem] font-bold overflow-auto'>
					{currencySymbols[globalFinanceCurrency]}
					{showBalance ? formatReadableBalance(total) : "********"}
				</p>
				<button
					type='button'
					aria-label={showBalance ? "Hide balances" : "Show balances"}
					className='text-xl cursor-pointer'
					onClick={() => setShowBalance((prev) => !prev)}>
					{showBalance ? <IoEyeOutline /> : <IoEyeOffOutline />}
				</button>
			</div>
			{missingCurrencies.length > 0 && (
				<p className='mt-2 text-[11px] text-foreground/70'>
					Excludes transactions in {missingCurrencies.join(", ")} — no
					exchange rate available yet.
				</p>
			)}
			{(fxRatesUpdatedAt || ratesLoading) && (
				<p className='mt-1 text-[10px] text-foreground/60'>
					{ratesLoading
						? "Updating exchange rates…"
						: `Exchange rates as of ${formatRateTimestamp(fxRatesUpdatedAt)}`}
				</p>
			)}
			<div className='h-[1px] rounded-full w-full bg-foreground mb-3 mt-2'></div>
			<div className='flex items-center justify-between gap-3'>
				<div className=''>
					<p className='text-xs font-medium'>Income</p>
					<p className='text-[1rem] md:text-[1.3rem] font-bold overflow-auto'>
						{currencySymbols[globalFinanceCurrency]}
						{showBalance ? formatReadableBalance(totalIncome) : "********"}
					</p>
				</div>
				<div className=''>
					<p className='text-xs font-medium'>Expense</p>
					<p className='text-[1rem] md:text-[1.3rem] font-bold overflow-auto'>
						{currencySymbols[globalFinanceCurrency]}
						{showBalance ? formatReadableBalance(totalExpense) : "********"}
					</p>
				</div>
			</div>
			<div
				className={`${
					isWidget ? "mt-8" : "mt-4"
				} flex justify-between items-center`}>
				{isWidget ? (
					<Link
						to='/dashboard/finance'
						className='flex items-center justify-center gap-2 text-xs md:text-sm font-medium cursor-pointer bg-black text-white border-foreground border p-2 min-w-[100px] rounded-full w-fit h-fit active:scale-95 transition-all duration-500 ease-in-out'>
						<span>View all</span>
						<MdOutlineArrowForward className='text-base' />
					</Link>
				) : (
					<button
						onClick={() => setShowFinanceModal(true)}
						className='flex items-center justify-center gap-2 text-xs md:text-sm font-medium cursor-pointer bg-black text-white border-foreground border p-2 min-w-[100px] rounded-full w-fit h-fit active:scale-95 transition-all duration-500 ease-in-out'>
						<span>Add</span>
						<MdOutlineArrowOutward className='text-lg' />
					</button>
				)}

				<CurrencyDropdown
					value={globalFinanceCurrency}
					onChange={setGlobalFinanceCurrency}
					currencies={currencies}
					isLeft={false}
				/>
			</div>
		</div>
	);
};

export default FinanceSummaryCard;
