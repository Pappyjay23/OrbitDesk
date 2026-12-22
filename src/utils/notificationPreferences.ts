import type { User } from "@supabase/supabase-js";

export const NOTIFICATION_LEAD_OPTIONS = [0, 5, 15, 30, 60] as const;
export const NOTIFICATION_PREFERENCES_STORAGE_KEY =
	"orbitdesk_notification_preferences_v1";

export type NotificationPreferences = {
	pushEnabled: boolean;
	leadMinutes: number;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
	pushEnabled: true,
	leadMinutes: 0,
};

const clampLeadMinutes = (value: unknown): number => {
	if (typeof value !== "number" || !Number.isFinite(value)) return 0;
	return Math.min(1440, Math.max(0, Math.round(value)));
};

/** Normalize DB rows, cached JSON or partial input into safe preferences. */
export const normalizeNotificationPreferences = (
	value: unknown
): NotificationPreferences => {
	if (!value || typeof value !== "object") {
		return { ...DEFAULT_NOTIFICATION_PREFERENCES };
	}
	const record = value as Record<string, unknown>;
	return {
		pushEnabled:
			typeof record.pushEnabled === "boolean"
				? record.pushEnabled
				: typeof record.push_enabled === "boolean"
				? record.push_enabled
				: DEFAULT_NOTIFICATION_PREFERENCES.pushEnabled,
		leadMinutes: clampLeadMinutes(
			record.leadMinutes ?? record.lead_minutes
		),
	};
};

export const formatLeadMinutes = (minutes: number): string => {
	if (minutes <= 0) return "At due time";
	if (minutes === 60) return "1 hour before";
	if (minutes % 60 === 0) return `${minutes / 60} hours before`;
	return `${minutes} min before`;
};

export const readCachedNotificationPreferences =
	(): NotificationPreferences => {
		try {
			if (typeof localStorage === "undefined") {
				return { ...DEFAULT_NOTIFICATION_PREFERENCES };
			}
			const raw = localStorage.getItem(NOTIFICATION_PREFERENCES_STORAGE_KEY);
			if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
			return normalizeNotificationPreferences(JSON.parse(raw));
		} catch {
			return { ...DEFAULT_NOTIFICATION_PREFERENCES };
		}
	};

export const cacheNotificationPreferences = (
	preferences: NotificationPreferences
): void => {
	try {
		if (typeof localStorage === "undefined") return;
		localStorage.setItem(
			NOTIFICATION_PREFERENCES_STORAGE_KEY,
			JSON.stringify(normalizeNotificationPreferences(preferences))
		);
	} catch {
		// Cache is best-effort; Supabase remains the source of truth.
	}
};

export const fetchNotificationPreferences = async (
	user: User
): Promise<NotificationPreferences> => {
	// Load the client lazily so importing the pure helpers never creates a
	// Supabase client (and never requires VITE_SUPABASE_* at unit-test time).
	const { supabase } = await import("./supabase/supabaseClient");

	const { data, error } = await supabase
		.from("notification_preferences")
		.select("push_enabled, lead_minutes")
		.eq("user_id", user.id)
		.maybeSingle();

	if (error) throw error;
	if (!data) {
		return {
			...DEFAULT_NOTIFICATION_PREFERENCES,
			...(readCachedNotificationPreferences().leadMinutes
				? { leadMinutes: readCachedNotificationPreferences().leadMinutes }
				: {}),
		};
	}
	return normalizeNotificationPreferences(data);
};

export const saveNotificationPreferences = async (
	user: User,
	preferences: NotificationPreferences
): Promise<NotificationPreferences> => {
	const { supabase } = await import("./supabase/supabaseClient");
	const normalized = normalizeNotificationPreferences(preferences);
	const { error } = await supabase.from("notification_preferences").upsert(
		{
			user_id: user.id,
			push_enabled: normalized.pushEnabled,
			lead_minutes: normalized.leadMinutes,
			updated_at: new Date().toISOString(),
		},
		{ onConflict: "user_id" }
	);
	if (error) throw error;
	cacheNotificationPreferences(normalized);
	return normalized;
};
