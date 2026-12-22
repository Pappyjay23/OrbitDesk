import NotificationPreferencesModal from "@/components/NotificationPreferencesModal";
import { navItems } from "@/data/Navbar";
import { UserAuth } from "@/context/AuthContext";
import { UseFinance } from "@/context/FinanceContext";
import { UseTaskManager } from "@/context/TaskManagerContext";
import { UseTheme } from "@/context/ThemeContext";
import { UseWorldClock } from "@/context/WorldClockContext";
import { buildOrbitDeskExport, downloadBytes } from "@/utils/dataExport";
import { formatTaskDeadlineForViewer } from "@/utils/tasks";
import { getViewerTimeZone } from "@/utils/timezone";
import { toast } from "sonner";
import {
	useEffect,
	useMemo,
	useRef,
	useState,
	type KeyboardEvent as ReactKeyboardEvent,
	type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
	FiCheckSquare,
	FiCornerDownLeft,
	FiDownload,
	FiMoon,
	FiSearch,
	FiSun,
} from "react-icons/fi";
import { IoNotifications } from "react-icons/io5";
import { MdOutlineTimer } from "react-icons/md";
import { useNavigate } from "react-router-dom";

type Group = "Pages" | "Actions" | "Tasks";

type PaletteItem = {
	id: string;
	group: Group;
	label: string;
	hint?: string;
	icon: ReactNode;
	keywords: string;
	run: () => void;
};

const GROUP_ORDER: Group[] = ["Pages", "Actions", "Tasks"];

