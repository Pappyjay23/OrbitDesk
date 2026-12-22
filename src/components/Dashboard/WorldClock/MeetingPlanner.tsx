import type { TimeZone } from "@/context/WorldClockContext";
import { UseTheme } from "@/context/ThemeContext";
import {
	formatMinuteLabel,
	getBestOverlapGroups,
	getOverlapCoverage,
	getPairwiseOverlaps,
	getTotalMinutes,
	getWorkingOverlap,
	projectWindowToZone,
	type Interval,
	type OverlapGroup,
} from "@/utils/overlap";
import { useMemo, useState } from "react";
import { FiCheck, FiChevronDown, FiClock } from "react-icons/fi";

const formatDuration = (minutes: number): string => {
	const hours = Math.floor(minutes / 60);
	const mins = minutes % 60;
	if (hours === 0) return `${mins}m`;
	return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
};

const formatIntervals = (intervals: Interval[]): string =>
	intervals
		.map(
			(interval) =>
				`${formatMinuteLabel(interval.start)}–${formatMinuteLabel(interval.end)}`
		)
		.join(", ");

const formatProjectedWindows = (
	zoneTimeZone: string,
	viewerTimeZone: string,
	intervals: Interval[],
	date: Date
): string =>
	intervals
		.map((interval) => {
			const projected = projectWindowToZone(
				interval,
				viewerTimeZone,
				zoneTimeZone,
				date
			);
			return `${formatMinuteLabel(projected.start)}–${formatMinuteLabel(
				projected.end
			)}${projected.crossesMidnight ? " (+1 day)" : ""}`;
		})
		.join(", ");

const groupKey = (group: OverlapGroup): string =>
	`${group.zones.join("|")}=>${group.intervals
		.map((interval) => `${interval.start}-${interval.end}`)
		.join(",")}`;

const ROW_GRID =
	"grid grid-cols-[96px_1fr] items-center gap-2 sm:gap-3 md:grid-cols-[140px_1fr]";

