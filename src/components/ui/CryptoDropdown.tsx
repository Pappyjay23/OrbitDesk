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
import CryptoIcon from "./CryptoIcon";
import FloatingMenu from "./FloatingMenu";

interface Crypto {
	id: string;
	name: string;
	symbol: string;
	iconUrl: string;
}

interface CryptoDropdownProps {
	value: string;
	onChange: (id: string) => void;
	cryptos: Crypto[];
}

const CryptoDropdown = ({ value, onChange, cryptos }: CryptoDropdownProps) => {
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

	const filteredCryptos = useMemo(
		() =>
			cryptos.filter(
				(crypto) =>
					crypto.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
					crypto.symbol.toLowerCase().includes(searchTerm.toLowerCase())
			),
		[cryptos, searchTerm]
	);
	const safeActiveIndex = Math.min(
		activeIndex,
		Math.max(filteredCryptos.length - 1, 0)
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

	const selectCrypto = (id: string) => {
		onChange(id);
		closeMenu();
		dropdownRef.current
			?.querySelector<HTMLButtonElement>("button")
			?.focus({ preventScroll: true });
	};

	const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown") {
			event.preventDefault();
			if (filteredCryptos.length > 0) {
				setActiveIndex((safeActiveIndex + 1) % filteredCryptos.length);
			}
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			if (filteredCryptos.length > 0) {
				setActiveIndex(
					(safeActiveIndex - 1 + filteredCryptos.length) %
						filteredCryptos.length
				);
			}
		} else if (event.key === "Enter") {
			event.preventDefault();
			const choice = filteredCryptos[safeActiveIndex];
			if (choice) selectCrypto(choice.id);
		}
	};

	// Find the current crypto by ID
	const currentCrypto = cryptos.find((c) => c.id === value);
	const displaySymbol = currentCrypto?.symbol || value.toUpperCase();

	return (
		<div className='relative' ref={dropdownRef}>
			<button
				type='button'
				aria-haspopup='listbox'
				aria-expanded={isOpen}
				aria-controls={isOpen ? listboxId : undefined}
				onClick={handleToggle}
				className='flex items-center gap-2 border border-foreground/30 border-foreground-30 px-3 py-1.5 rounded-full shadow-sm hover:bg-foreground/5 hover:bg-foreground-5 transition-colors cursor-pointer'>
				<CryptoIcon symbol={displaySymbol} cryptos={cryptos} />
				<span className='text-xs md:text-sm font-light'>{displaySymbol}</span>
				<LuChevronDown
					className={`w-4 h-4 transition-all duration-500 ease-in-out ${
						isOpen ? "rotate-180" : "rotate-0"
					}`}
				/>
			</button>

			<FloatingMenu
				open={isOpen}
				anchorRef={dropdownRef}
				onClose={closeMenu}
				align='start'
				width={256}
				maxHeightCap={320}
				initialFocusRef={searchInputRef}>
				<div className='sticky top-0 z-10 border-b border-foreground/10 border-foreground-10 bg-background p-2'>
					<div className='flex items-center gap-2 px-3 py-1.5 border border-foreground/30 border-foreground-30 rounded-full'>
						<LuSearch className='w-4 h-4 text-foreground/50 text-foreground-50' />
						<input
							ref={searchInputRef}
							type='text'
							placeholder='Search crypto...'
							aria-label='Search cryptocurrencies'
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

				<div
					id={listboxId}
					role='listbox'
					aria-label='Cryptocurrencies'
					className='py-1'>
					{filteredCryptos.map((crypto, idx) => {
						const active = idx === safeActiveIndex;
						const selected = value === crypto.id;
						return (
							<button
								key={crypto.id}
								type='button'
								role='option'
								aria-selected={selected}
								data-active={active || undefined}
								ref={active ? activeOptionRef : undefined}
								onMouseEnter={() => setActiveIndex(idx)}
								onClick={() => selectCrypto(crypto.id)}
								className={`w-full flex items-center gap-3 px-4 py-2 transition-colors cursor-pointer ${
									selected
										? "bg-foreground/10 bg-foreground-10"
										: active
										? "bg-foreground/5 bg-foreground-5"
										: "hover:bg-foreground/5 hover:bg-foreground-5"
								}`}>
								<CryptoIcon symbol={crypto.symbol} cryptos={cryptos} />
								<span className='text-sm font-medium'>{crypto.name}</span>
								<span className='ml-auto text-xs text-foreground/60 text-foreground-60 uppercase'>
									{crypto.symbol}
								</span>
							</button>
						);
					})}
					{filteredCryptos.length === 0 && (
						<div className='px-4 py-8 text-center text-sm text-foreground/50 text-foreground-50'>
							No cryptocurrencies found
						</div>
					)}
				</div>
			</FloatingMenu>
		</div>
	);
};

export default CryptoDropdown;
