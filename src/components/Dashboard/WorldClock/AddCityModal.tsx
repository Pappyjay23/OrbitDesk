import { getCityLabel, getTimeZoneList, getZoneInfo } from "@/utils/timezone";
import { useMemo, useState } from "react";
import { IoClose } from "react-icons/io5";

interface AddCityModalProps {
	isOpen: boolean;
	onClose: () => void;
	onAddCity: (city: string) => void | Promise<void>;
	existingTimezones?: string[];
}

type ZoneOption = {
	timezone: string;
	label: string;
	offsetLabel: string;
	time24h: string;
	searchText: string;
};

const MAX_RESULTS = 80;

const AddCityModal = ({
	isOpen,
	onClose,
	onAddCity,
	existingTimezones = [],
}: AddCityModalProps) => {
	const [search, setSearch] = useState("");

	// Built locally from Intl.supportedValuesOf — no network request needed.
	const zoneOptions = useMemo<ZoneOption[]>(() => {
		const now = new Date();
		return getTimeZoneList().map((timezone) => {
			const label = getCityLabel(timezone);
			const info = getZoneInfo(timezone, now);
			return {
				timezone,
				label,
				offsetLabel: info.offsetLabel,
				time24h: info.time24h,
				searchText: `${label} ${timezone} ${info.offsetLabel}`.toLowerCase(),
			};
		});
	}, []);

	const existingSet = useMemo(
		() => new Set(existingTimezones),
		[existingTimezones]
	);

	const query = search.trim().toLowerCase();

	const filtered = useMemo(() => {
		if (!query) return zoneOptions.slice(0, MAX_RESULTS);
		const terms = query.split(/\s+/);
		return zoneOptions
			.filter((option) =>
				terms.every((term) => option.searchText.includes(term))
			)
			.slice(0, MAX_RESULTS);
	}, [query, zoneOptions]);

	if (!isOpen) return null;

	const close = () => {
		onClose();
		setSearch("");
	};

	return (
		<div
			onClick={close}
			className='fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 px-4'>
			<div
				onClick={(e) => e.stopPropagation()}
				className='bg-background text-foreground rounded-2xl p-6 w-full max-w-md shadow-lg border border-foreground/20 border-foreground-20 relative'>
				<button
					onClick={close}
					aria-label='Close add city dialog'
					className='absolute top-4 right-4 text-xl text-foreground/80 hover:text-foreground transition-colors cursor-pointer'>
					<IoClose />
				</button>

				<h2 className='text-lg font-bold mb-4'>Add New City</h2>

				<input
					type='text'
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					placeholder='Search city, timezone, or offset (e.g. London, GMT+1)'
					autoFocus
					className='w-full border border-foreground/30 rounded-xl p-3 text-sm focus:outline-none focus:border-foreground transition-all mb-2'
				/>
				<p className='text-[11px] text-foreground/60 mb-3'>
					{query
						? `${filtered.length} of ${zoneOptions.length} timezones shown`
						: `Showing ${Math.min(MAX_RESULTS, zoneOptions.length)} of ${zoneOptions.length} timezones — type to narrow down`}
				</p>

				<div className='max-h-60 overflow-y-auto space-y-2 scrollbar-thin scrollbar-thumb-foreground/30'>
					{filtered.length > 0 ? (
						filtered.map((option) => {
							const alreadyAdded = existingSet.has(option.timezone);
							return (
								<button
									key={option.timezone}
									type='button'
									disabled={alreadyAdded}
									onClick={() => {
										void onAddCity(option.timezone);
										close();
									}}
									className={`w-full text-left cursor-pointer border border-foreground/20 rounded-lg p-3 transition-all duration-300 ease-in-out disabled:cursor-not-allowed disabled:opacity-50 ${
										alreadyAdded
											? ""
											: "hover:bg-foreground hover:text-background"
									}`}>
									<div className='flex items-center justify-between gap-3'>
										<span className='font-semibold text-sm'>
											{option.label}
										</span>
										<span className='text-xs opacity-70 shrink-0'>
											{option.time24h} · {option.offsetLabel}
										</span>
									</div>
									<div className='flex items-center justify-between gap-3 text-[11px] opacity-70'>
										<span>{option.timezone}</span>
										{alreadyAdded && <span>Added</span>}
									</div>
								</button>
							);
						})
					) : (
						<p className='text-sm text-center text-foreground/60'>
							No results found.
						</p>
					)}
				</div>
			</div>
		</div>
	);
};

export default AddCityModal;
