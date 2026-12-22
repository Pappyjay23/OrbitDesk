import {
	getCityLabel,
	getTimeZoneList,
	getViewerTimeZone,
	getZoneAbbreviation,
	getZoneInfo,
} from "@/utils/timezone";
import {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
	type KeyboardEvent,
} from "react";
import { FiChevronDown, FiSearch } from "react-icons/fi";
import FloatingMenu from "./FloatingMenu";

type ZoneOption = {
	tz: string;
	label: string;
	abbr: string;
	offsetLabel: string;
	offsetMinutes: number;
	searchText: string;
};

const formatDetail = (option: ZoneOption) =>
	option.tz === "UTC"
		? "UTC"
		: option.abbr === option.offsetLabel
		? option.abbr
		: `${option.abbr} · ${option.offsetLabel}`;

const formatOptionLabel = (option: ZoneOption) => {
	const detail = formatDetail(option);
	return detail.toLowerCase() === option.label.toLowerCase()
		? option.label
		: `${option.label} — ${detail}`;
};

interface TimezoneSelectProps {
	value: string;
	onChange: (timeZone: string) => void;
	id?: string;
	label?: string;
}

const TimezoneSelect = ({
	value,
	onChange,
	id = "timezone",
	label = "Timezone",
}: TimezoneSelectProps) => {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [activeIndex, setActiveIndex] = useState(0);
	const rootRef = useRef<HTMLDivElement>(null);
	const activeOptionRef = useRef<HTMLButtonElement | null>(null);
	const searchInputRef = useRef<HTMLInputElement>(null);
	const listboxId = useId();
	const viewerZone = useMemo(() => getViewerTimeZone(), []);

	const options = useMemo<ZoneOption[]>(() => {
		const now = new Date();
		return getTimeZoneList()
			.map((tz) => {
				const labelText = tz === "UTC" ? "UTC" : getCityLabel(tz);
				const info = getZoneInfo(tz, now, tz);
				const abbr = getZoneAbbreviation(tz, now);
				return {
					tz,
					label: labelText,
					abbr,
					offsetLabel: info.offsetLabel,
					offsetMinutes: info.offsetMinutes,
					searchText:
						`${labelText} ${tz} ${abbr} ${info.offsetLabel}`.toLowerCase(),
				};
			})
			.sort((a, b) => {
				if (a.tz === viewerZone) return -1;
				if (b.tz === viewerZone) return 1;
				if (a.tz === "UTC") return -1;
				if (b.tz === "UTC") return 1;
				return (
					a.offsetMinutes - b.offsetMinutes || a.label.localeCompare(b.label)
				);
			});
	}, [viewerZone]);

	const selected = options.find((option) => option.tz === value);

	const filtered = useMemo(() => {
		const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
		if (terms.length === 0) return options;
		return options.filter((option) =>
			terms.every((term) => option.searchText.includes(term))
		);
	}, [options, query]);
	const safeActiveIndex = Math.min(
		activeIndex,
		Math.max(filtered.length - 1, 0)
	);

	const closeMenu = useCallback(() => {
		setOpen(false);
		setQuery("");
		setActiveIndex(0);
	}, []);

	useEffect(() => {
		if (!open) return;
		activeOptionRef.current?.scrollIntoView({ block: "nearest" });
	}, [activeIndex, open]);

	const selectZone = (timeZone: string) => {
		onChange(timeZone);
		closeMenu();
		document.getElementById(id)?.focus({ preventScroll: true });
	};

	const handleToggle = () => {
		if (open) {
			closeMenu();
			return;
		}
		const selectedIndex = options.findIndex((option) => option.tz === value);
		setQuery("");
		setActiveIndex(Math.max(selectedIndex, 0));
		setOpen(true);
	};

	const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			if (!open) {
				const selectedIndex = options.findIndex(
					(option) => option.tz === value
				);
				setQuery("");
				setActiveIndex(Math.max(selectedIndex, 0));
				setOpen(true);
			}
		}
	};

	const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown") {
			event.preventDefault();
			if (filtered.length > 0) {
				setActiveIndex((safeActiveIndex + 1) % filtered.length);
			}
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			if (filtered.length > 0) {
				setActiveIndex(
					(safeActiveIndex - 1 + filtered.length) % filtered.length
				);
			}
		} else if (event.key === "Enter") {
			event.preventDefault();
			const choice = filtered[safeActiveIndex];
			if (choice) selectZone(choice.tz);
		}
	};

	return (
		<div ref={rootRef} className='relative w-full'>
			<button
				type='button'
				id={id}
				aria-haspopup='listbox'
				aria-expanded={open}
				aria-controls={open ? listboxId : undefined}
				aria-label={label}
				onClick={handleToggle}
				onKeyDown={handleTriggerKeyDown}
				className='flex w-full items-center justify-between gap-2 rounded-[4px] border border-foreground/30 bg-background px-3 py-2 text-left text-sm cursor-pointer transition-colors hover:border-foreground/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40'>
				<span className='min-w-0 truncate'>
					{selected ? formatOptionLabel(selected) : value}
				</span>
				<FiChevronDown
					className={`shrink-0 text-foreground/60 transition-transform duration-200 ${
						open ? "rotate-180" : ""
					}`}
				/>
			</button>

			<FloatingMenu
				open={open}
				anchorRef={rootRef}
				onClose={closeMenu}
				align='start'
				width='anchor'
				maxHeightCap={280}
				initialFocusRef={searchInputRef}>
				<div className='sticky top-0 z-10 border-b border-foreground/10 bg-background p-2'>
					<div className='relative'>
						<FiSearch className='pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-foreground/45' />
						<input
							ref={searchInputRef}
							type='search'
							value={query}
							onChange={(event) => {
								setQuery(event.target.value);
								setActiveIndex(0);
							}}
							onKeyDown={handleSearchKeyDown}
							placeholder='Search city or timezone'
							aria-label='Search timezones'
							aria-controls={listboxId}
							className='w-full rounded-md border border-foreground/20 bg-foreground/5 py-1.5 pl-8 pr-2 text-xs outline-none transition-colors focus:border-foreground/50'
						/>
					</div>
				</div>
				<div
					id={listboxId}
					role='listbox'
					aria-label='Timezones'
					className='p-2 pt-1'>
					{filtered.map((option, idx) => {
						const active = idx === safeActiveIndex;
						const selectedOption = option.tz === value;
						return (
							<button
								key={option.tz}
								type='button'
								role='option'
								aria-selected={selectedOption}
								data-active={active || undefined}
								ref={active ? activeOptionRef : undefined}
								onMouseEnter={() => setActiveIndex(idx)}
								onClick={() => selectZone(option.tz)}
								className={`flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-xs cursor-pointer transition-colors ${
									selectedOption
										? "bg-foreground font-semibold text-background"
										: active
										? "bg-foreground/10"
										: "hover:bg-foreground/10"
								}`}>
								<span className='min-w-0 truncate'>{option.label}</span>
								<span className='shrink-0 text-[10px] opacity-70'>
									{option.tz === viewerZone
										? "your time"
										: formatDetail(option)}
								</span>
							</button>
						);
					})}
					{filtered.length === 0 && (
						<p className='px-2 py-3 text-xs text-foreground/55'>
							No timezones match “{query}”.
						</p>
					)}
				</div>
			</FloatingMenu>
		</div>
	);
};

export default TimezoneSelect;
