import { IoClose } from "react-icons/io5";
import type { TransactionTypeWithIcon } from "./FinanceTransactions";
import { UseFinance } from "@/context/FinanceContext";
import { currencySymbols } from "@/utils/constants";
import { formatMoney, normalizeTransactionCurrency } from "@/utils/currency";
import { formatReadableBalance } from "@/utils";

const SingleTransactionModal = ({
	isOpen,
	onClose,
	selectedTransaction,
}: {
	isOpen: boolean;
	onClose: () => void;
	selectedTransaction: TransactionTypeWithIcon | null;
}) => {
	const { globalFinanceCurrency, convertAmount } = UseFinance();

	const originalCurrency = selectedTransaction
		? normalizeTransactionCurrency(selectedTransaction.currency)
		: null;
	const converted = selectedTransaction
		? convertAmount(selectedTransaction.amount, originalCurrency)
		: null;
	const shownAmount = converted ?? selectedTransaction?.amount ?? 0;
	const shownCurrency =
		converted === null && originalCurrency
			? originalCurrency
			: globalFinanceCurrency.toUpperCase();
	const shownSymbol =
		currencySymbols[shownCurrency] ?? `${shownCurrency} `;
	const showOriginal =
		Boolean(originalCurrency) &&
		originalCurrency !== shownCurrency &&
		converted !== null;

	const transactionDetails: Record<string, string | undefined> = {
		"Transaction Type": selectedTransaction?.transactionType,
		Amount: selectedTransaction
			? formatMoney(shownAmount, shownCurrency)
			: undefined,
		...(showOriginal
			? {
					"Original amount": formatMoney(
						selectedTransaction?.amount ?? 0,
						originalCurrency ?? shownCurrency
					),
			  }
			: {}),
		Category: selectedTransaction?.category.split("_").join(" "),
		Date: selectedTransaction?.date,
		Time: selectedTransaction?.time,
	};

	if (!isOpen) return null;
	return (
		<div
			onClick={onClose}
			className='fixed inset-0 bg-black/50 backdrop-blur-sm flex justify-center items-center z-[999]'>
			<div
				onClick={(e) => e.stopPropagation()}
				className='bg-background/90 bg-background-90 rounded-2xl border border-foreground/20 border-foreground-20 w-[90%] max-w-md p-4 shadow-lg text-foreground relative z-[1000]'>
				{/* Close Button */}
				<button
					onClick={onClose}
					aria-label='Close transaction details'
					className='absolute top-3 right-3 text-foreground/60 text-foreground-60 hover:text-foreground transition-all cursor-pointer'>
					<IoClose size={22} />
				</button>
				<div className='flex flex-col items-center gap-2'>
					<div className='p-2 rounded-[10px] bg-foreground w-15 h-15 flex items-center justify-center'>
						<span className='text-background text-4xl'>
							{selectedTransaction?.icon}
						</span>
					</div>
					<p
						className={`text-[2.2rem] font-bold text-center ${
							selectedTransaction?.transactionType === "income"
								? "text-success"
								: "text-destructive"
						}`}>
						{selectedTransaction?.transactionType === "income" ? "+" : "-"}
						{shownSymbol}
						{formatReadableBalance(shownAmount, true)}
					</p>
					<p className='text-sm text-center w-[90%] max-h-[70px] overflow-auto'>
						{selectedTransaction?.description}
					</p>
					{converted === null && originalCurrency && originalCurrency !== globalFinanceCurrency.toUpperCase() && (
						<p className='text-[11px] text-foreground/60'>
							Exchange rate unavailable — showing the original amount.
						</p>
					)}
				</div>
				<div className='border-foreground/15 border-foreground-15 text-sm px-4 border mt-4 rounded-[5px] flex flex-col gap-2'>
					{Object.entries(transactionDetails)
						.filter(([, value]) => Boolean(value))
						.map(([key, value], i, entries) => (
							<div
								key={key}
								className={`flex justify-between ${
									entries.length - 1 !== i &&
									"border-b border-foreground/15 border-foreground-15"
								} py-3`}>
								<p className='text-foreground/70 text-foreground-70'>{key}:</p>
								<p className='font-medium capitalize'>{value}</p>
							</div>
						))}
				</div>
			</div>
		</div>
	);
};

export default SingleTransactionModal;