const MeetingPlanner = ({ timeZones }: { timeZones: TimeZone[] }) => {
	const { theme } = UseTheme();
	const isDark = theme === "dark";
	const emeraldText = isDark ? "text-emerald-300" : "text-emerald-700";
	const amberText = isDark ? "text-amber-300" : "text-amber-700";

	const zoneKey = timeZones.map((zone) => zone.timezone).join("|");
	const [selectedKey, setSelectedKey] = useState<string | null>(null);

	const cityNames = useMemo(
		() => new Map(timeZones.map((zone) => [zone.timezone, zone.city])),
		[timeZones]
	);
	const cityFor = (timeZone: string) =>
		cityNames.get(timeZone) ??
		timeZone.split("/").pop()?.replaceAll("_", " ") ??
		timeZone;

	const planner = useMemo(() => {
		const zones = zoneKey ? zoneKey.split("|") : [];
		// One reference date per city-set so every calculation agrees on DST.
		const today = new Date();
		const plan = getWorkingOverlap(zones, today);
		return {
			today,
			plan,
			groups: getBestOverlapGroups(zones, today),
			coverage: getOverlapCoverage(zones, today),
			pairs: getPairwiseOverlaps(zones, today),
		};
	}, [zoneKey]);

	if (timeZones.length === 0) return null;

	const { today, plan, groups, coverage, pairs } = planner;
	const totalCities = plan.zones.length;
	const totalOverlap = getTotalMinutes(plan.overlap);
	const everyoneFits = totalOverlap > 0;
	const selectedGroup =
		groups.find((group) => groupKey(group) === selectedKey) ?? null;
	const viewerLabel = cityFor(plan.viewerTimeZone);
	const highlightBands = selectedGroup
		? selectedGroup.intervals.map((interval) => (
				<span
					key={`highlight-${interval.start}-${interval.end}`}
					className='pointer-events-none absolute inset-y-0 z-10 border-x border-amber-400/70 bg-amber-300/20'
					style={{
						left: `${(interval.start / 1440) * 100}%`,
						width: `${((interval.end - interval.start) / 1440) * 100}%`,
					}}
				/>
		  ))
		: null;

	return (
		<section
			className={`mb-5 rounded-2xl border border-foreground/20 p-4 sm:p-5 ${
				isDark
					? "bg-foreground/[0.03] shadow-[inset_0_2px_10px_rgba(255,255,255,0.10),0_2px_8px_rgba(0,0,0,0.16)]"
					: "bg-background shadow-lg"
			}`}>
			<div className='mb-4 flex items-center gap-3'>
				<div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-background sm:h-10 sm:w-10'>
					<FiClock className='text-base sm:text-lg' />
				</div>
				<div className='min-w-0'>
					<h2 className='text-base font-bold leading-tight md:text-lg'>
						Meeting planner
					</h2>
					<p className='text-xs text-foreground/60'>
						09:00–17:00 local working hours for every city, shown on your
						clock ({viewerLabel})
					</p>
				</div>
			</div>

			{/* Summary: everyone fits, best compromise windows, or no shared pair */}
			{everyoneFits ? (
				<div className='mb-4 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3'>
					<div className='flex flex-wrap items-center gap-x-2 gap-y-1 text-xs'>
						<span
							className={`inline-flex items-center gap-1.5 font-semibold ${emeraldText}`}>
							<FiCheck className='text-sm' />
							{totalCities > 1
								? "Everyone can meet today"
								: "Today's working hours"}
						</span>
						<span className='text-foreground/50'>
							· {totalCities} of {totalCities}{" "}
							{totalCities === 1 ? "city" : "cities"}
						</span>
					</div>
					<div className='mt-2 flex flex-wrap items-center gap-1.5'>
						{plan.overlap.map((interval) => (
							<span
								key={interval.start}
								className={`rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold tabular-nums ${emeraldText}`}>
								{formatMinuteLabel(interval.start)} –{" "}
								{formatMinuteLabel(interval.end)} your time
							</span>
						))}
						<span className='text-[11px] text-foreground/55'>
							{formatDuration(totalOverlap)} total overlap
						</span>
					</div>
				</div>
			) : groups.length > 0 ? (
				<div className='mb-4'>
					<div className='mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs'>
						<span className={`font-semibold ${amberText}`}>
							No single window works for everyone today
						</span>
						<span className='text-foreground/55'>
							— closest options (click to highlight):
						</span>
					</div>
					<div
						className={
							groups.length === 1
								? "grid gap-2"
								: groups.length === 2
								? "grid gap-2 md:grid-cols-2"
								: "grid gap-2 md:grid-cols-2 xl:grid-cols-3"
						}>
						{groups.map((group) => {
							const key = groupKey(group);
							const active = key === selectedKey;
							return (
								<button
									key={key}
									type='button'
									aria-pressed={active}
									onClick={() =>
										setSelectedKey((previous) =>
											previous === key ? null : key
										)
									}
									className={`flex w-full min-w-0 cursor-pointer flex-col gap-2 rounded-xl border p-3 text-left transition-colors ${
										active
											? "border-amber-400/60 bg-amber-400/10"
											: "border-foreground/10 bg-foreground/[0.03] hover:border-foreground/25 hover:bg-foreground/[0.06]"
									}`}>
									<span className='flex flex-wrap items-center justify-between gap-2'>
										<span className='text-sm font-bold tabular-nums'>
											{formatIntervals(group.intervals)}
											<span className='ml-1 text-[11px] font-normal text-foreground/50'>
												your time
											</span>
										</span>
										<span
											className={`rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold ${emeraldText}`}>
											{group.zones.length} of {totalCities} cities
										</span>
									</span>
									<span className='flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-foreground/55'>
										<span>{formatDuration(group.totalMinutes)} overlap</span>
										<span aria-hidden='true'>·</span>
										<span>
											{active
												? "Highlighting on timeline"
												: "Click to highlight"}
										</span>
									</span>
									<span className='flex flex-wrap gap-1.5'>
										{group.zones.map((timeZone) => (
											<span
												key={timeZone}
												className='inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium'>
												<span className='h-1.5 w-1.5 rounded-full bg-emerald-400' />
												{cityFor(timeZone)}
											</span>
										))}
									</span>
									{group.excluded.length > 0 && (
										<span className='flex flex-col gap-1 border-t border-foreground/10 pt-2 text-[11px]'>
											<span className='font-semibold uppercase tracking-wider text-foreground/45'>
												Outside working hours
											</span>
											{group.excluded.map((timeZone) => (
												<span
													key={timeZone}
													className='flex flex-wrap items-baseline gap-x-1.5'>
													<span className='font-medium'>
														{cityFor(timeZone)}
													</span>
													<span className='tabular-nums text-foreground/60'>
														{formatProjectedWindows(
															timeZone,
															plan.viewerTimeZone,
															group.intervals,
															today
														)}{" "}
														local
													</span>
												</span>
											))}
										</span>
									)}
								</button>
							);
						})}
					</div>
				</div>
			) : (
				<div className='mb-4 rounded-xl border border-dashed border-amber-400/30 bg-amber-400/5 px-3.5 py-2.5 text-xs'>
					<span className={`font-semibold ${amberText}`}>
						No two cities share a 09:00–17:00 window today.
					</span>{" "}
					<span className='text-foreground/60'>
						Try a shorter call outside core hours or check the pairwise list
						below.
					</span>
				</div>
			)}

			{selectedGroup && (
				<div className='mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/25 bg-amber-400/[0.07] px-3 py-2 text-[11px]'>
					<span className='inline-flex flex-wrap items-center gap-1.5'>
						<span className='h-2 w-3 shrink-0 rounded-sm border border-amber-400/60 bg-amber-300/25' />
						<span>
							Highlighting{" "}
							<strong className='tabular-nums'>
								{formatIntervals(selectedGroup.intervals)}
							</strong>{" "}
							your time ({selectedGroup.zones.length} of {totalCities} cities
							working)
						</span>
					</span>
					<button
						type='button'
						onClick={() => setSelectedKey(null)}
						className={`shrink-0 cursor-pointer font-semibold underline underline-offset-2 ${amberText}`}>
						Clear highlight
					</button>
				</div>
			)}

			{/* Timeline rows */}
			<div className='flex flex-col gap-2.5'>
				{/* Ruler */}
				<div className={ROW_GRID}>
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
						<div key={zone.timezone} className={ROW_GRID}>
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
										className='absolute inset-y-1 z-0 rounded-md bg-emerald-500/60'
										style={{
											left: `${(segment.start / 1440) * 100}%`,
											width: `${((segment.end - segment.start) / 1440) * 100}%`,
										}}
									/>
								))}
								{highlightBands}
							</div>
						</div>
					);
				})}

				{/* Overlap coverage strip: darker = more cities working */}
				<div className={`${ROW_GRID} mt-0.5`}>
					<span className='text-[11px] font-semibold text-foreground/55'>
						Coverage
					</span>
					<div className='relative h-5 w-full overflow-hidden rounded-full bg-foreground/5'>
						{coverage
							.filter((run) => run.count > 0)
							.map((run) => (
								<span
									key={`${run.start}-${run.end}-${run.cities.join("|")}`}
									title={`${formatMinuteLabel(
										run.start
									)}–${formatMinuteLabel(run.end)} · ${run.count} of ${
										totalCities
									} working — ${run.cities.map(cityFor).join(", ")}`}
									className='absolute inset-y-0 z-0'
									style={{
										left: `${(run.start / 1440) * 100}%`,
										width: `${((run.end - run.start) / 1440) * 100}%`,
										backgroundColor: "#10b981",
										opacity:
											0.28 +
											0.67 *
												(run.count / Math.max(1, totalCities)),
									}}
								/>
							))}
						{highlightBands}
					</div>
				</div>
			</div>

			<div className='mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-foreground/50'>
				<span className='flex items-center gap-1.5'>
					<span className='h-2 w-4 rounded-sm bg-emerald-500/60' />
					Working hours (09:00–17:00 local)
				</span>
				<span className='flex items-center gap-1.5'>
					<span className='h-1.5 w-1.5 rounded-full bg-emerald-400' />
					Working right now
				</span>
				<span className='flex items-center gap-1.5'>
					<span className='flex h-2 w-9 overflow-hidden rounded-sm bg-foreground/10'>
						<span
							className='h-full flex-1 bg-emerald-500'
							style={{ opacity: 0.28 }}
						/>
						<span
							className='h-full flex-1 bg-emerald-500'
							style={{ opacity: 0.55 }}
						/>
						<span
							className='h-full flex-1 bg-emerald-500'
							style={{ opacity: 0.9 }}
						/>
					</span>
					Darker = more cities available
				</span>
			</div>

			{/* Pairwise overlaps: quiet, collapsed by default */}
			{pairs.length > 0 && (
				<details className='group mt-4 rounded-xl border border-foreground/10 bg-foreground/[0.03]'>
					<summary className='flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold outline-none transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-foreground/30 [&::-webkit-details-marker]:hidden'>
						<span>
							Pairwise overlaps{" "}
							<span className='font-normal text-foreground/45'>
								({pairs.length} {pairs.length === 1 ? "pair" : "pairs"})
							</span>
						</span>
						<FiChevronDown className='shrink-0 text-foreground/50 transition-transform duration-200 group-open:rotate-180' />
					</summary>
					<div className='border-t border-foreground/10 px-3.5 py-3'>
						<p className='mb-2.5 text-[11px] text-foreground/45'>
							Shared 09:00–17:00 windows on your clock — longest first.
						</p>
						<div className='grid gap-x-5 gap-y-2 sm:grid-cols-2'>
							{pairs.map((pair) => {
								const hasOverlap = pair.totalMinutes > 0;
								return (
									<div
										key={`${pair.a}|${pair.b}`}
										className='flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[11px]'>
										<span
											className={
												hasOverlap
													? "font-medium"
													: "text-foreground/45"
											}>
											{cityFor(pair.a)} ↔ {cityFor(pair.b)}
										</span>
										<span
											className={
												hasOverlap
													? "tabular-nums text-foreground/60"
													: "text-foreground/40"
											}>
											{hasOverlap
												? `${formatIntervals(pair.intervals)} · ${formatDuration(
														pair.totalMinutes
												  )}`
												: "No shared window"}
										</span>
									</div>
								);
							})}
						</div>
					</div>
				</details>
			)}
		</section>
	);
};

export default MeetingPlanner;
