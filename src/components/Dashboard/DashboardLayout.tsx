import { UserAuth } from "@/context/AuthContext";
import { UseTheme } from "@/context/ThemeContext";
import { DEMO_EMAIL } from "@/utils/demo";
import { navItems } from "@/data/Navbar";
import SyncStatusChip from "@/components/Dashboard/SyncStatusChip";
import CommandPalette from "@/components/ui/CommandPalette";
import useNetworkStatus from "@/hooks/useNetworkStatus";
import { useEffect, useRef, useState } from "react";
import { FiChevronsLeft, FiChevronsRight, FiMenu, FiX } from "react-icons/fi";
import {
	IoArrowUndoOutline,
	IoCloudDoneOutline,
	IoCloudOfflineOutline,
} from "react-icons/io5";
import { Link, Outlet, useLocation } from "react-router-dom";
import Avatar from "../ui/Avatar";
import MusicPlayer from "./MusicPlayer";
import MusicPlayerModal from "./MusicPlayerModal";
import { MdOutlineTimer } from "react-icons/md";
import NotificationPermissionModal from "../NotificationPermissionModal";
import MissedRemindersModal from "../MissedRemindersModal";

const DashboardLayout = () => {
	const { theme } = UseTheme();
	const { signOut, user, session } = UserAuth();
	const isDemoWorkspace = session?.user?.email === DEMO_EMAIL;
	const { isOnline } = useNetworkStatus();
	const location = useLocation();

	const isDarkTheme = theme === "dark";
	const [mobileOpen, setMobileOpen] = useState(false);
	const [showMusicPlayerModal, setShowMusicPlayerModal] = useState(false);
	const [showBackOnline, setShowBackOnline] = useState(false);
	const wasOffline = useRef(false);
	const [sidebarPinned, setSidebarPinned] = useState<boolean>(() => {
		try {
			return localStorage.getItem("orbitdesk_sidebar_pinned") === "true";
		} catch {
			return false;
		}
	});

	const fullName = user?.full_name;

	useEffect(() => {
		try {
			localStorage.setItem(
				"orbitdesk_sidebar_pinned",
				String(sidebarPinned)
			);
		} catch (error) {
			console.error("Failed to persist sidebar preference:", error);
		}
	}, [sidebarPinned]);

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			// Overlays (e.g. command palette) handle Escape first and prevent
			// default; don't also unpin the sidebar in that case.
			if (event.key === "Escape" && !event.defaultPrevented) {
				setSidebarPinned(false);
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, []);

	// Unpinned: hover/keyboard focus temporarily overlays the expanded panel.
	// Pinned: the rail widens and pushes main once (no hover overlay needed).
	const sidebarLabelVisibility = sidebarPinned
		? "opacity-100"
		: "opacity-0 group-hover/sidebar:opacity-100 group-has-[a:focus-visible]/sidebar:opacity-100";
	const sidebarItemWidth = sidebarPinned
		? "w-full"
		: "w-14 group-hover/sidebar:w-full group-has-[a:focus-visible]/sidebar:w-full";

	const isActive = (path: string) =>
		path === "/dashboard"
			? location.pathname === path
			: location.pathname.startsWith(path);

	useEffect(() => {
		if (!isOnline) {
			wasOffline.current = true;
			setShowBackOnline(false);
		} else if (wasOffline.current && isOnline) {
			setShowBackOnline(true);
			wasOffline.current = false;

			const timer = setTimeout(() => setShowBackOnline(false), 2000);
			return () => clearTimeout(timer);
		}
	}, [isOnline]);

	return (
		<div className='h-svh flex'>
			{/* Sidebar — fixed 88px rail; unpinned hover/keyboard-focus overlays the
			    216px panel (no dashboard reflow). Keyboard focus only expands for
			    link focus (a:focus-visible), so mouse clicks never hold it open.
			    The bottom toggle pins it open, widening the rail and pushing main. */}
			<aside
				className={`group/sidebar relative hidden lg:block shrink-0 h-svh z-40 transition-[width] duration-200 ease-out ${
					sidebarPinned ? "w-54" : "w-22"
				}`}>
				<div
					className={`absolute left-0 top-0 bottom-0 overflow-hidden bg-background border-r border-foreground/10 h-svh transition-[width] duration-200 ease-out ${
						sidebarPinned
							? "w-full"
							: "w-22 group-hover/sidebar:w-54 group-has-[a:focus-visible]/sidebar:w-54 group-hover/sidebar:shadow-2xl group-has-[a:focus-visible]/sidebar:shadow-2xl"
					}`}>
					<div className='w-54 h-full flex flex-col p-4'>
						<Link
							to='/dashboard'
							className='flex items-center gap-2 pl-3 mb-8 w-full overflow-hidden'>
							<img
								src='/logo.webp'
								alt='logo'
								className={`w-8 h-8 shrink-0 border-2 rounded-full ${
									isDarkTheme ? "border-foreground" : "border-gray-400"
								}`}
							/>
							<span
								className={`font-bold text-sm whitespace-nowrap transition-opacity duration-150 ${sidebarLabelVisibility}`}>
								OrbitDesk
							</span>
						</Link>

						<nav className='flex flex-col gap-2'>
							{navItems.map((item) => (
								<Link
									key={item.path}
									to={item.path}
									aria-label={item.label}
									className={`flex items-center gap-3 ${sidebarItemWidth} pl-4 pr-2 py-2 rounded-md overflow-hidden transition-[width,background-color,color] duration-200 ease-out ${
										isActive(item.path)
											? "bg-foreground text-background"
											: "hover:bg-foreground/10"
									}`}>
									<span className='w-6 flex items-center justify-center shrink-0'>
										{item.icon}
									</span>
									<span
										className={`text-sm whitespace-nowrap truncate transition-opacity duration-150 ${sidebarLabelVisibility}`}>
										{item.label}
									</span>
								</Link>
							))}
						</nav>

						<div className='mt-auto w-full flex flex-col gap-3'>
							<button
								type='button'
								onClick={() => setSidebarPinned((prev) => !prev)}
								aria-expanded={sidebarPinned}
								aria-label={sidebarPinned ? "Collapse sidebar" : "Pin sidebar open"}
								className={`${sidebarItemWidth} active:scale-95 flex items-center gap-3 pl-4 pr-2 py-2 rounded-md cursor-pointer overflow-hidden text-foreground/75 hover:text-foreground hover:bg-foreground/10 transition-[width,background-color,color] duration-200 ease-out`}>
								<span className='w-6 flex items-center justify-center shrink-0'>
									{sidebarPinned ? (
										<FiChevronsLeft size={18} />
									) : (
										<FiChevronsRight size={18} />
									)}
								</span>
								<span
									className={`text-sm whitespace-nowrap truncate transition-opacity duration-150 ${sidebarLabelVisibility}`}>
									{sidebarPinned ? "Collapse" : "Pin open"}
								</span>
							</button>
							<div className='flex items-center gap-2 w-full pl-3 overflow-hidden'>
								<div className='shrink-0'>
									<Avatar />
								</div>
								<span
									className={`text-sm font-medium whitespace-nowrap truncate transition-opacity duration-150 ${sidebarLabelVisibility}`}>
									{fullName}
								</span>
							</div>
							<button
								onClick={() => signOut()}
								aria-label='Sign out'
								className={`${sidebarItemWidth} active:scale-95 flex items-center gap-3 pl-4 pr-2 py-2 text-sm text-white bg-destructive rounded-md cursor-pointer overflow-hidden transition-[width,background-color] duration-200 ease-out`}>
								<span className='w-6 flex items-center justify-center shrink-0'>
									<IoArrowUndoOutline />
								</span>
								<span
									className={`whitespace-nowrap truncate transition-opacity duration-150 ${sidebarLabelVisibility}`}>
									Sign Out
								</span>
							</button>
						</div>
					</div>
				</div>
			</aside>

			{/* Mobile top bar */}
			<header className='lg:hidden fixed top-3 left-0 right-0 h-12 flex items-center px-3 z-40'>
				<button
					aria-label='Open menu'
					onClick={() => setMobileOpen(true)}
					className='p-2 rounded-md hover:bg-foreground/6 hover:bg-foreground-6 cursor-pointer'>
					<FiMenu size={18} />
				</button>
			</header>

			{/* Mobile backdrop */}
			{mobileOpen && (
				<div
					className='fixed inset-0 bg-black/40 z-40 lg:hidden'
					onClick={() => setMobileOpen(false)}
				/>
			)}

			{/* Mobile drawer */}
			<aside
				className={`fixed top-0 left-0 bottom-0 w-64 z-100 h-svh flex flex-col transform transition-transform duration-250 ease-in-out lg:hidden bg-background border-r border-border p-4 ${
					mobileOpen ? "translate-x-0" : "-translate-x-full"
				}`}>
				<div className='flex items-center justify-between mb-6'>
					<Link
						to='/dashboard'
						onClick={() => setMobileOpen(false)}
						className='flex items-center gap-1'>
						<img
							src='/logo.webp'
							alt='logo'
							className={`w-8 h-8 border-2 rounded-full ${
								isDarkTheme ? "border-foreground" : "border-gray-400"
							}`}
						/>
						<span className='font-bold'>OrbitDesk</span>
					</Link>
					<button
						aria-label='Close menu'
						onClick={() => setMobileOpen(false)}
						className='p-2 rounded-md hover:bg-foreground/6 hover:bg-foreground-6 cursor-pointer'>
						<FiX size={18} />
					</button>
				</div>

				<nav className='gap-2 flex flex-col'>
					{navItems.map((item) => (
						<Link
							key={item.path}
							to={item.path}
							onClick={() => setMobileOpen(false)}
							className={`flex items-center gap-2 px-4 py-2 rounded-md transition-colors ${
								isActive(item.path)
									? "bg-foreground text-background"
									: "hover:bg-foreground/10 hover:bg-foreground-10 transition-all duration-500 ease-in-out"
							}`}>
							{item.icon}
							<span>{item.label}</span>
						</Link>
					))}
				</nav>

				<div className='mt-auto w-full flex flex-col items-center gap-4'>
					<div className='flex items-center gap-2 cursor-default hover:bg-foreground/10 hover:bg-foreground-10 hover:bg-foreground-10 px-4 py-2 rounded-md w-full transition-all duration-500 ease-in-out'>
						<Avatar />
						<span className='text-sm font-medium'>{fullName}</span>
					</div>
					<button
						onClick={() => {
							setMobileOpen(false);
							signOut();
						}}
						className='w-full px-4 py-2 text-sm text-white bg-destructive rounded-md transition-colors cursor-pointer flex justify-center items-center gap-2'>
						<IoArrowUndoOutline />
						<span>Sign Out</span>
					</button>
				</div>
			</aside>

			{/* Mobile Offline Indicator */}
			<div
				className={`[@media(min-width:500px)]:hidden fixed top-5 right-5 flex items-center gap-1 text-xs px-3 py-2 rounded-full border shadow-xs backdrop-blur-md transition-all duration-300 ease-out
          ${
						!isOnline
							? "opacity-100 translate-y-0 bg-red-500/5 border-red-500/20 text-red-500"
							: showBackOnline
							? "opacity-100 translate-y-0 bg-green-500/10 border-green-500/20 text-green-500"
							: "opacity-0 -translate-y-2 pointer-events-none bg-green-500/10 border-green-500/20 text-green-500"
					}`}>
				{!isOnline ? (
					<>
						<IoCloudOfflineOutline className='text-sm' />
						<span>Offline</span>
					</>
				) : (
					<>
						<IoCloudDoneOutline className='text-sm' />
						<span>Back Online</span>
					</>
				)}
			</div>

			{/* Main Content */}
			<main className='flex-1 p-4 lg:p-6 pt-16 overflow-hidden flex flex-col'>
				{isDemoWorkspace && (
					<div className='mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-foreground/15 bg-foreground/5 px-4 py-2 text-xs'>
						<span>
							<strong>Demo workspace</strong> — explore freely. Changes are
							temporary and the demo resets for the next visitor; create an
							account to keep your own data.
						</span>
						<button
							type='button'
							onClick={() => void signOut()}
							className='font-semibold underline underline-offset-2 cursor-pointer shrink-0'>
							Sign up free
						</button>
					</div>
				)}
				<div className='flex flex-wrap items-center gap-2 justify-between'>
					<div className='flex items-center gap-2'>
						<CommandPalette />
						<Link
							to='/focus'
							aria-label='Open focus mode'
							className='flex shrink-0 items-center gap-1.5 rounded-full border border-foreground/10 bg-foreground/5 px-3 py-2 text-xs font-semibold backdrop-blur-md transition-colors hover:bg-foreground/10'>
							<MdOutlineTimer className='text-base' />
							<span className='hidden sm:inline'>Focus</span>
						</Link>
						<SyncStatusChip />
						<div
							className={`hidden [@media(min-width:500px)]:flex justify-start items-center gap-1 text-xs px-3 py-2 rounded-full border shadow-xs backdrop-blur-md transition-all duration-300 ease-out
          ${
						!isOnline
							? "opacity-100 translate-y-0 bg-red-500/5 border-red-500/20 text-red-500"
							: showBackOnline
							? "opacity-100 translate-y-0 bg-green-500/10 border-green-500/20 text-green-500"
							: "opacity-0 -translate-y-2 pointer-events-none bg-green-500/10 border-green-500/20 text-green-500"
					}`}>
						{!isOnline ? (
							<>
								<IoCloudOfflineOutline className='text-sm' />
								<span>Offline</span>
							</>
						) : (
							<>
								<IoCloudDoneOutline className='text-sm' />
								<span>Back Online</span>
							</>
						)}
						</div>
					</div>
					<div className='relative z-50 bg-foreground/5 bg-foreground-5 border-foreground/10 border-foreground-10 border shadow-md backdrop-blur-md mb-3 rounded-full py-2 pr-2 pl-1 flex justify-between items-center text-xs ml-auto w-fit'>
						<div className='flex items-center gap-2 md:gap-3'>
							<MusicPlayer setShowMusicPlayerModal={setShowMusicPlayerModal} />
							<div className='[@media(max-width:330px)]:hidden bg-foreground rounded-full h-8 w-8 shadow-sm flex items-center justify-center font-bold text-sm text-background overflow-hidden cursor-default'>
								<Avatar />
							</div>
						</div>
					</div>
				</div>
				<div className='h-full flex-1 overflow-auto'>
					<Outlet />
				</div>
			</main>
			<MusicPlayerModal
				isOpen={showMusicPlayerModal}
				onClose={() => setShowMusicPlayerModal(false)}
			/>
			<NotificationPermissionModal />
			<MissedRemindersModal />
		</div>
	);
};

export default DashboardLayout;
