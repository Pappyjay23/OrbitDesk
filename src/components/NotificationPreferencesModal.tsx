import { UserAuth } from "@/context/AuthContext";
import {
	fetchNotificationPreferences,
	formatLeadMinutes,
	NOTIFICATION_LEAD_OPTIONS,
	normalizeNotificationPreferences,
	readCachedNotificationPreferences,
	saveNotificationPreferences,
	cacheNotificationPreferences,
	DEFAULT_NOTIFICATION_PREFERENCES,
	type NotificationPreferences,
} from "@/utils/notificationPreferences";
import {
	getNotificationPermission,
	getPushSubscription,
	subscribeToPushNotifications,
	unsubscribeFromPushNotifications,
} from "@/utils/pushNotifications";
import { useEffect, useState } from "react";
import { IoClose, IoNotifications } from "react-icons/io5";
import { toast } from "sonner";

type PermissionState = NotificationPermission | "unsupported" | "unknown";

const NotificationPreferencesModal = ({
	isOpen,
	onClose,
}: {
	isOpen: boolean;
	onClose: () => void;
}) => {
	const { session } = UserAuth();
	const authUser = session?.user ?? null;

	const [preferences, setPreferences] = useState<NotificationPreferences>(
		DEFAULT_NOTIFICATION_PREFERENCES
	);
	const [loading, setLoading] = useState(false);
	const [savingPush, setSavingPush] = useState(false);
	const [savingLead, setSavingLead] = useState(false);
	const [permission, setPermission] = useState<PermissionState>("unknown");
	const [subscribed, setSubscribed] = useState(false);

	useEffect(() => {
		if (!isOpen) return;
		let cancelled = false;

		setPreferences(readCachedNotificationPreferences());
		setPermission(getNotificationPermission());
		setLoading(true);

		const load = async () => {
			const subscription = await getPushSubscription();
			if (cancelled) return;
			setSubscribed(Boolean(subscription));

			try {
				if (authUser) {
					const fetched = await fetchNotificationPreferences(authUser);
					if (cancelled) return;
					setPreferences(fetched);
					cacheNotificationPreferences(fetched);
				}
			} catch (error) {
				console.error("Failed to load notification preferences:", error);
			} finally {
				if (!cancelled) setLoading(false);
			}
		};
		void load();

		return () => {
			cancelled = true;
		};
	}, [isOpen, authUser]);

	useEffect(() => {
		if (!isOpen) return;
		const handleEscape = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			event.preventDefault();
			event.stopPropagation();
			onClose();
		};
		window.addEventListener("keydown", handleEscape, true);
		return () => window.removeEventListener("keydown", handleEscape, true);
	}, [isOpen, onClose]);

	if (!isOpen) return null;

	const pushActive =
		preferences.pushEnabled && permission === "granted" && subscribed;

	const permissionLabel =
		permission === "granted"
			? subscribed
				? "Active on this device"
				: "Permission granted — subscription inactive"
			: permission === "denied"
			? "Blocked in browser settings"
			: permission === "unsupported"
			? "Not supported in this browser"
			: "Not enabled on this device";

	const statusDotClass =
		permission === "granted" && subscribed
			? "bg-emerald-400"
			: permission === "denied"
			? "bg-red-400"
			: "bg-foreground/35";

	const handleTogglePush = async () => {
		if (savingPush || loading) return;

		if (pushActive) {
			setSavingPush(true);
			try {
				await unsubscribeFromPushNotifications(authUser);
			} catch (error) {
				console.error("Failed to remove push subscription:", error);
				toast.error("Couldn't remove the push subscription right now.");
			}
			const next = normalizeNotificationPreferences({
				...preferences,
				pushEnabled: false,
			});
			setPreferences(next);
			cacheNotificationPreferences(next);
			setSubscribed(false);
			if (authUser) {
				try {
					await saveNotificationPreferences(authUser, next);
				} catch (error) {
					console.error("Failed to save notification preferences:", error);
					toast.error("Saved on this device, but couldn't sync right now.");
				}
			}
			setSavingPush(false);
			toast.success("Push reminders turned off");
			return;
		}

		if (permission === "denied") {
			toast.info(
				"Notifications are blocked. Allow them in your browser site settings first."
			);
			return;
		}
		if (permission === "unsupported") {
			toast.info("Push notifications aren't supported in this browser.");
			return;
		}

		setSavingPush(true);
		const ok = await subscribeToPushNotifications({ requestPermission: true });
		const nextPermission = getNotificationPermission();
		setPermission(nextPermission);

		if (!ok) {
			setSavingPush(false);
			if (nextPermission === "denied") {
				toast.error("Notifications are blocked in your browser settings.");
			} else {
				toast.error("Couldn't enable push notifications on this device.");
			}
			return;
		}

		setSubscribed(true);
		const next = normalizeNotificationPreferences({
			...preferences,
			pushEnabled: true,
		});
		setPreferences(next);
		cacheNotificationPreferences(next);
		if (authUser) {
			try {
				const saved = await saveNotificationPreferences(authUser, next);
				setPreferences(saved);
			} catch (error) {
				console.error("Failed to save notification preferences:", error);
				toast.error("Push enabled here, but preferences couldn't sync.");
			}
		}
		setSavingPush(false);
		toast.success("Push reminders enabled");
	};

	const handleLeadChange = async (minutes: number) => {
		if (savingLead || loading || minutes === preferences.leadMinutes) return;
		const next = normalizeNotificationPreferences({
			...preferences,
			leadMinutes: minutes,
		});
		setPreferences(next);
		cacheNotificationPreferences(next);
		setSavingLead(true);
		try {
			if (authUser) {
				const saved = await saveNotificationPreferences(authUser, next);
				setPreferences(saved);
			}
			toast.success(`Reminder set: ${formatLeadMinutes(minutes)}`);
		} catch (error) {
			console.error("Failed to save lead time:", error);
			toast.error("Saved on this device, but couldn't sync right now.");
		} finally {
			setSavingLead(false);
		}
	};

	return (
		<div
			className='fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 backdrop-blur-sm md:items-center md:p-4'
			onMouseDown={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}>
			<div
				role='dialog'
				aria-modal='true'
				aria-label='Notification preferences'
				className='w-full max-w-lg rounded-t-2xl border border-foreground/20 bg-background p-5 text-foreground shadow-2xl sm:p-6 md:rounded-2xl'>
				<div className='mb-5 flex items-start justify-between gap-4'>
					<div className='flex items-center gap-3'>
						<div className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground text-background'>
							<IoNotifications className='text-lg' />
						</div>
						<div>
							<h2 className='text-base font-bold leading-tight md:text-lg'>
								Notification preferences
							</h2>
							<p className='text-xs text-foreground/60'>
								Choose how OrbitDesk reminds you about tasks.
							</p>
						</div>
					</div>
					<button
						type='button'
						onClick={onClose}
						aria-label='Close notification preferences'
						className='shrink-0 cursor-pointer rounded-full p-1.5 text-xl text-foreground/60 transition-colors hover:bg-foreground/10 hover:text-foreground'>
						<IoClose />
					</button>
				</div>

				<div className='rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4'>
					<div className='flex items-center justify-between gap-4'>
						<div className='min-w-0'>
							<p className='text-sm font-semibold'>Push reminders</p>
							<p className='text-xs text-foreground/55'>
								Task deadline alerts on this device
							</p>
							<p className='mt-2 flex items-center gap-1.5 text-[11px] text-foreground/65'>
								<span
									className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass}`}
								/>
								{loading ? "Checking browser status…" : permissionLabel}
							</p>
						</div>
						<button
							type='button'
							role='switch'
							aria-checked={pushActive}
							aria-label='Push reminders'
							disabled={loading || savingPush}
							onClick={() => void handleTogglePush()}
							className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-foreground/20 transition-colors disabled:cursor-default disabled:opacity-50 ${
								pushActive ? "bg-foreground" : "bg-foreground/10"
							}`}>
							<span
								className={`inline-block h-5 w-5 rounded-full transition-transform ${
									pushActive
										? "translate-x-6 bg-background"
										: "translate-x-1 bg-foreground/60"
								}`}
							/>
						</button>
					</div>
				</div>

				<div className='mt-4'>
					<p className='text-sm font-semibold'>Remind me</p>
					<p className='mt-0.5 text-xs text-foreground/55'>
						How early before the deadline? Only tasks with Reminder set to On
						are included.
					</p>
					<div
						className='mt-3 flex flex-wrap gap-2'
						role='group'
						aria-label='Reminder lead time'>
						{NOTIFICATION_LEAD_OPTIONS.map((minutes) => {
							const active = preferences.leadMinutes === minutes;
							return (
								<button
									key={minutes}
									type='button'
									aria-pressed={active}
									disabled={loading || savingLead}
									onClick={() => void handleLeadChange(minutes)}
									className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-default disabled:opacity-60 ${
										active
											? "border-foreground bg-foreground text-background"
											: "border-foreground/20 hover:bg-foreground/10"
									}`}>
									{formatLeadMinutes(minutes)}
								</button>
							);
						})}
					</div>
				</div>

				<p className='mt-4 text-[11px] leading-relaxed text-foreground/50'>
					Push reminders are checked about every 2 minutes and lead times apply
					to future deadlines. Your preferences sync to your account and are
					cached for offline viewing.
				</p>
			</div>
		</div>
	);
};

export default NotificationPreferencesModal;
