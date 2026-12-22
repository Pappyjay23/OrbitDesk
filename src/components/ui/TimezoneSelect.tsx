import {
	getCityLabel,
	getTimeZoneList,
	getViewerTimeZone,
	getZoneAbbreviation,
	getZoneInfo,
} from "@/utils/timezone";
import { useEffect, useMemo, useRef, useState } from "react";
import { FiChevronDown, FiSearch } from "react-icons/fi";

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
	const rootRef = useRef<HTMLDivElement>(null);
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

	useEffect(() => {
		if (!open) return;
		const handlePointerDown = (event: PointerEvent) => {
			if (!rootRef.current?.contains(event.target as Node)) {
				setOpen(false);
				setQuery("");
			}
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setOpen(false);
				setQuery("");
			}
		};
		document.addEventListener("pointerdown", handlePointerDown);
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown);
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [open]);

	return (
		<div ref={rootRef} className='relative w-full'>
			<button
				type='button'
				id={id}
				aria-haspopup='listbox'
				aria-expanded={open}
				aria-label={label}
				onClick={() => setOpen((prev) => !prev)}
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

			{open && (
				<div className='mt-2 rounded-lg border border-foreground/20 bg-background p-2 shadow-xl'>
					<div className='relative'>
						<FiSearch className='pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-foreground/45' />
						<input
							autoFocus
							type='search'
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							placeholder='Search city or timezone'
							aria-label='Search timezones'
							className='w-full rounded-md border border-foreground/20 bg-foreground/5 py-1.5 pl-8 pr-2 text-xs outline-none transition-colors focus:border-foreground/50'
						/>
					</div>
					<div
						role='listbox'
						aria-label='Timezones'
						className='mt-2 max-h-48 overflow-y-auto pr-1'>
						{filtered.map((option) => {
							const active = option.tz === value;
							return (
								<button
									key={option.tz}
									type='button'
									role='option'
									aria-selected={active}
									onClick={() => {
										onChange(option.tz);
										setOpen(false);
										setQuery("");
									}}
									className={`flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-xs cursor-pointer transition-colors ${
										active
											? "bg-foreground font-semibold text-background"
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
				</div>
			)}
		</div>
	);
};

export default TimezoneSelect;
