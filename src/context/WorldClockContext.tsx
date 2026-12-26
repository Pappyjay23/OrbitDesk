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
import { retryOnlineFetch } from "@/utils/retryOnlineFetch";
import {
	CURRENT_CITY_ID,
	findDuplicateSavedPlace,
	getLegacyCityId,
	isServerCityId,
} from "@/utils/cityPlaces";
import useNetworkStatus from "@/hooks/useNetworkStatus";
import { UserAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import {
	getCityLabel,
	getViewerTimeZone,
	getZoneInfo,
	sanitizeTimeZone,
} from "@/utils/timezone";

/** Persisted shape of a saved place (IndexedDB / Supabase). */
export type ClockCity = {
	/** Server UUID; current city uses CURRENT_CITY_ID and is never persisted. */
	id: string;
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
	handleAddCity: (selection: {
		timeZone: string;
		cityLabel?: string;
	}) => Promise<void>;
	handleDeleteCity: (cityId: string) => Promise<void>;
	handleTogglePin: (cityId: string) => Promise<void>;
};

const WorldClockContext = createContext<WorldClockContextType | null>(null);

const getHomeCity = (): ClockCity => {
	const timezone = getViewerTimeZone();
	return {
		id: CURRENT_CITY_ID,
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
			// If an op for a place fails, later ops for that same place wait for
			// the next flush so delete/pin ordering can't be overtaken. Ops are
			// keyed by place id, falling back to timezone only for legacy rows.
			if (isOnline && user) {
				const queue = await getCitySyncQueue();
				const blockedPlaces = new Set<string>();

				for (const op of queue) {
					if (op.userId !== user.id) continue; // another account's entries
					const placeKey = op.cityId ?? getLegacyCityId(op.timezone);
					if (blockedPlaces.has(placeKey)) continue;

					let success = false;
					try {
						if (op.type === "delete") {
							await deleteCityFromSupabase({
								cityId: op.cityId,
								timezone: op.timezone,
								user,
							});
							success = true;
						} else if (op.type === "pin") {
							await updateCityPinnedInSupabase({
								cityId: op.cityId,
								timezone: op.timezone,
								pinned: Boolean(op.payload.pinned),
								user,
							});
							success = true;
						}
					} catch (syncError) {
						const code = (syncError as { code?: string } | null)?.code;
						if (op.type === "pin" && code === "23514") {
							// Another device already pinned 2 places; drop the stale
							// queued change instead of retrying forever.
							success = true;
						} else {
							console.error(`Sync city ${op.type} error:`, syncError);
							blockedPlaces.add(placeKey);
						}
					}

					if (success && typeof op.opId === "number") {
						await removeFromCityOutbox(op.opId);
					}
				}
			}

			// 2. Load saved cities (server is authoritative; cache is fallback)
			let savedCities: ClockCity[] = [];
			if (isOnline && user) {
				try {
					savedCities = await retryOnlineFetch(() => fetchUserCities(user));
					await saveCitiesToIndexedDB(savedCities);
				} catch (fetchError) {
					// Use the cached list silently; the Offline/Back Online pill
					// already communicates connectivity.
					console.warn(
						"Failed to fetch cities from Supabase, using local cache:",
						fetchError
					);
					savedCities = await getCitiesFromIndexedDB();
				}
			} else {
				savedCities = await getCitiesFromIndexedDB();
			}

			savedCities = sortClockCities(savedCities);

			// 3. The user's current zone is always the reference place. Saved
			// places are kept even when they share its timezone (e.g. Lagos and
			// Abeokuta both use Africa/Lagos).
			const home = getHomeCity();
			const others: ClockCity[] = [];

			for (const saved of savedCities) {
				if (!saved?.timezone) continue;
				const timezone = sanitizeTimeZone(saved.timezone);
				others.push({
					id: saved.id || getLegacyCityId(timezone),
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
			return;
		}
		setCities([]);
		setError(null);
		setIsLoading(false);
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
		async ({
			timeZone: rawTimeZone,
			cityLabel,
		}: {
			timeZone: string;
			cityLabel?: string;
		}) => {
			if (!isOnline) {
				toast.info("Cannot add cities while offline. Come back online!");
				return;
			}
			if (!user) return;

			const timezone = sanitizeTimeZone(rawTimeZone);
			const displayCity = cityLabel?.trim() || getCityLabel(timezone);

			// Only an identical saved place is a duplicate. Different places in
			// the same timezone (Lagos + Abeokuta) are allowed, as are same-name
			// entries with a custom display name.
			const existing = findDuplicateSavedPlace(cities, {
				city: displayCity,
				timezone,
			});
			if (existing) {
				toast.info(
					`${displayCity} is already on your world clock. Add a custom display name to track another place with the same name.`
				);
				return;
			}

			const newCity: ClockCity = {
				id: crypto.randomUUID(),
				city: displayCity,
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

			setCities((prev) => [...prev, newCity]);
		},
		[cities, isOnline, user]
	);

	const handleDeleteCity = useCallback(
		async (cityId: string) => {
			if (!user) return;

			const target = cities.find(
				(city) => city.id === cityId && !city.active
			);
			if (!target) return;
			const syncCityId = isServerCityId(target.id) ? target.id : undefined;

			await deleteCityFromIndexedDB(target.id).catch((cacheError) => {
				console.error("Failed to delete city from cache:", cacheError);
			});
			setCities((prev) => prev.filter((city) => city.id !== target.id));

			const enqueueDelete = () =>
				addToCityOutbox({
					userId: user.id,
					...(syncCityId ? { cityId: syncCityId } : {}),
					timezone: target.timezone,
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
				await deleteCityFromSupabase({
					cityId: syncCityId,
					timezone: target.timezone,
					user,
				});
			} catch (deleteError) {
				console.error(
					"Failed to delete city from Supabase — queued for retry:",
					deleteError
				);
				await enqueueDelete();
				toast.info("Couldn't sync the removal right now — we'll retry later.");
			}
		},
		[cities, isOnline, user]
	);

	const handleTogglePin = useCallback(
		async (cityId: string) => {
			if (!user) return;

			const target = cities.find(
				(city) => city.id === cityId && !city.active
			);
			if (!target) return;

			const result = toggleCityPin(cities, cityId);
			if (!result.ok) {
				if (result.reason === "limit") {
					toast.info(
						`You can pin up to ${MAX_PINNED_CITIES} cities. Unpin one first.`
					);
				}
				return;
			}

			const nextPinned = result.nextPinned;
			const syncCityId = isServerCityId(target.id) ? target.id : undefined;

			const applyLocal = async (pinned: boolean) => {
				setCities((prev) =>
					prev.map((city) =>
						city.id === target.id ? { ...city, pinned } : city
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
					...(syncCityId ? { cityId: syncCityId } : {}),
					timezone: target.timezone,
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
					cityId: syncCityId,
					timezone: target.timezone,
					pinned: nextPinned,
					user,
				});
			} catch (pinError) {
				console.error("Failed to update pinned city in Supabase:", pinError);
				const code = (pinError as { code?: string } | null)?.code;
				if (code === "23514") {
					// Another device already has two pinned places: restore the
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
