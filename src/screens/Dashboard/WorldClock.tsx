import AddCityModal from "@/components/Dashboard/WorldClock/AddCityModal";
import DeleteCityModal from "@/components/Dashboard/WorldClock/DeleteCityModal";
import MeetingPlanner from "@/components/Dashboard/WorldClock/MeetingPlanner";
import LoadingScreen from "@/components/Loading/Loading";
import ClockTime from "@/components/ui/ClockTime";
import { UseTheme } from "@/context/ThemeContext";
import { UseWorldClock } from "@/context/WorldClockContext";
import useNetworkStatus from "@/hooks/useNetworkStatus";
import { useState } from "react";
import {
	FiBriefcase,
	FiCoffee,
	FiMapPin,
	FiRefreshCw,
} from "react-icons/fi";
import { FaThumbtack } from "react-icons/fa";
import { HiOutlinePlusCircle } from "react-icons/hi";
import { MdDeleteOutline } from "react-icons/md";
import { toast } from "sonner";

const WorldClockScreen = () => {
	const { isOnline } = useNetworkStatus();
	const { theme } = UseTheme();
	const isDark = theme === "dark";

	const [isModalOpen, setIsModalOpen] = useState(false);
	const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
	const [cityIdToBeDeleted, setCityIdToBeDeleted] = useState("");

	const {
		currentRegion,
		timeZones,
		isLoading,
		error,
		loadTimeZones,
		handleAddCity,
		handleDeleteCity,
		handleTogglePin,
	} = UseWorldClock();

	if (isLoading && timeZones.length === 0) return <LoadingScreen />;

	if (timeZones.length === 0) {
		return (
			<div className='flex flex-col items-center justify-center gap-4 h-full text-center'>
				<p className='font-bold text-lg'>World clock unavailable</p>
				<p className='text-sm text-foreground/70'>
					{error ?? "We couldn't load your cities right now."}
				</p>
				<button
					onClick={() => void loadTimeZones()}
					className='flex items-center gap-2 text-sm font-medium cursor-pointer bg-black text-white border-foreground border p-3 rounded-full active:scale-95 transition-all'>
					<FiRefreshCw />
					<span>Try again</span>
				</button>
			</div>
		);
	}

	return (
		<div className='pr-4 h-full'>
			{/* Top Section */}
			<div className='mb-4'>
				<h1 className='font-bold text-sm md:text-[1.5rem] xl:text-[2rem]'>
					{currentRegion?.date ?? ""}
				</h1>

				<div className='clock-container'>
					<div className='flex items-center justify-center gap-1 md:gap-2 whitespace-nowrap'>
						<h1 className='clock-display font-black leading-none'>
							<ClockTime value={currentRegion?.time ?? ""} />
						</h1>
						<span className='clock-ampm inline-block shrink-0 min-w-[1.5em] font-black'>
							{currentRegion?.ampm ?? ""}
						</span>
					</div>
				</div>

				<div className='flex flex-col md:flex-row justify-between md:items-center gap-3 mt-2'>
					<div className='flex flex-col'>
						<p className='font-bold text-xs md:text-sm'>Current City.</p>
						<div className='flex flex-wrap items-baseline gap-2'>
							<h1 className='font-bold text-[1.5rem] xl:text-[2rem]'>
								{currentRegion?.city ?? ""}
							</h1>
							{currentRegion && (
								<span className='text-xs md:text-sm font-medium text-foreground/70'>
									{currentRegion.offsetLabel} · Your current time
								</span>
							)}
						</div>
					</div>
					<button
						onClick={() => {
							if (!isOnline) {
								toast.info(
									"Cannot add cities while offline. Come back online!"
								);
								return;
							}
							setIsModalOpen(true);
						}}
						className='flex items-center justify-center gap-2 text-xs md:text-sm font-medium cursor-pointer bg-black text-white border-foreground border p-3 rounded-full w-fit h-fit active:scale-95 transition-all duration-500 ease-in-out md:min-w-[154px]'>
						<span>Add another city</span>
						<HiOutlinePlusCircle className='text-base' />
					</button>
				</div>
			</div>

			{error && (
				<div className='mb-4 flex items-center justify-between gap-3 rounded-lg border border-foreground/20 px-3 py-2 text-xs'>
					<span>{error}</span>
					<button
						onClick={() => void loadTimeZones()}
						className='flex items-center gap-1 font-semibold cursor-pointer shrink-0'>
						<FiRefreshCw />
						Retry
					</button>
				</div>
			)}

			{/* Meeting planner: shared working hours across all displayed cities */}
			<MeetingPlanner timeZones={timeZones} />

			{/* Timezone Cards */}
			<div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4'>
				{timeZones.map((zone) => (
					<div
						key={zone.id}
						data-city-id={zone.id}
						data-city-label={zone.city}
						data-city-card={zone.timezone}
						data-pinned={zone.pinned ? "true" : "false"}
						className={`p-4 pt-6 border border-foreground/25 border-foreground-25 rounded-lg flex flex-col gap-3 cursor-default relative ${
							zone.active || zone.pinned
								? "bg-foreground text-background font-bold"
								: "font-medium"
						} ${
							isDark
								? "shadow-[inset_0_2px_10px_rgba(255,255,255,0.10),0_2px_8px_rgba(0,0,0,0.16)]"
								: "shadow-lg"
						}`}>
						{!zone.active && (
							<div className='absolute top-3 right-4 flex items-center gap-2.5 text-[1.3rem]'>
								<button
									type='button'
									aria-label={
										zone.pinned
											? `Unpin ${zone.city} from Home`
											: `Pin ${zone.city} to Home`
									}
									aria-pressed={zone.pinned}
									className={`active:scale-90 transition-all duration-300 ease-in-out cursor-pointer ${
										zone.pinned
											? "text-background"
											: "text-foreground/55 hover:text-foreground"
									}`}
									onClick={() => void handleTogglePin(zone.id)}>
									{zone.pinned ? (
										<FaThumbtack className='text-base' />
									) : (
										<FiMapPin className='text-[1.2rem]' />
									)}
								</button>
								<button
									aria-label={`Remove ${zone.city}`}
									className='active:scale-90 transition-all duration-500 ease-in-out cursor-pointer'
									onClick={() => {
										setIsDeleteModalOpen(true);
										setCityIdToBeDeleted(zone.id);
									}}>
									<MdDeleteOutline className='cursor-pointer text-red-500' />
								</button>
							</div>
						)}
						<div className='flex justify-between items-center gap-5 text-sm min-h-[50px]'>
							<div className='min-w-0'>
								<h3 className='break-words'>{zone.city}</h3>
								{zone.pinned && (
									<span className='mt-1 inline-flex items-center gap-1 rounded-full bg-background/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider'>
										<FaThumbtack className='text-[9px]' />
										Pinned
									</span>
								)}
							</div>
							<p className='text-xs opacity-70 text-right'>{zone.timezone}</p>
						</div>

						<div className='flex justify-between items-center gap-3 text-sm'>
							<div className='flex items-end gap-1 whitespace-nowrap'>
								<h3 className='text-[2.5rem] md:text-[3rem] lg:text-[2.25rem] xl:text-[2.5rem] 2xl:text-[3rem] leading-none'>
									<ClockTime value={zone.time} />
								</h3>
								<span className='inline-block min-w-[1.6em] text-lg font-semibold mb-1'>
									{zone.ampm}
								</span>
							</div>
						</div>

						<div className='flex justify-between items-center gap-3 text-sm'>
							<span title={zone.date}>
								{zone.weekdayShort}, {zone.dateShort}
							</span>
							<span
								className='flex items-center gap-1'
								title={
									zone.isWorkingHours
										? "Local time is between 09:00 and 17:00"
										: "Local time is outside 09:00–17:00"
								}>
								{zone.isWorkingHours ? (
									<>
										<FiBriefcase />
										<span>Working hours</span>
									</>
								) : (
									<>
										<FiCoffee />
										<span>Off hours</span>
									</>
								)}
							</span>
						</div>

						<div className='flex justify-between items-center gap-3 text-xs opacity-70'>
							<span>{zone.offsetLabel}</span>
							<span>{zone.relativeToUser}</span>
						</div>
					</div>
				))}
			</div>

			<AddCityModal
				isOpen={isModalOpen}
				onClose={() => setIsModalOpen(false)}
				onAddCity={handleAddCity}
				existingPlaces={timeZones
					.filter((zone) => !zone.active)
					.map((zone) => ({ city: zone.city, timezone: zone.timezone }))}
			/>
			<DeleteCityModal
				isOpen={isDeleteModalOpen}
				onClose={() => setIsDeleteModalOpen(false)}
				onDeleteCity={handleDeleteCity}
				cityIdToBeDeleted={cityIdToBeDeleted}
			/>
		</div>
	);
};

export default WorldClockScreen;
