import ClockTime from "@/components/ui/ClockTime";
import Skeleton from "@/components/ui/Skeleton";
import { UseWorldClock } from "@/context/WorldClockContext";
import { FiBriefcase, FiCoffee } from "react-icons/fi";
import { IoIosArrowRoundForward } from "react-icons/io";
import { Link } from "react-router-dom";

const MiniWorldClock = () => {
	const { currentRegion, timeZones } = UseWorldClock();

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
							{currentRegion.offsetLabel} · {currentRegion.relativeToUser}
						</p>
					)}
				</div>
				<div className='flex items-center gap-2 whitespace-nowrap'>
					{/* Fixed-slot digits: proportional Satoshi glyphs, zero layout shift */}
					<h1 className='font-black text-[3.2rem] md:text-[4rem] leading-none'>
						<ClockTime value={currentRegion?.time ?? ""} />
					</h1>
					<span className='inline-block min-w-[1.5em] text-base md:text-[1.5rem] font-black'>
						{currentRegion?.ampm ?? ""}
					</span>
				</div>
			</div>
			{timeZones.slice(1, 3).map((zone) => (
				<div
					key={zone.timezone}
					className={`p-4 pt-6 border border-foreground/20 border-foreground-20 rounded-lg flex flex-col justify-between gap-4 cursor-default relative w-full md:w-fit md:min-w-[15rem] md:shrink-0 ${
						zone.active
							? "bg-foreground text-background font-bold"
							: "font-medium"
					}`}>
					<div className='flex justify-between items-center gap-3 text-xs md:text-sm'>
						<h3 className='break-words'>{zone.city}</h3>
						<p className='text-xs font-semibold opacity-80 whitespace-nowrap'>
							{zone.offsetLabel}
						</p>
					</div>
					{zone.time ? (
						<>
							<div className='flex justify-center items-end gap-1 font-bold whitespace-nowrap'>
								<h3 className='text-[2.5rem] leading-none'>
									<ClockTime value={zone.time} />
								</h3>
								<span className='inline-block min-w-[1.6em] text-sm md:text-lg mb-1'>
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
