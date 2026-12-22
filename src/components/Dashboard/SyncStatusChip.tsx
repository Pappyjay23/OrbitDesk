import { UserAuth } from "@/context/AuthContext";
import { UseFinance } from "@/context/FinanceContext";
import { UseTaskManager } from "@/context/TaskManagerContext";
import { UseWorldClock } from "@/context/WorldClockContext";
import useNetworkStatus from "@/hooks/useNetworkStatus";
import { getOutboxSummary, type OutboxSummary } from "@/utils/outbox";
import { subscribeOutboxChanges } from "@/utils/outboxEvents";
import { useCallback, useEffect, useRef, useState } from "react";
import { FiRefreshCw } from "react-icons/fi";
import { IoCloudDoneOutline, IoCloudOfflineOutline } from "react-icons/io5";

const EMPTY_SUMMARY: OutboxSummary = {
	total: 0,
	tasks: 0,
	finance: 0,
	cities: 0,
	oldestTimestamp: null,
};

const SyncStatusChip = () => {
	const { session } = UserAuth();
	const { isOnline } = useNetworkStatus();
	const { loadTasks } = UseTaskManager();
	const { loadTransactions } = UseFinance();
	const { loadTimeZones } = UseWorldClock();

	const [summary, setSummary] = useState<OutboxSummary>(EMPTY_SUMMARY);
	const [open, setOpen] = useState(false);
	const [syncing, setSyncing] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const userId = session?.user?.id;

	const refresh = useCallback(async () => {
		if (!userId) {
			setSummary(EMPTY_SUMMARY);
			return;
		}
		setSummary(await getOutboxSummary(userId));
	}, [userId]);

	useEffect(() => {
		void refresh();

		const unsubscribe = subscribeOutboxChanges(() => {
			void refresh();
		});
		const handleFocus = () => {
			void refresh();
		};
		const handleVisibility = () => {
			if (document.visibilityState === "visible") void refresh();
		};
		const interval = window.setInterval(() => {
			if (document.visibilityState === "visible") void refresh();
		}, 5000);

		window.addEventListener("focus", handleFocus);
		window.addEventListener("online", handleFocus);
		document.addEventListener("visibilitychange", handleVisibility);
		return () => {
			unsubscribe();
			window.clearInterval(interval);
			window.removeEventListener("focus", handleFocus);
			window.removeEventListener("online", handleFocus);
			document.removeEventListener("visibilitychange", handleVisibility);
		};
	}, [refresh, isOnline]);

	useEffect(() => {
		if (!open) return;
		const handlePointerDown = (event: PointerEvent) => {
			if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			event.preventDefault();
			event.stopPropagation();
			setOpen(false);
		};
		document.addEventListener("pointerdown", handlePointerDown);
		window.addEventListener("keydown", handleKeyDown, true);
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown);
			window.removeEventListener("keydown", handleKeyDown, true);
		};
	}, [open]);

	const pending = summary.total;
	const statusLabel = !isOnline
		? pending > 0
			? `Offline · ${pending} pending`
			: "Offline"
		: pending > 0
		? syncing
			? `Syncing ${pending}…`
			: `${pending} pending`
		: "Synced";

	const toneClass = !isOnline
		? pending > 0
			? "border-amber-400/30 bg-amber-400/10 text-amber-500"
			: "border-foreground/15 bg-foreground/5 text-foreground/65"
		: pending > 0
		? "border-amber-400/30 bg-amber-400/10 text-amber-500"
		: "border-emerald-500/25 bg-emerald-500/10 text-emerald-500";

	const handleSyncNow = async () => {
		if (!isOnline || syncing || pending === 0) return;
		setSyncing(true);
		const jobs: Promise<void>[] = [];
		if (summary.tasks > 0) jobs.push(loadTasks());
		if (summary.finance > 0) jobs.push(loadTransactions());
		if (summary.cities > 0) jobs.push(loadTimeZones());
		await Promise.allSettled(jobs);
		await refresh();
		setSyncing(false);
	};

	const areas = [
		{ label: "Tasks", count: summary.tasks },
		{ label: "Finance", count: summary.finance },
		{ label: "Cities", count: summary.cities },
	];

	return (
		<div ref={rootRef} className='relative'>
			<button
				type='button'
				onClick={() => setOpen((prev) => !prev)}
				aria-haspopup='dialog'
				aria-expanded={open}
				aria-label={`Sync status: ${statusLabel}`}
				className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-2 text-xs font-semibold backdrop-blur-md transition-colors ${toneClass}`}>
				{!isOnline ? (
					<IoCloudOfflineOutline className='text-sm' />
				) : pending > 0 ? (
					<FiRefreshCw
						className={`text-xs ${syncing ? "animate-spin" : ""}`}
					/>
				) : (
					<IoCloudDoneOutline className='text-sm' />
				)}
				<span className='hidden sm:inline'>{statusLabel}</span>
				{pending > 0 && (
					<span className='inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground/15 px-1 text-[10px] font-bold'>
						{pending}
					</span>
				)}
			</button>

			{open && (
				<div
					role='dialog'
					aria-label='Sync status details'
					className='absolute left-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-foreground/20 bg-background p-4 text-foreground shadow-2xl'>
					<div className='flex items-center justify-between gap-2'>
						<h3 className='text-sm font-bold'>Sync status</h3>
						<span className={`text-[11px] font-semibold ${toneClass.split(" ").pop()}`}>
							{!isOnline ? "Offline" : pending > 0 ? "Pending" : "Up to date"}
						</span>
					</div>
					<p className='mt-1 text-[11px] leading-relaxed text-foreground/55'>
						{!isOnline
							? "Changes are saved on this device and will sync when you're back online."
							: pending > 0
							? "Your device has changes waiting to reach the server."
							: "Everything on this device is in sync."}
					</p>

					<div className='mt-3 grid grid-cols-3 gap-2 text-center'>
						{areas.map((area) => (
							<div
								key={area.label}
								data-outbox-area={area.label.toLowerCase()}
								className='rounded-lg border border-foreground/10 bg-foreground/[0.03] px-2 py-1.5'>
								<p className='text-base font-bold tabular-nums'>
									{area.count}
								</p>
								<p className='text-[10px] uppercase tracking-wider text-foreground/50'>
									{area.label}
								</p>
							</div>
						))}
					</div>

					{summary.oldestTimestamp !== null && (
						<p className='mt-2.5 text-[11px] text-foreground/50'>
							Oldest change:{" "}
							{new Date(summary.oldestTimestamp).toLocaleTimeString([], {
								hour: "numeric",
								minute: "2-digit",
							})}
						</p>
					)}

					{isOnline && pending > 0 && (
						<button
							type='button'
							onClick={() => void handleSyncNow()}
							disabled={syncing}
							className='mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-background transition-opacity disabled:cursor-default disabled:opacity-60'>
							<FiRefreshCw
								className={`text-xs ${syncing ? "animate-spin" : ""}`}
							/>
							{syncing ? "Syncing…" : "Sync now"}
						</button>
					)}
				</div>
			)}
		</div>
	);
};

export default SyncStatusChip;
