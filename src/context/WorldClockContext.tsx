import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
	addToCityOutbox,
	deleteCityFromIndexedDB,
	getCitiesFromIndexedDB,
	getCitySyncQueue,
	removeFromCityOutbox,
	saveCitiesToIndexedDB,
	saveCityToIndexedDB,
} from "@/utils/indexedDb/worldClock";
import {
	deleteCityFromSupabase,
	fetchUserCities,
	syncCityToSupabase,
	updateCityPinnedInSupabase,
} from "@/utils/supabase/supabaseService";
import {
	canPinMoreCities,
	MAX_PINNED_CITIES,
	toggleCityPin,
} from "@/utils/cityPins";
import { sortClockCities } from "@/utils/cityOrder";
import useNetworkStatus from "@/hooks/useNetworkStatus";
import { UserAuth } from "@/context/AuthContext";
import { supabase } from "@/utils/supabase/supabaseClient";
import { toast } from "sonner";
import {
	getCityLabel,
	getViewerTimeZone,
	getZoneInfo,
	sanitizeTimeZone,
} from "@/utils/timezone";

/** Persisted shape of a city (IndexedDB / Supabase). */
export type ClockCity = {
	city: string;
	timezone: string;
	active: boolean;
	pinned: boolean;
	/** Server created_at timestamp, persisted so offline ordering matches online */
	createdAt?: string;
};

/** View model: persisted city + display values derived from the current tick. */
export type TimeZone = ClockCity & {
	time: string;
	ampm: string;
	time24h: string;
	date: string;
	dateShort: string;
	weekdayShort: string;
	hour24: number;
	offsetMinutes: number;
	offsetLabel: string;
	relativeToUser: string;
	isWorkingHours: boolean;
};

type WorldClockContextType = {
	timeZones: TimeZone[];
	currentRegion: TimeZone | null;
	isLoading: boolean;
	error: string | null;
	loadTimeZones: () => Promise<void>;
	handleAddCity: (tz: string) => Promise<void>;
	handleDeleteCity: (timezone: string) => Promise<void>;
	handleTogglePin: (timezone: string) => Promise<void>;
};

const WorldClockContext = createContext<WorldClockContextType | null>(null);

const getHomeCity = (): ClockCity => {
	const timezone = getViewerTimeZone();
	return {
		city: getCityLabel(timezone),
		timezone,
		active: true,
		pinned: false,
	};
};

