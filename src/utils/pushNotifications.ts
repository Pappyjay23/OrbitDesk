import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase/supabaseClient";

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;

function urlBase64ToUint8Array(base64String: string) {
	const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
	const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
	const rawData = window.atob(base64);
	const outputArray = new Uint8Array(rawData.length);
	for (let i = 0; i < rawData.length; ++i) {
		outputArray[i] = rawData.charCodeAt(i);
	}
	return outputArray;
}

function arrayBufferToBase64(buffer: ArrayBuffer | null): string {
	if (!buffer) return "";
	const bytes = new Uint8Array(buffer);
	let binary = "";
	for (let i = 0; i < bytes.byteLength; i++) {
		binary += String.fromCharCode(bytes[i]);
	}
	return window.btoa(binary);
}

export const getNotificationPermission = ():
	| NotificationPermission
	| "unsupported" => {
	if (typeof window === "undefined" || !("Notification" in window)) {
		return "unsupported";
	}
	return Notification.permission;
};

export const getPushSubscription = async (): Promise<PushSubscription | null> => {
	if (
		typeof navigator === "undefined" ||
		typeof window === "undefined" ||
		!("serviceWorker" in navigator) ||
		!("PushManager" in window)
	) {
		return null;
	}
	try {
		const registration = await navigator.serviceWorker.getRegistration();
		if (!registration) return null;
		return (await registration.pushManager.getSubscription()) ?? null;
	} catch {
		return null;
	}
};

/**
 * Register this browser for task reminders.
 * By default only syncs an existing subscription / permission; pass
 * `requestPermission: true` from an explicit user action.
 */
export async function subscribeToPushNotifications(
	options: { requestPermission?: boolean } = {}
): Promise<boolean> {
	if (
		typeof navigator === "undefined" ||
		typeof window === "undefined" ||
		!("serviceWorker" in navigator) ||
		!("PushManager" in window) ||
		!("Notification" in window)
	) {
		return false;
	}

	try {
		const registration = await navigator.serviceWorker.ready;
		let subscription = await registration.pushManager.getSubscription();

		if (!subscription) {
			if (Notification.permission !== "granted") {
				if (!options.requestPermission) return false;
				const permission = await Notification.requestPermission();
				if (permission !== "granted") return false;
			}

			if (!VAPID_PUBLIC_KEY) {
				console.error("Missing VITE_VAPID_PUBLIC_KEY for push registration");
				return false;
			}

			subscription = await registration.pushManager.subscribe({
				userVisibleOnly: true,
				applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
			});
		}

		// Sync the subscription to the current user. The SECURITY DEFINER RPC
		// assigns ownership to auth.uid() and safely reclaims an endpoint that
		// was previously registered by another account on a shared browser.
		const { error } = await supabase.rpc("register_push_subscription", {
			p_endpoint: subscription.endpoint,
			p_p256dh: arrayBufferToBase64(subscription.getKey("p256dh")),
			p_auth: arrayBufferToBase64(subscription.getKey("auth")),
		});

		if (error) {
			console.error("Failed to store push subscription:", error);
			return false;
		}

		return true;
	} catch (error) {
		console.error("Failed to subscribe to push notifications:", error);
		return false;
	}
}

/** Unsubscribe this browser and remove the matching row for the current user. */
export async function unsubscribeFromPushNotifications(
	user: User | null
): Promise<void> {
	let endpoint: string | null = null;

	if (
		typeof navigator !== "undefined" &&
		typeof window !== "undefined" &&
		"serviceWorker" in navigator &&
		"PushManager" in window
	) {
		try {
			const registration = await navigator.serviceWorker.getRegistration();
			const subscription = await registration?.pushManager.getSubscription();
			if (subscription) {
				endpoint = subscription.endpoint;
				await subscription.unsubscribe();
			}
		} catch (error) {
			console.error("Failed to unsubscribe browser push:", error);
		}
	}

	if (!user) return;

	const { error } = endpoint
		? await supabase
				.from("push_subscriptions")
				.delete()
				.eq("user_id", user.id)
				.eq("endpoint", endpoint)
		: await supabase
				.from("push_subscriptions")
				.delete()
				.eq("user_id", user.id);

	if (error) throw error;
}
