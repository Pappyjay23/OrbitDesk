import {
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
	type KeyboardEvent,
} from "react";
import { LuChevronDown } from "react-icons/lu";
import FloatingMenu from "./FloatingMenu";

const defaultData = [
	{ id: 1, name: "January" },
	{ id: 2, name: "February" },
	{ id: 3, name: "March" },
	{ id: 4, name: "April" },
	{ id: 5, name: "May" },
	{ id: 6, name: "June" },
	{ id: 7, name: "July" },
	{ id: 8, name: "August" },
	{ id: 9, name: "September" },
	{ id: 10, name: "October" },
	{ id: 11, name: "November" },
	{ id: 12, name: "December" },
];

interface Option {
	id: number;
	name: string;
}

interface SelectDropdownProps {
	value: string;
	onChange: (value: string) => void;
	options?: Option[];
	className?: string;
	isRounded?: boolean;
}

const SelectDropdown = ({
	value,
	onChange,
	options = defaultData,
	className,
	isRounded = true,
}: SelectDropdownProps) => {
	const [isOpen, setIsOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(0);
	const dropdownRef = useRef<HTMLDivElement>(null);
	const activeOptionRef = useRef<HTMLButtonElement | null>(null);
	const listboxId = useId();

	const closeMenu = useCallback(() => {
		setIsOpen(false);
		setActiveIndex(0);
	}, []);

	const selectedIndex = Math.max(
		0,
		options.findIndex((option) => option.name === value)
	);
	const safeActiveIndex = Math.min(
		activeIndex,
		Math.max(options.length - 1, 0)
	);

	useEffect(() => {
		if (!isOpen) return;
		activeOptionRef.current?.scrollIntoView({ block: "nearest" });
	}, [activeIndex, isOpen]);

	const handleSelectChange = (id: number) => {
		const selectedOption = options.find((option) => option.id === id);
		if (selectedOption) {
			onChange(selectedOption.name);
			closeMenu();
			dropdownRef.current
				?.querySelector<HTMLButtonElement>("button")
				?.focus({ preventScroll: true });
		}
	};

	const openMenu = () => {
		setActiveIndex(selectedIndex);
		setIsOpen(true);
	};

	const handleToggle = () => {
		if (isOpen) {
			closeMenu();
		} else {
			openMenu();
		}
	};

	const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			if (!isOpen) {
				openMenu();
				return;
			}
			if (options.length === 0) return;
			const delta = event.key === "ArrowDown" ? 1 : -1;
			setActiveIndex((prev) => {
				const start = Math.min(prev, options.length - 1);
				return (start + delta + options.length) % options.length;
			});
		} else if (isOpen && event.key === "Home") {
			event.preventDefault();
			setActiveIndex(0);
		} else if (isOpen && event.key === "End") {
			event.preventDefault();
			setActiveIndex(Math.max(options.length - 1, 0));
		} else if (isOpen && (event.key === "Enter" || event.key === " ")) {
			event.preventDefault();
			const option = options[safeActiveIndex];
			if (option) handleSelectChange(option.id);
		}
	};

	const selectedValue = value;

	return (
		<div className={`relative ${className ?? ""}`} ref={dropdownRef}>
			<button
				type='button'
				aria-haspopup='listbox'
				aria-expanded={isOpen}
				aria-controls={isOpen ? listboxId : undefined}
				onClick={handleToggle}
				onKeyDown={handleTriggerKeyDown}
				className={`flex items-center justify-between gap-2 border border-foreground/30 border-foreground-30 px-3 py-1.5 ${isRounded ? "rounded-full" : "rounded-sm"}  shadow-sm hover:bg-foreground/5 hover:bg-foreground-5 transition-colors cursor-pointer w-full`}>
				<span className='text-xs md:text-sm font-light'>{selectedValue}</span>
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
				width='anchor'
				minWidth={100}
				maxHeightCap={240}>
				<div
					id={listboxId}
					role='listbox'
					aria-label={selectedValue ? `${selectedValue} options` : "Options"}
					className='py-1'>
					{options.length === 0 ? (
						<div className='px-4 py-8 text-center text-sm text-foreground/50 text-foreground-50'>
							No data found.
						</div>
					) : (
						options.map((opt, idx) => {
							const active = idx === safeActiveIndex;
							const selected = selectedValue === opt.name;
							return (
								<button
									key={opt.id}
									type='button'
									role='option'
									aria-selected={selected}
									data-active={active || undefined}
									ref={active ? activeOptionRef : undefined}
									onMouseEnter={() => setActiveIndex(idx)}
									onClick={() => handleSelectChange(opt.id)}
									className={`w-full flex items-center gap-3 px-4 py-2 transition-colors cursor-pointer ${
										selected
											? "bg-foreground/10 bg-foreground-10"
											: active
											? "bg-foreground/5 bg-foreground-5"
											: "hover:bg-foreground/5 hover:bg-foreground-5"
									}`}>
									<span className='text-xs md:text-sm font-light'>
										{opt.name}
									</span>
								</button>
							);
						})
					)}
				</div>
			</FloatingMenu>
		</div>
	);
};

export default SelectDropdown;
