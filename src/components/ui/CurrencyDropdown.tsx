import type { Currency } from "@/context/CurrencyContext";
import {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
	type KeyboardEvent,
} from "react";
import { LuChevronDown, LuSearch } from "react-icons/lu";
import Flag from "./Flag";
import FloatingMenu from "./FloatingMenu";

interface CurrencyDropdownProps {
	value: string;
	onChange: (value: string) => void;
	currencies: Currency[];
	isLeft?: boolean;
}
const CurrencyDropdown = ({
	value,
	onChange,
	currencies,
	isLeft = true,
}: CurrencyDropdownProps) => {
	const [isOpen, setIsOpen] = useState(false);
	const [searchTerm, setSearchTerm] = useState("");
	const [activeIndex, setActiveIndex] = useState(0);
	const dropdownRef = useRef<HTMLDivElement>(null);
	const activeOptionRef = useRef<HTMLButtonElement | null>(null);
	const searchInputRef = useRef<HTMLInputElement>(null);
	const listboxId = useId();

	const closeMenu = useCallback(() => {
		setIsOpen(false);
		setSearchTerm("");
		setActiveIndex(0);
	}, []);

	useEffect(() => {
		if (!isOpen) return;
		activeOptionRef.current?.scrollIntoView({ block: "nearest" });
	}, [activeIndex, isOpen]);

	const filteredCurrencies = useMemo(
		() =>
			currencies.filter((currency) =>
				currency.name.toLowerCase().includes(searchTerm.toLowerCase())
			),
		[currencies, searchTerm]
	);
	const safeActiveIndex = Math.min(
		activeIndex,
		Math.max(filteredCurrencies.length - 1, 0)
	);

	const handleToggle = () => {
		if (isOpen) {
			closeMenu();
		} else {
			setSearchTerm("");
			setActiveIndex(0);
			setIsOpen(true);
		}
	};

	const selectCurrency = (currency: string) => {
		onChange(currency);
		closeMenu();
		dropdownRef.current
			?.querySelector<HTMLButtonElement>("button")
			?.focus({ preventScroll: true });
	};

	const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown") {
			event.preventDefault();
			if (filteredCurrencies.length > 0) {
				setActiveIndex((safeActiveIndex + 1) % filteredCurrencies.length);
			}
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			if (filteredCurrencies.length > 0) {
				setActiveIndex(
					(safeActiveIndex - 1 + filteredCurrencies.length) %
						filteredCurrencies.length
				);
			}
		} else if (event.key === "Enter") {
			event.preventDefault();
			const choice = filteredCurrencies[safeActiveIndex];
			if (choice) selectCurrency(choice.name);
		}
	};

	return (
		<div className='relative' ref={dropdownRef}>
			<button
				type='button'
				aria-haspopup='listbox'
				aria-expanded={isOpen}
				aria-controls={isOpen ? listboxId : undefined}
				onClick={handleToggle}
				className='flex items-center gap-2 border border-foreground/30 border-foreground-30 px-3 py-1.5 rounded-full shadow-sm hover:bg-foreground/5 hover:bg-foreground-5 transition-colors cursor-pointer'>
				<Flag currencyCode={value} />
				<span className='text-xs md:text-sm font-light'>{value}</span>
				<span>
					<LuChevronDown
						className={`w-4 h-4 transition-all duration-500 ease-in-out ${
							isOpen ? "rotate-180" : "rotate-0"
						}`}
					/>
				</span>
			</button>

			<FloatingMenu
				open={isOpen}
				anchorRef={dropdownRef}
				onClose={closeMenu}
				align={isLeft ? "start" : "end"}
				width={256}
				maxHeightCap={320}
				initialFocusRef={searchInputRef}>
				<div className='sticky top-0 z-10 border-b border-foreground/10 border-foreground-10 bg-background p-2'>
					<div className='flex items-center gap-2 px-3 py-1.5 border border-foreground/30 border-foreground-30 rounded-full'>
						<LuSearch className='w-4 h-4 text-foreground/50 text-foreground-50' />
						<input
							ref={searchInputRef}
							type='text'
							placeholder='Search currency...'
							aria-label='Search currencies'
							aria-controls={listboxId}
							value={searchTerm}
							onChange={(e) => {
								setSearchTerm(e.target.value);
								setActiveIndex(0);
							}}
							onKeyDown={handleSearchKeyDown}
							className='flex-1 bg-transparent outline-none text-sm'
						/>
					</div>
				</div>
				<div id={listboxId} role='listbox' aria-label='Currencies' className='py-1'>
					{filteredCurrencies.map((currency, idx) => {
						const active = idx === safeActiveIndex;
						const selected = value === currency.name;
						return (
							<button
								key={currency.name}
								type='button'
								role='option'
								aria-selected={selected}
								data-active={active || undefined}
								ref={active ? activeOptionRef : undefined}
								onMouseEnter={() => setActiveIndex(idx)}
								onClick={() => selectCurrency(currency.name)}
								className={`w-full flex items-center gap-3 px-4 py-2 transition-colors cursor-pointer ${
									selected
										? "bg-foreground/10 bg-foreground-10"
										: active
										? "bg-foreground/5 bg-foreground-5"
										: "hover:bg-foreground/5 hover:bg-foreground-5"
								}`}>
								<Flag currencyCode={currency.name} />
								<span className='text-sm font-medium'>{currency.name}</span>
							</button>
						);
					})}
					{filteredCurrencies.length === 0 && (
						<div className='px-4 py-8 text-center text-sm text-foreground/50 text-foreground-50'>
							No currencies found
						</div>
					)}
				</div>
			</FloatingMenu>
		</div>
	);
};

export default CurrencyDropdown;
