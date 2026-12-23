import { useTimezoneSearch } from "@/hooks/useTimezoneSearch";
import { isSameSavedPlace, type PlaceLabel } from "@/utils/cityPlaces";
import type { TimezoneSearchResult } from "@/utils/timezoneSearch";
import { Fragment, useState } from "react";
import { IoClose } from "react-icons/io5";

export type AddCitySelection = {
	timeZone: string;
	cityLabel?: string;
};

interface AddCityModalProps {
	isOpen: boolean;
	onClose: () => void;
	onAddCity: (selection: AddCitySelection) => void | Promise<void>;
	existingPlaces?: PlaceLabel[];
}

const resultGroupLabel = (result: TimezoneSearchResult): string => {
	if (result.kind === "city") return "Cities & regions";
	if (result.kind === "country") return "Countries";
	return "Time zones";
};

const AddCityModal = ({
	isOpen,
	onClose,
	onAddCity,
	existingPlaces = [],
}: AddCityModalProps) => {
	const [search, setSearch] = useState("");
	const [displayName, setDisplayName] = useState("");
	const { results, cityIndexLoading, cityIndexError } = useTimezoneSearch(
		search,
		isOpen
	);

	const query = search.trim();
	const customLabel = displayName.trim();

	if (!isOpen) return null;

	const close = () => {
		onClose();
		setSearch("");
		setDisplayName("");
	};

	const handleSelect = (result: TimezoneSearchResult) => {
		const cityLabel = customLabel || result.cityLabel;
		void onAddCity({ timeZone: result.timeZone, cityLabel });
		close();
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
					placeholder='Search city, state, country, timezone or GMT offset'
					aria-label='Search cities or timezones'
					autoFocus
					className='w-full border border-foreground/30 rounded-xl p-3 text-sm focus:outline-none focus:border-foreground transition-all'
				/>
				<p className='mt-2 text-[11px] text-foreground/60'>
					{query
						? `${results.length} ${results.length === 1 ? "result" : "results"} — places sharing a time zone can be added separately`
						: "Popular cities and time zones — search for any city, country or offset"}
				</p>
				{cityIndexLoading && query !== "" && (
					<p className='mt-1 text-[11px] text-foreground/50'>
						Looking up cities…
					</p>
				)}
				{cityIndexError && query !== "" && (
					<p className='mt-1 text-[11px] text-foreground/50'>
						City lookup unavailable — search a country, time zone or offset.
					</p>
				)}
				<label className='mt-3 flex flex-col gap-1'>
					<span className='text-[11px] font-medium text-foreground/65'>
						Display name (optional)
					</span>
					<input
						type='text'
						value={displayName}
						onChange={(e) => setDisplayName(e.target.value)}
						placeholder='e.g. Client — Cincinnati'
						aria-label='Optional city display name'
						className='w-full border border-foreground/20 bg-foreground/5 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-foreground/50 transition-all'
					/>
				</label>

				<div className='mt-3 max-h-64 overflow-y-auto overscroll-contain space-y-1'>
					{results.length > 0 ? (
						results.map((result, idx) => {
							const effectiveLabel = customLabel || result.cityLabel;
							const alreadyAdded = existingPlaces.some((place) =>
								isSameSavedPlace(place, {
									city: effectiveLabel,
									timezone: result.timeZone,
								})
							);
							const sameZonePlace = alreadyAdded
								? undefined
								: existingPlaces.find(
										(place) => place.timezone === result.timeZone
								  );
							const previous = idx > 0 ? results[idx - 1] : null;
							const showGroup =
								!previous || previous.kind !== result.kind;
							return (
								<Fragment
									key={`${result.kind}-${result.timeZone}-${result.label}-${idx}`}>
									{showGroup && (
										<p className='px-1 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-foreground/45'>
											{resultGroupLabel(result)}
										</p>
									)}
									<button
										type='button'
										disabled={alreadyAdded}
										onClick={() => handleSelect(result)}
										className={`w-full text-left cursor-pointer border border-foreground/20 rounded-lg p-3 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
											alreadyAdded
												? ""
												: "hover:bg-foreground hover:text-background"
										}`}>
										<div className='flex items-center justify-between gap-3'>
											<span className='min-w-0'>
												<span className='block truncate font-semibold text-sm'>
													{result.label}
												</span>
												{result.detail && (
													<span className='block truncate text-[11px] opacity-70'>
														{result.detail}
													</span>
												)}
											</span>
											<span className='text-xs opacity-70 shrink-0 text-right'>
												<span className='block font-medium'>
													{result.localTime} · {result.offsetLabel}
												</span>
												<span className='block text-[10px]'>
													{result.longName} · {result.abbreviation}
												</span>
											</span>
										</div>
										<div className='mt-1 flex items-center justify-between gap-3 text-[10px] opacity-60'>
											<span className='truncate'>{result.timeZone}</span>
											{alreadyAdded ? (
												<span>Added</span>
											) : sameZonePlace ? (
												<span className='shrink-0 text-right'>
													Same zone as {sameZonePlace.city}
												</span>
											) : null}
										</div>
									</button>
								</Fragment>
							);
						})
					) : (
						<p className='px-2 py-4 text-xs text-center leading-relaxed text-foreground/60'>
							{cityIndexLoading
								? "Looking up cities and time zones…"
								: query
								? `No matches for “${query}”. Try a city, state/region, country, time zone name (e.g. Eastern Time), abbreviation (EST) or GMT offset (GMT-5).`
								: "No time zones available."}
						</p>
					)}
				</div>
			</div>
		</div>
	);
};

export default AddCityModal;
