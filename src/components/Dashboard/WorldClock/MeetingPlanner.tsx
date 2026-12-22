import type { TimeZone } from "@/context/WorldClockContext";
import {
	formatMinuteLabel,
	getTotalMinutes,
	getWorkingOverlap,
} from "@/utils/overlap";
import { useMemo } from "react";
import { FiClock } from "react-icons/fi";

const MeetingPlanner = ({ timeZones }: { timeZones: TimeZone[] }) => {
	const zoneKey = timeZones.map((zone) => zone.timezone).join("|");

	const plan = useMemo(
		() =>
			getWorkingOverlap(
				zoneKey ? zoneKey.split("|") : [],
				new Date()
			),
		[zoneKey]
	);

	const totalOverlap = getTotalMinutes(plan.overlap);

	return (
		<section className='mb-5 rounded-2xl border border-foreground/20 p-4 sm:p-5'>
			<div className='mb-4 flex items-center gap-3'>
				<div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-background sm:h-10 sm:w-10'>
					<FiClock className='text-base sm:text-lg' />
				</div>
				<div>
					<h2 className='text-base font-bold leading-tight md:text-lg'>
						Meeting planner
					</h2>
					<p className='text-xs text-foreground/60'>
						09:00–17:00 local working hours for every city, shown on your
						clock ({plan.viewerTimeZone.replaceAll("_", " ")})
					</p>
				</div>
			</div>

			{/* Summary */}
			{plan.overlap.length > 0 ? (
				<div className='mb-4 flex flex-wrap items-center gap-2 text-xs'>
					<span className='font-semibold text-emerald-400'>
						Shared working hours today:
					</span>
					{plan.overlap.map((interval) => (
						<span
							key={interval.start}
							className='rounded-full bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-300'>
							{formatMinuteLabel(interval.start)} –{" "}
							{formatMinuteLabel(interval.end)} your time
						</span>
					))}
					<span className='text-foreground/55'>
						{Math.floor(totalOverlap / 60)}h
						{totalOverlap % 60 ? ` ${totalOverlap % 60}m` : ""} overlap
					</span>
				</div>
			) : (
				<div className='mb-4 rounded-xl border border-dashed border-amber-400/30 bg-amber-400/5 px-3.5 py-2.5 text-xs text-amber-300'>
					No shared 09:00–17:00 window across these cities today — someone
					would be outside working hours. Consider a shorter call or rotating
					the time.
				</div>
			)}

			{/* Timeline rows */}
			<div className='flex flex-col gap-2.5'>
				{/* Ruler */}
				<div className='grid grid-cols-[96px_1fr] items-center gap-3 md:grid-cols-[140px_1fr]'>
					<span />
					<div className='flex justify-between text-[10px] text-foreground/45'>
						<span>00:00</span>
						<span>06:00</span>
						<span>12:00</span>
						<span>18:00</span>
						<span>24:00</span>
					</div>
				</div>

				{timeZones.map((zone, index) => {
					const availability = plan.zones[index];
					if (!availability) return null;
					return (
						<div
							key={zone.timezone}
							className='grid grid-cols-[96px_1fr] items-center gap-3 md:grid-cols-[140px_1fr]'>
							<div className='flex min-w-0 items-center gap-1.5'>
								<span
									className={`h-1.5 w-1.5 shrink-0 rounded-full ${
										availability.workingNow
											? "bg-emerald-400"
											: "bg-foreground/25"
									}`}
									title={
										availability.workingNow
											? "Inside working hours now"
											: "Outside working hours now"
									}
								/>
								<span className='truncate text-xs font-medium'>
									{zone.city}
								</span>
							</div>

							<div className='relative h-6 w-full overflow-hidden rounded-full bg-foreground/5'>
								{availability.segments.map((segment) => (
									<div
										key={segment.start}
										title={`${zone.city}: ${formatMinuteLabel(
											segment.start
										)} – ${formatMinuteLabel(segment.end)} your time`}
										className='absolute inset-y-1 rounded-md bg-emerald-500/60'
										style={{
											left: `${(segment.start / 1440) * 100}%`,
											width: `${((segment.end - segment.start) / 1440) * 100}%`,
										}}
									/>
								))}
							</div>
						</div>
					);
				})}
			</div>

			<div className='mt-3 flex flex-wrap items-center gap-4 text-[11px] text-foreground/50'>
				<span className='flex items-center gap-1.5'>
					<span className='h-2 w-4 rounded-sm bg-emerald-500/60' />
					Working hours (09:00–17:00 local)
				</span>
				<span className='flex items-center gap-1.5'>
					<span className='h-1.5 w-1.5 rounded-full bg-emerald-400' />
					Working right now
				</span>
			</div>
		</section>
	);
};

export default MeetingPlanner;
