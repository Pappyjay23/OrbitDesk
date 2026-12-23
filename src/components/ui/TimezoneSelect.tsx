import { useTimezoneSearch } from "@/hooks/useTimezoneSearch";
import {
	getCityLabel,
	getViewerTimeZone,
	getZoneAbbreviation,
	getZoneInfo,
} from "@/utils/timezone";
import type { TimezoneSearchResult } from "@/utils/timezoneSearch";
import {
	Fragment,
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

const formatSelectedZone = (timeZone: string): string => {
	const tz = timeZone || getViewerTimeZone();
	const now = new Date();
	const label = tz === "UTC" ? "UTC" : getCityLabel(tz);
	const abbr = getZoneAbbreviation(tz, now);
	const offsetLabel = getZoneInfo(tz, now, tz).offsetLabel;
	const detail =
		tz === "UTC"
			? "UTC"
			: abbr.toLowerCase() === offsetLabel.toLowerCase()
			? abbr
			: `${abbr} · ${offsetLabel}`;
	return detail.toLowerCase() === label.toLowerCase()
		? label
		: `${label} — ${detail}`;
};

const resultGroupLabel = (result: TimezoneSearchResult): string => {
	if (result.kind === "city") return "Cities & regions";
	if (result.kind === "country") return "Countries";
	return "Time zones";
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
	const { results, cityIndexLoading, cityIndexError } = useTimezoneSearch(
		query,
		open
	);
	const selectedLabel = useMemo(() => formatSelectedZone(value), [value]);
	const safeActiveIndex = Math.min(
		activeIndex,
		Math.max(results.length - 1, 0)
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

	const selectResult = (result: TimezoneSearchResult) => {
		onChange(result.timeZone);
		closeMenu();
		document.getElementById(id)?.focus({ preventScroll: true });
	};

	const handleToggle = () => {
		if (open) {
			closeMenu();
			return;
		}
		setQuery("");
		setActiveIndex(0);
		setOpen(true);
	};

	const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			if (!open) {
				setQuery("");
				setActiveIndex(0);
				setOpen(true);
			}
		}
	};

	const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown") {
			event.preventDefault();
			if (results.length > 0) {
				setActiveIndex((safeActiveIndex + 1) % results.length);
			}
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			if (results.length > 0) {
				setActiveIndex(
					(safeActiveIndex - 1 + results.length) % results.length
				);
			}
		} else if (event.key === "Enter") {
			event.preventDefault();
			const choice = results[safeActiveIndex];
			if (choice) selectResult(choice);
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
				<span className='min-w-0 truncate'>{selectedLabel}</span>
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
				maxHeightCap={300}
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
							placeholder='Search city, country, timezone or GMT offset'
							aria-label='Search timezones'
							aria-controls={listboxId}
							className='w-full rounded-md border border-foreground/20 bg-foreground/5 py-1.5 pl-8 pr-2 text-xs outline-none transition-colors focus:border-foreground/50'
						/>
					</div>
					{cityIndexLoading && query.trim() !== "" && (
						<p className='mt-1.5 px-1 text-[10px] text-foreground/50'>
							Looking up cities…
						</p>
					)}
					{cityIndexError && query.trim() !== "" && (
						<p className='mt-1.5 px-1 text-[10px] text-foreground/50'>
							City lookup unavailable — search a country, time zone or offset.
						</p>
					)}
				</div>
				<div
					id={listboxId}
					role='listbox'
					aria-label='Timezones'
					className='py-1'>
					{results.map((result, idx) => {
						const active = idx === safeActiveIndex;
						const selectedZone = result.timeZone === value;
						const previous = idx > 0 ? results[idx - 1] : null;
						const showGroup = !previous || previous.kind !== result.kind;
						return (
							<Fragment
								key={`${result.kind}-${result.timeZone}-${result.label}-${idx}`}>
								{showGroup && (
									<p
										role='presentation'
										className='px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-foreground/45'>
										{resultGroupLabel(result)}
									</p>
								)}
								<button
									type='button'
									role='option'
									aria-selected={selectedZone}
									data-active={active || undefined}
									ref={active ? activeOptionRef : undefined}
									onMouseEnter={() => setActiveIndex(idx)}
									onClick={() => selectResult(result)}
									className={`flex w-full flex-col gap-0.5 px-3 py-2 text-left transition-colors cursor-pointer ${
										selectedZone
											? "bg-foreground/10"
											: active
											? "bg-foreground/5"
											: "hover:bg-foreground/5"
									}`}>
									<span className='flex w-full items-start justify-between gap-3'>
										<span className='min-w-0'>
											<span className='block truncate text-xs font-semibold'>
												{result.label}
											</span>
											{result.detail && (
												<span className='block truncate text-[10px] text-foreground/60'>
													{result.detail}
												</span>
											)}
										</span>
										<span className='shrink-0 text-right text-[10px] text-foreground/60'>
											<span className='block font-medium text-foreground/80'>
												{result.localTime} · {result.offsetLabel}
											</span>
											<span className='block'>
												{result.longName} · {result.abbreviation}
											</span>
										</span>
									</span>
									<span className='block truncate text-[10px] text-foreground/40'>
										{result.timeZone}
									</span>
								</button>
							</Fragment>
						);
					})}
					{results.length === 0 && (
						<p className='px-3 py-4 text-xs leading-relaxed text-foreground/55'>
							{cityIndexLoading
								? "Looking up cities and time zones…"
								: `No matches for “${query.trim()}”. Try a city, state/region, country, time zone name (e.g. Eastern Time), abbreviation (EST) or GMT offset (GMT-5).`}
						</p>
					)}
				</div>
			</FloatingMenu>
		</div>
	);
};

export default TimezoneSelect;
