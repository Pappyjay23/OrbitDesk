import ClockTime from "@/components/ui/ClockTime";
import Skeleton from "@/components/ui/Skeleton";
import { UseWorldClock } from "@/context/WorldClockContext";
import { getPinnedCities } from "@/utils/cityPins";
import { FaThumbtack } from "react-icons/fa";
import { FiBriefcase, FiCoffee, FiMapPin } from "react-icons/fi";
import { IoIosArrowRoundForward } from "react-icons/io";
import { Link } from "react-router-dom";

const MiniWorldClock = () => {
	const { currentRegion, timeZones } = UseWorldClock();
	const pinnedCities = getPinnedCities(timeZones);

	return (
		<div className='flex flex-col gap-4 md:flex-row md:flex-wrap md:items-stretch md:gap-5'>
			<div className='flex flex-col justify-center'>
				<div>
					<div className='flex items-center gap-2'>
						<p className='font-bold text-xs'>Current City:</p>
						<h1 className='font-bold'>{currentRegion?.city ?? ""}</h1>
					</div>
					<h1 className='font-bold text-base md:text-[1.2rem]'>
						{currentRegion?.date ?? ""}
					</h1>
					{currentRegion && (
						<p className='text-xs text-foreground/70'>
							{currentRegion.offsetLabel} · Your current time
						</p>
					)}
				</div>
				<div
					data-home-clock='current'
					className='flex items-center gap-2 whitespace-nowrap'>
					{/* Fixed-slot digits: proportional Satoshi glyphs, zero layout shift.
					    Fluid on small screens so HH:MM:SS + AM/PM stays inside the card. */}
					<h1 className='font-black text-[clamp(1.75rem,11vw,3.2rem)] md:text-[4rem] leading-none'>
						<ClockTime value={currentRegion?.time ?? ""} />
					</h1>
					<span className='inline-block min-w-[1.5em] text-[clamp(0.8rem,3.2vw,1rem)] md:text-[1.5rem] font-black'>
						{currentRegion?.ampm ?? ""}
					</span>
				</div>
			</div>
			{pinnedCities.map((zone) => (
				<div
					key={zone.id}
					data-city-id={zone.id}
					data-city-label={zone.city}
					data-city-card={zone.timezone}
					data-pinned={zone.pinned ? "true" : "false"}
					className={`p-4 pt-6 border border-foreground/20 border-foreground-20 rounded-lg flex flex-col justify-between gap-4 cursor-default relative w-full md:w-fit md:min-w-[15rem] md:shrink-0 ${
						zone.pinned
							? "bg-foreground text-background font-bold"
							: "font-medium"
					}`}>
					<div className='flex justify-between items-center gap-3 text-xs md:text-sm'>
						<h3 className='flex min-w-0 items-center gap-1.5'>
							<FaThumbtack className='shrink-0 text-[11px]' aria-hidden='true' />
							<span className='break-words'>{zone.city}</span>
						</h3>
						<p className='text-xs opacity-70'>{zone.offsetLabel}</p>
					</div>
					{zone.time ? (
						<>
							<div
								data-home-clock='pinned'
								className='flex justify-center items-end gap-1 font-bold whitespace-nowrap'>
								<h3 className='text-[clamp(1.8rem,8.5vw,2.5rem)] md:text-[2.5rem] leading-none'>
									<ClockTime value={zone.time} />
								</h3>
								<span className='inline-block min-w-[1.6em] text-[clamp(0.75rem,2.8vw,0.875rem)] md:text-lg mb-1'>
									{zone.ampm}
								</span>
							</div>
							<div className='flex justify-between items-center gap-3 text-xs md:text-sm'>
								<span title={zone.date}>
									{zone.weekdayShort}, {zone.dateShort}
								</span>
								<span className='flex items-center gap-1'>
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
							<p className='text-xs opacity-70 text-center'>
								{zone.relativeToUser}
							</p>
						</>
					) : (
						<Skeleton />
					)}
				</div>
			))}
			{pinnedCities.length === 0 && (
				<Link
					to='/dashboard/world-clock'
					className='flex w-full items-center gap-3 rounded-lg border border-dashed border-foreground/25 p-4 text-left transition-colors hover:bg-foreground/5 md:w-fit md:min-w-[15rem] md:shrink-0'>
					<span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/10'>
						<FiMapPin className='text-base' />
					</span>
					<span className='flex min-w-0 flex-col'>
						<span className='text-sm font-semibold'>Pin up to 2 cities</span>
						<span className='text-xs text-foreground/60'>
							Feature them on your Home screen
						</span>
					</span>
				</Link>
			)}
			<div className='flex items-center md:self-center shrink-0'>
				<Link
					to='/dashboard/world-clock'
					className='flex items-center justify-center gap-2 text-xs md:text-sm font-medium cursor-pointer bg-black text-white border-foreground border py-2 md:py-3 px-4 md:px-6 rounded-full w-fit h-fit whitespace-nowrap active:scale-95 transition-all duration-500 ease-in-out'>
					<span>See more</span>
					<IoIosArrowRoundForward className='text-xl' />
				</Link>
			</div>
		</div>
	);
};

export default MiniWorldClock;