const CommandPalette = () => {
	const navigate = useNavigate();
	const { tasks, setSelectedTask, setShowViewTaskModal } = UseTaskManager();
	const { transactions, globalFinanceCurrency } = UseFinance();
	const { timeZones } = UseWorldClock();
	const { session, user } = UserAuth();
	const { theme, toggleTheme } = UseTheme();
	const [open, setOpen] = useState(false);
	const [prefsOpen, setPrefsOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [activeIndex, setActiveIndex] = useState(0);
	const inputRef = useRef<HTMLInputElement>(null);

	const isMac =
		typeof navigator !== "undefined" &&
		/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
	const shortcutLabel = isMac ? "⌘K" : "Ctrl K";

	const close = () => {
		setOpen(false);
		setQuery("");
		setActiveIndex(0);
	};

	const openPalette = () => {
		setQuery("");
		setActiveIndex(0);
		setOpen(true);
	};

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (
				(event.metaKey || event.ctrlKey) &&
				event.key.toLowerCase() === "k"
			) {
				event.preventDefault();
				if (open) {
					close();
				} else {
					openPalette();
				}
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [open]);

	useEffect(() => {
		if (!open) return;
		const handleEscape = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			// Close only the palette; prevent the dashboard's global Escape
			// handler from also unpinning the sidebar.
			event.preventDefault();
			event.stopPropagation();
			setOpen(false);
			setQuery("");
			setActiveIndex(0);
		};
		window.addEventListener("keydown", handleEscape, true);
		return () => window.removeEventListener("keydown", handleEscape, true);
	}, [open]);

	useEffect(() => {
		if (open) {
			const timer = setTimeout(() => inputRef.current?.focus(), 0);
			return () => clearTimeout(timer);
		}
	}, [open]);

	const pages = useMemo<PaletteItem[]>(
		() =>
			navItems.map((item) => ({
				id: `page-${item.path}`,
				group: "Pages",
				label: item.label,
				hint: "Go to page",
				icon: item.icon,
				keywords: `page navigate go to ${item.label} ${item.path}`,
				run: () => navigate(item.path),
			})),
		[navigate]
	);

	const actions = useMemo<PaletteItem[]>(
		() => [
			{
				id: "action-focus",
				group: "Actions",
				label: "Start focus mode",
				hint: "Full-screen timer",
				icon: <MdOutlineTimer />,
				keywords: "focus mode timer pomodoro distraction",
				run: () => navigate("/focus"),
			},
			{
				id: "action-notifications",
				group: "Actions",
				label: "Notification preferences",
				hint: "Push reminders & lead time",
				icon: <IoNotifications />,
				keywords:
					"notifications push reminders alerts bell lead time settings",
				run: () => setPrefsOpen(true),
			},
			{
				id: "action-theme",
				group: "Actions",
				label:
					theme === "dark"
						? "Switch to light theme"
						: "Switch to dark theme",
				hint: "Appearance",
				icon: theme === "dark" ? <FiSun /> : <FiMoon />,
				keywords: "theme dark light appearance toggle mode",
				run: toggleTheme,
			},
			{
				id: "action-export-data",
				group: "Actions",
				label: "Export my data (.zip)",
				hint: "Tasks, finance, cities + .ics backup",
				icon: <FiDownload />,
				keywords:
					"export download backup data zip json ics privacy portability",
				run: () => {
					const result = buildOrbitDeskExport({
						profile: {
							id: session?.user?.id,
							email: session?.user?.email,
							firstName:
								typeof user?.first_name === "string"
									? user.first_name
									: undefined,
							lastName:
								typeof user?.last_name === "string"
									? user.last_name
									: undefined,
							fullName:
								typeof user?.full_name === "string"
									? user.full_name
									: undefined,
						},
						tasks,
						transactions,
						cities: timeZones.map((zone) => ({
							city: zone.city,
							timezone: zone.timezone,
							active: zone.active,
							pinned: zone.pinned,
						})),
						preferences: {
							theme,
							viewerTimeZone: getViewerTimeZone(),
							displayCurrency: globalFinanceCurrency,
						},
					});
					downloadBytes(result.filename, result.bytes);
					toast.success(
						`Data export downloaded (${result.files.length} files)`
					);
				},
			},
		],
		[
			navigate,
			theme,
			toggleTheme,
			tasks,
			transactions,
			timeZones,
			globalFinanceCurrency,
			session,
			user,
		]
	);

	const taskItems = useMemo<PaletteItem[]>(
		() =>
			tasks.map((task) => {
				const deadline = formatTaskDeadlineForViewer(task);
				const hint = [
					deadline.hasDeadline ? `${deadline.date}, ${deadline.time}` : null,
					`${task.priority} priority`,
				]
					.filter(Boolean)
					.join(" · ");
				return {
					id: `task-${task.id}`,
					group: "Tasks",
					label: task.title,
					hint,
					icon: <FiCheckSquare />,
					keywords: `task ${task.title} ${task.description ?? ""} ${
						task.client ?? ""
					} ${task.projectName ?? ""} ${task.category}`,
					run: () => {
						setSelectedTask(task);
						setShowViewTaskModal(true);
						navigate("/dashboard/task-manager");
					},
				};
			}),
		[tasks, navigate, setSelectedTask, setShowViewTaskModal]
	);

	const items = useMemo(() => {
		const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
		const matches = (item: PaletteItem) => {
			if (terms.length === 0) return true;
			const haystack = `${item.label} ${item.keywords}`.toLowerCase();
			return terms.every((term) => haystack.includes(term));
		};
		const matchedPages = pages.filter(matches);
		const matchedActions = actions.filter(matches);
		const matchedTasks = terms.length > 0 ? taskItems.filter(matches) : [];
		return [
			...matchedPages,
			...matchedActions,
			...matchedTasks.slice(0, 8),
		];
	}, [actions, pages, query, taskItems]);

	const safeIndex = items.length > 0 ? Math.min(activeIndex, items.length - 1) : -1;

	useEffect(() => {
		if (!open || safeIndex < 0) return;
		document
			.getElementById(`command-palette-item-${safeIndex}`)
			?.scrollIntoView({ block: "nearest" });
	}, [open, safeIndex, query]);

	const runItem = (item: PaletteItem) => {
		close();
		item.run();
	};

	const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown") {
			event.preventDefault();
			if (items.length > 0) {
				setActiveIndex((index) => (index + 1) % items.length);
			}
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			if (items.length > 0) {
				setActiveIndex(
					(index) => (index - 1 + items.length) % items.length
				);
			}
		} else if (event.key === "Enter") {
			event.preventDefault();
			if (items[safeIndex]) runItem(items[safeIndex]);
		} else if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			close();
		}
	};

	return (
		<>
			<button
				type='button'
				onClick={openPalette}
				aria-label='Open command palette'
				className='cursor-pointer flex shrink-0 items-center gap-1.5 rounded-full border border-foreground/10 bg-foreground/5 px-3 py-2 text-xs font-semibold backdrop-blur-md transition-colors hover:bg-foreground/10'>
				<FiSearch className='text-sm' />
				<span className='hidden sm:inline'>Search</span>
				<kbd className='hidden rounded border border-foreground/15 px-1.5 py-0.5 text-[10px] font-medium text-foreground/55 md:inline'>
					{shortcutLabel}
				</kbd>
			</button>

			{open &&
				createPortal(
					<div
						className='fixed inset-0 z-[1000] flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-sm'
						onMouseDown={(event) => {
							if (event.target === event.currentTarget) close();
						}}>
						<div
							role='dialog'
							aria-modal='true'
							aria-label='Command palette'
							className='w-full max-w-lg overflow-hidden rounded-2xl border border-foreground/20 bg-background text-foreground shadow-2xl'>
							<div className='flex items-center gap-3 border-b border-foreground/10 px-4'>
								<FiSearch className='shrink-0 text-foreground/50' />
								<input
									ref={inputRef}
									type='text'
									role='combobox'
									aria-expanded='true'
									aria-controls='command-palette-list'
									aria-autocomplete='list'
									aria-activedescendant={
										safeIndex >= 0
											? `command-palette-item-${safeIndex}`
											: undefined
									}
									aria-label='Search pages, actions and tasks'
									value={query}
									onChange={(event) => {
										setQuery(event.target.value);
										setActiveIndex(0);
									}}
									onKeyDown={handleInputKeyDown}
									placeholder='Search pages, actions, tasks…'
									className='w-full bg-transparent py-4 text-sm outline-none placeholder:text-foreground/40'
								/>
								<kbd className='hidden shrink-0 rounded border border-foreground/15 px-1.5 py-0.5 text-[10px] text-foreground/50 sm:inline'>
									Esc
								</kbd>
							</div>

							<div
								id='command-palette-list'
								role='listbox'
								aria-label='Command results'
								className='max-h-[min(64vh,480px)] overflow-y-auto p-2'>
								{items.length === 0 ? (
									<p className='px-4 py-10 text-center text-sm text-foreground/55'>
										No results for “{query.trim()}”.
									</p>
								) : (
									GROUP_ORDER.map((group) => {
										const groupItems = items.filter(
											(item) => item.group === group
										);
										if (groupItems.length === 0) return null;
										return (
											<div
												key={group}
												role='group'
												aria-label={group}
												className='mb-1 last:mb-0'>
												<p className='px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-foreground/45'>
													{group}
												</p>
												{groupItems.map((item) => {
													const index = items.indexOf(item);
													const active = index === safeIndex;
													return (
														<button
															key={item.id}
															id={`command-palette-item-${index}`}
															type='button'
															role='option'
															aria-selected={active}
															onMouseMove={() => setActiveIndex(index)}
															onClick={() => runItem(item)}
															className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer ${
																active
																	? "bg-foreground text-background"
																	: "hover:bg-foreground/5"
															}`}>
															<span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-foreground/15 text-sm'>
																{item.icon}
															</span>
															<span className='min-w-0 flex-1'>
																<span className='block truncate text-sm font-medium'>
																	{item.label}
																</span>
																{item.hint && (
																	<span
																		className={`block truncate text-[11px] ${
																			active
																				? "text-background/65"
																				: "text-foreground/50"
																		}`}>
																		{item.hint}
																	</span>
																)}
															</span>
															{active && (
																<FiCornerDownLeft className='shrink-0 text-sm opacity-70' />
															)}
														</button>
													);
												})}
											</div>
										);
									})
								)}
							</div>

							<div className='flex flex-wrap items-center justify-between gap-2 border-t border-foreground/10 px-4 py-2.5 text-[10px] text-foreground/45'>
								<span className='flex items-center gap-3'>
									<span>↑↓ Navigate</span>
									<span>↵ Open</span>
									<span>Esc Close</span>
								</span>
								{query.trim() && (
									<span>{items.length} result{items.length === 1 ? "" : "s"}</span>
								)}
							</div>
						</div>
					</div>,
					document.body
				)}
			<NotificationPreferencesModal
				isOpen={prefsOpen}
				onClose={() => setPrefsOpen(false)}
			/>
		</>
	);
};

export default CommandPalette;