export const WorldClockProvider = ({
	children,
}: {
	children: React.ReactNode;
}) => {
	const { isOnline } = useNetworkStatus();
	const { session } = UserAuth();
	const user = session?.user;

	const [cities, setCities] = useState<ClockCity[]>([]);
	const [now, setNow] = useState<number>(() => Date.now());
	const [isLoading, setIsLoading] = useState<boolean>(true);
	const [error, setError] = useState<string | null>(null);

	const loadTimeZones = useCallback(async () => {
		setIsLoading(true);
		setError(null);

		try {
			// 1. Flush queued city deletions / pin changes in order while online.
			// If an op for a city fails, later ops for that city wait for the
			// next flush so delete/pin ordering can't be overtaken.
			if (isOnline && user) {
				const queue = await getCitySyncQueue();
				const blockedCities = new Set<string>();

				for (const op of queue) {
					if (op.userId !== user.id) continue; // another account's entries
					if (blockedCities.has(op.timezone)) continue;

					let success = false;
					if (op.type === "delete") {
						const { error: deleteError } = await supabase
							.from("cities")
							.delete()
							.eq("user_id", user.id)
							.eq("timezone", op.timezone);
						if (deleteError) {
							console.error("Sync city delete error:", deleteError);
						} else {
							success = true;
						}
					} else if (op.type === "pin") {
						const { error: pinError } = await supabase
							.from("cities")
							.update({ pinned: Boolean(op.payload.pinned) })
							.eq("user_id", user.id)
							.eq("timezone", op.timezone);
						if (pinError && pinError.code !== "23514") {
							console.error("Sync city pin error:", pinError);
						} else {
							// 23514 = another device already pinned 2 cities; drop the
							// stale queued change instead of retrying forever.
							success = true;
						}
					}

					if (success && typeof op.opId === "number") {
						await removeFromCityOutbox(op.opId);
					} else if (!success) {
						blockedCities.add(op.timezone);
					}
				}
			}

			// 2. Load saved cities (server is authoritative; cache is fallback)
			let savedCities: ClockCity[] = [];
			if (isOnline && user) {
				try {
					savedCities = await fetchUserCities(user);
					await saveCitiesToIndexedDB(savedCities);
				} catch (fetchError) {
					console.error(
						"Failed to fetch cities from Supabase, using local cache:",
						fetchError
					);
					savedCities = await getCitiesFromIndexedDB();
					setError("Couldn't reach the server — showing your saved cities.");
				}
			} else {
				savedCities = await getCitiesFromIndexedDB();
			}

			savedCities = sortClockCities(savedCities);

			// 3. The user's current zone is always the reference city
			const home = getHomeCity();
			const seen = new Set<string>([home.timezone]);
			const others: ClockCity[] = [];

			for (const saved of savedCities) {
				if (!saved?.timezone) continue;
				const timezone = sanitizeTimeZone(saved.timezone);
				if (seen.has(timezone)) continue;
				seen.add(timezone);
				others.push({
					city: saved.city || getCityLabel(timezone),
					timezone,
					active: false,
					pinned: Boolean(saved.pinned),
					createdAt: saved.createdAt,
				});
			}

			setCities([home, ...others]);
		} catch (loadError) {
			console.error("Failed to load world clock:", loadError);
			setError("Couldn't load your world clock. Please try again.");
			setCities([getHomeCity()]);
		} finally {
			setIsLoading(false);
		}
	}, [isOnline, user]);

	useEffect(() => {
		if (user) {
			void loadTimeZones();
		}
	}, [user, isOnline, loadTimeZones]);

	// One clock tick for the whole provider; paused while the tab is hidden.
	useEffect(() => {
		let intervalId: number | undefined;

		const start = () => {
			window.clearInterval(intervalId);
			intervalId = window.setInterval(() => {
				if (document.visibilityState === "visible") {
					setNow(Date.now());
				}
			}, 1000);
		};

		const handleVisibility = () => {
			if (document.visibilityState === "visible") {
				setNow(Date.now());
				start();
			}
		};

		start();
		document.addEventListener("visibilitychange", handleVisibility);

		return () => {
			window.clearInterval(intervalId);
			document.removeEventListener("visibilitychange", handleVisibility);
		};
	}, []);

	// Derive every zone's display values from the single `now` tick.
	const timeZones = useMemo<TimeZone[]>(() => {
		const date = new Date(now);
		const viewerTimeZone = getViewerTimeZone();

		return cities.map((city) => {
			const info = getZoneInfo(city.timezone, date, viewerTimeZone);
			return {
				...city,
				time: info.time,
				ampm: info.ampm,
				time24h: info.time24h,
				date: info.date,
				dateShort: info.dateShort,
				weekdayShort: info.weekdayShort,
				hour24: info.hour24,
				offsetMinutes: info.offsetMinutes,
				offsetLabel: info.offsetLabel,
				relativeToUser: info.relativeToUser,
				isWorkingHours: info.isWorkingHours,
			};
		});
	}, [cities, now]);

	const handleAddCity = useCallback(
		async (tz: string) => {
			if (!isOnline) {
				toast.info("Cannot add cities while offline. Come back online!");
				return;
			}
			if (!user) return;

			const timezone = sanitizeTimeZone(tz);

			// Dedupe BEFORE persisting anything (state, IndexedDB or Supabase)
			if (cities.some((city) => city.timezone === timezone)) {
				toast.info(`${getCityLabel(timezone)} is already on your world clock.`);
				return;
			}

			const newCity: ClockCity = {
				city: getCityLabel(timezone),
				timezone,
				active: false,
				pinned: canPinMoreCities(cities),
				createdAt: new Date().toISOString(),
			};

			try {
				await syncCityToSupabase(newCity, user);
			} catch (syncError) {
				console.error("Failed to save city to Supabase:", syncError);
				toast.error("Couldn't add that city. Please try again.");
				return;
			}

			try {
				await saveCityToIndexedDB(newCity);
			} catch (cacheError) {
				console.error("Failed to cache city locally:", cacheError);
			}

			setCities((prev) =>
				prev.some((city) => city.timezone === timezone)
					? prev
					: [...prev, newCity]
			);
		},
		[cities, isOnline, user]
	);

	const handleDeleteCity = useCallback(
		async (timezone: string) => {
			if (!user) return;

			await deleteCityFromIndexedDB(timezone).catch((cacheError) => {
				console.error("Failed to delete city from cache:", cacheError);
			});
			setCities((prev) => prev.filter((city) => city.timezone !== timezone));

			const enqueueDelete = () =>
				addToCityOutbox({
					userId: user.id,
					timezone,
					type: "delete",
					table: "cities",
					payload: {},
					timestamp: Date.now(),
				});

			if (!isOnline) {
				await enqueueDelete();
				return;
			}

			try {
				await deleteCityFromSupabase({ timezone, user });
			} catch (deleteError) {
				console.error(
					"Failed to delete city from Supabase — queued for retry:",
					deleteError
				);
				await enqueueDelete();
				toast.info("Couldn't sync the removal right now — we'll retry later.");
			}
		},
		[isOnline, user]
	);

	const handleTogglePin = useCallback(
		async (timezone: string) => {
			if (!user) return;

			const result = toggleCityPin(cities, timezone);
			if (!result.ok) {
				if (result.reason === "limit") {
					toast.info(
						`You can pin up to ${MAX_PINNED_CITIES} cities. Unpin one first.`
					);
				}
				return;
			}

			const target = cities.find((city) => city.timezone === timezone);
			if (!target) return;
			const nextPinned = result.nextPinned;

			const applyLocal = async (pinned: boolean) => {
				setCities((prev) =>
					prev.map((city) =>
						city.timezone === timezone ? { ...city, pinned } : city
					)
				);
				await saveCityToIndexedDB({ ...target, pinned }).catch(
					(cacheError) => {
						console.error("Failed to cache pinned city locally:", cacheError);
					}
				);
			};

			const enqueuePin = () =>
				addToCityOutbox({
					userId: user.id,
					timezone,
					type: "pin",
					table: "cities",
					payload: { pinned: nextPinned },
					timestamp: Date.now(),
				});

			await applyLocal(nextPinned);

			if (!isOnline) {
				await enqueuePin();
				toast.info("Saved offline — your pin will sync when you're back online.");
				return;
			}

			try {
				await updateCityPinnedInSupabase({
					timezone,
					pinned: nextPinned,
					user,
				});
			} catch (pinError) {
				console.error("Failed to update pinned city in Supabase:", pinError);
				const code = (pinError as { code?: string } | null)?.code;
				if (code === "23514") {
					// Another device already has two pinned cities: restore the
					// previous state instead of queueing an invalid retry.
					await applyLocal(target.pinned);
					toast.info(
						`You can pin up to ${MAX_PINNED_CITIES} cities. Unpin one first.`
					);
				} else {
					await enqueuePin();
					toast.info("Couldn't sync the pin right now — we'll retry later.");
				}
			}
		},
		[cities, isOnline, user]
	);

	const currentRegion = useMemo(
		() => timeZones.find((zone) => zone.active) ?? timeZones[0] ?? null,
		[timeZones]
	);

	return (
		<WorldClockContext.Provider
			value={{
				timeZones,
				currentRegion,
				isLoading,
				error,
				loadTimeZones,
				handleAddCity,
				handleDeleteCity,
				handleTogglePin,
			}}>
			{children}
		</WorldClockContext.Provider>
	);
};

export const UseWorldClock = () => {
	const ctx = useContext(WorldClockContext);
	if (!ctx)
		throw new Error("useWorldClock must be used inside WorldClockProvider");
	return ctx;
};
