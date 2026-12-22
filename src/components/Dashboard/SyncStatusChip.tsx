import { UserAuth } from "@/context/AuthContext";
import { UseFinance } from "@/context/FinanceContext";
import { UseTaskManager } from "@/context/TaskManagerContext";
import { UseWorldClock } from "@/context/WorldClockContext";
import useNetworkStatus from "@/hooks/useNetworkStatus";
import { getOutboxSummary, type OutboxSummary } from "@/utils/outbox";
import { subscribeOutboxChanges } from "@/utils/outboxEvents";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiRefreshCw } from "react-icons/fi";
import { IoCloudDoneOutline } from "react-icons/io5";

const EMPTY_SUMMARY: OutboxSummary = {
	total: 0,
	tasks: 0,
	finance: 0,
	cities: 0,
	oldestTimestamp: null,
};

const POPOVER_WIDTH = 256;
const POPOVER_ESTIMATED_HEIGHT = 268;

const SyncStatusChip = () => {
	const { session } = UserAuth();
	const { isOnline } = useNetworkStatus();
	const { loadTasks } = UseTaskManager();
	const { loadTransactions } = UseFinance();
	const { loadTimeZones } = UseWorldClock();

	const [summary, setSummary] = useState<OutboxSummary>(EMPTY_SUMMARY);
	const [open, setOpen] = useState(false);
	const [syncing, setSyncing] = useState(false);
	const [popoverPosition, setPopoverPosition] = useState({ left: 8, top: 8 });
	const rootRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const popoverRef = useRef<HTMLDivElement>(null);
	const ignoreScrollUntilRef = useRef(0);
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
			const target = event.target as Node;
			if (
				!rootRef.current?.contains(target) &&
				!popoverRef.current?.contains(target)
			) {
				setOpen(false);
			}
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			event.preventDefault();
			event.stopPropagation();
			setOpen(false);
		};
		const closeOnResize = () => setOpen(false);
		const closeOnScroll = () => {
			// Ignore the scroll-into-view browsers/Playwright trigger while
			// clicking the chip itself; user scrolling still closes the popover.
			if (performance.now() < ignoreScrollUntilRef.current) return;
			setOpen(false);
		};

		document.addEventListener("pointerdown", handlePointerDown);
		window.addEventListener("keydown", handleKeyDown, true);
		window.addEventListener("resize", closeOnResize);
		window.addEventListener("scroll", closeOnScroll, true);
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown);
			window.removeEventListener("keydown", handleKeyDown, true);
			window.removeEventListener("resize", closeOnResize);
			window.removeEventListener("scroll", closeOnScroll, true);
		};
	}, [open]);

	const toggleOpen = () => {
		if (!open) {
			ignoreScrollUntilRef.current = performance.now() + 300;
			if (triggerRef.current) {
				const rect = triggerRef.current.getBoundingClientRect();
			const viewportWidth =
				window.innerWidth || document.documentElement.clientWidth;
			const viewportHeight =
				window.innerHeight || document.documentElement.clientHeight;
			const width = Math.min(POPOVER_WIDTH, viewportWidth - 16);
			const left = Math.min(
				Math.max(8, rect.left),
				Math.max(8, viewportWidth - width - 8)
			);
			const top = Math.min(
				rect.bottom + 8,
				Math.max(8, viewportHeight - POPOVER_ESTIMATED_HEIGHT - 8)
			);
			setPopoverPosition({ left, top });
			}
		}
		setOpen((prev) => !prev);
	};

	const pending = summary.total;
	const statusLabel = syncing
		? `Syncing ${pending}…`
		: pending > 0
		? `${pending} pending`
		: "Synced";

	const toneClass =
		pending > 0
			? "border-amber-400/30 bg-amber-400/10 text-amber-500"
			: isOnline
			? "border-emerald-500/25 bg-emerald-500/10 text-emerald-500"
			: "border-foreground/15 bg-foreground/5 text-foreground/65";

	const statusTextClass =
		pending > 0
			? "text-amber-500"
			: isOnline
			? "text-emerald-500"
			: "text-foreground/55";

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
				ref={triggerRef}
				type='button'
				onClick={toggleOpen}
				aria-haspopup='dialog'
				aria-expanded={open}
				aria-label={`Sync status: ${statusLabel}`}
				className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-2 text-xs font-semibold backdrop-blur-md transition-colors ${toneClass}`}>
				{pending > 0 ? (
					<FiRefreshCw
						className={`text-xs ${syncing ? "animate-spin" : ""}`}
					/>
				) : (
					<IoCloudDoneOutline className='text-sm' />
				)}
				<span className='hidden sm:inline'>{statusLabel}</span>
				{pending > 0 && (
					<span className='inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground/15 px-1 text-[10px] font-bold sm:hidden'>
						{pending}
					</span>
				)}
			</button>

			{open &&
				createPortal(
					<div
						ref={popoverRef}
						role='dialog'
						aria-label='Sync status details'
						style={{
							left: popoverPosition.left,
							top: popoverPosition.top,
						}}
						className='fixed z-[900] w-64 max-w-[calc(100vw-1rem)] rounded-2xl border border-foreground/20 bg-background p-4 text-foreground shadow-2xl'>
						<div className='flex items-center justify-between gap-2'>
							<h3 className='text-sm font-bold'>Sync status</h3>
							<span
								className={`text-[11px] font-semibold ${statusTextClass}`}>
								{pending > 0 ? "Pending" : "Up to date"}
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
					</div>,
					document.body
				)}
		</div>
	);
};

export default SyncStatusChip;
