/// <reference lib="webworker" />

import { precacheAndRoute, cleanupOutdatedCaches } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { RangeRequestsPlugin } from 'workbox-range-requests';

declare let self: ServiceWorkerGlobalScope;

// Clean old caches
cleanupOutdatedCaches();

// Precache all Vite-built assets
precacheAndRoute(self.__WB_MANIFEST);

// On install, only cache the small offline shell + fonts. Audio and cover art
// are cached on demand by the runtime CacheFirst routes below — never
// precaching the ~48 MB music library during service-worker installation.
self.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open("offline-assets")
			.then((cache) =>
				cache.addAll([
					"/offline.html",
					"/offline-bg.jpg",
					"/fonts/Satoshi/Satoshi-Regular.woff2",
					"/fonts/Satoshi/Satoshi-Medium.woff2",
					"/fonts/Satoshi/Satoshi-Bold.woff2",
					"/fonts/Satoshi/Satoshi-Black.woff2",
				])
			)
			.then(() => self.skipWaiting())
	);
});

self.addEventListener("activate", (event) => {
	console.log("Service Worker activated");
	event.waitUntil(self.clients.claim());
});

// Cache fonts
registerRoute(
    ({ url }) => url.pathname.startsWith("/fonts/Satoshi/"),
    new CacheFirst({
        cacheName: "satoshi-fonts",
        plugins: [
            new ExpirationPlugin({
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 30,
            }),
        ],
    })
);

// Cache offline assets
registerRoute(
	({ url }) =>
		url.pathname === "/offline.html" || url.pathname === "/offline-bg.jpg",
	new CacheFirst({
		cacheName: "offline-assets",
	})
);

// Lazy city timezone index: cached on first picker open for offline search.
registerRoute(
	({ url }) => url.pathname === "/data/city-timezones.json",
	new CacheFirst({
		cacheName: "timezone-city-data",
		plugins: [
			new ExpirationPlugin({
				maxEntries: 1,
				maxAgeSeconds: 30 * 24 * 60 * 60,
			}),
		],
	})
);

// Cache music audio files - MUST match the cache name used in install
registerRoute(
	({ url }) => url.pathname.startsWith("/music/audio/"),
	new CacheFirst({
		cacheName: "music-audio",
		plugins: [
			new RangeRequestsPlugin(),
			new ExpirationPlugin({
				maxEntries: 20,
				maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
			}),
		],
	})
);

// Cache music cover images - MUST match the cache name used in install
registerRoute(
	({ url }) => url.pathname.startsWith("/music/img/"),
	new CacheFirst({
		cacheName: "music-covers",
		plugins: [
			new ExpirationPlugin({
				maxEntries: 20,
				maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
			}),
		],
	})
);

// Cache internal app images
registerRoute(
	({ request, sameOrigin }) => {
		return sameOrigin && request.destination === "image";
	},
	new CacheFirst({
		cacheName: "images",
	})
);

// Cache external images
registerRoute(
	({ request, sameOrigin }) => !sameOrigin && request.destination === "image",
	new CacheFirst({
		cacheName: "external-images",
		plugins: [
			new ExpirationPlugin({
				maxEntries: 50,
				maxAgeSeconds: 7 * 24 * 60 * 60, // 1 week
			}),
		],
	})
);

// Network-first navigation route with offline fallback
registerRoute(
	({ request }) => request.mode === "navigate",
	new NetworkFirst({
		cacheName: "navigation",
		networkTimeoutSeconds: 3,
		plugins: [
			{
				handlerDidError: async () => {
					console.log("Network failed, serving offline page");
					const offlinePage = await caches.match("/offline.html");
					return (
						offlinePage ||
						new Response("Offline", {
							status: 503,
							statusText: "Service Unavailable",
						})
					);
				},
			},
		],
	})
);

// Handle push notifications
self.addEventListener("push", (event) => {
	// 1. Tell the browser immediately to stay awake
	event.waitUntil(
		(async () => {
			console.log("=== PUSH EVENT RECEIVED ===");

			if (!event.data) {
				console.log("❌ No data in push event");
				return;
			}

			try {
				// Now, even if parsing takes a few milliseconds, the SW won't be killed
				const data = event.data.json();

				const options = {
					body: data.body || "You have a task due soon",
					icon: "/icon-192x192.png",
					badge: "/icon-192x192.png", // Helps background visibility on Android
					tag: data.taskId,
					data: { taskId: data.taskId, url: "/" },
					requireInteraction: true,
					vibrate: [200, 100, 200],
					actions: [
						{ action: "view", title: "View Task" },
						{ action: "dismiss", title: "Dismiss" },
					],
				};

				// Use 'await' here to ensure the promise stays open
				await self.registration.showNotification(data.title, options);
				console.log("✅ Notification shown successfully");
			} catch (err) {
				console.error("❌ Error in push handler:", err);
			}
		})()
	);
});

// Handle notification clicks
self.addEventListener("notificationclick", (event) => {
	// 1. Close the notification immediately
	event.notification.close();

	const taskId = event.notification.data?.taskId;
	const action = event.action; // This tells us which button was clicked

	// 2. Define the logic to open the app
	const openApp = async () => {
		// If they clicked "dismiss", just stop here
		if (action === "dismiss") return;

		const clientList = await (
			self as ServiceWorkerGlobalScope
		).clients.matchAll({
			type: "window",
			includeUncontrolled: true,
		});

		// Try to find an existing tab
		for (const client of clientList) {
			if (client.url.includes("/dashboard") && "focus" in client) {
				// If found, send the task ID and focus the tab
				client.postMessage({
					type: "OPEN_TASK",
					taskId: taskId,
				});
				return client.focus();
			}
		}

		const relativePath = taskId
			? `/dashboard/task-manager?openTask=${taskId}`
			: "/dashboard/task-manager";

		const fullUrl = new URL(relativePath, self.location.origin).href;

		return (self as ServiceWorkerGlobalScope).clients.openWindow(fullUrl);
	};

	// 3. Use waitUntil to keep the Service Worker alive during the redirect
	event.waitUntil(openApp());
});
