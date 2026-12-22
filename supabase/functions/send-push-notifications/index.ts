import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY")!;
const VAPID_SUBJECT =
	Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@orbitdesk.app";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// When set, callers (cron / pg_net) must present this value in x-cron-secret.
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";

type TaskNotificationRow = {
	task_id: string;
	user_id: string;
	title: string;
	description: string | null;
	date: string;
	time: string | null;
	endpoint: string;
	p256dh: string;
	auth: string;
	sub_id: string;
};

type TaskSub = { endpoint: string; p256dh: string; auth: string };

type TaskGroup = {
	id: string;
	title: string;
	description: string | null;
	date: string;
	time: string | null;
	subs: TaskSub[];
};

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

const formatReadableTime = (time24: string | null) => {
	if (!time24) return "";
	const [hourStr, minute] = time24.split(":");
	let hour = parseInt(hourStr, 10);
	const period = hour >= 12 ? "PM" : "AM";
	hour = hour % 12 || 12;
	return `${hour}:${minute} ${period}`;
};

/**
 * Formats a date-only value (YYYY-MM-DD) by its calendar components — never
 * via `new Date(dateString)`, which is UTC midnight and shifts a day in
 * negative UTC offsets.
 */
const formatReadableDate = (dateString: string) => {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
	if (!match) return dateString;
	const month = Number(match[2]);
	const day = Number(match[3]);
	const year = Number(match[1]);
	const monthName = MONTHS[month - 1] ?? "";
	const ordinal = [11, 12, 13].includes(day)
		? "th"
		: day % 10 === 1
		? "st"
		: day % 10 === 2
		? "nd"
		: day % 10 === 3
		? "rd"
		: "th";
	return `${day}${ordinal} ${monthName} ${year}`;
};

Deno.serve(async (req) => {
	// Shared-secret guard for scheduler calls (pg_cron / pg_net / external cron).
	if (CRON_SECRET) {
		const provided =
			req.headers.get("x-cron-secret") ??
			req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
			"";
		if (provided !== CRON_SECRET) {
			return json({ error: "Unauthorized" }, 401);
		}
	}

	try {
		const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

		const { data: tasks, error: tasksError } = await supabase.rpc(
			"get_tasks_needing_notification"
		);

		if (tasksError) {
			console.error("RPC error:", tasksError);
			return json({ error: "Failed to load due tasks" }, 500);
		}

		const rows = (tasks ?? []) as TaskNotificationRow[];
		if (rows.length === 0) {
			return json({ success: true, processed: 0, delivered: 0 });
		}

		// 1. Group subscriptions by task
		const taskMap = new Map<string, TaskGroup>();
		for (const row of rows) {
			let group = taskMap.get(row.task_id);
			if (!group) {
				group = {
					id: row.task_id,
					title: row.title,
					description: row.description,
					date: row.date,
					time: row.time,
					subs: [],
				};
				taskMap.set(row.task_id, group);
			}
			group.subs.push({
				endpoint: row.endpoint,
				p256dh: row.p256dh,
				auth: row.auth,
			});
		}

		// 2. Send pushes per task; track real deliveries and dead subscriptions
		const tasksWithDelivery: string[] = [];
		const expiredEndpoints: string[] = [];
		let delivered = 0;

		for (const task of taskMap.values()) {
			const truncatedDesc =
				task.description && task.description.length > 100
					? task.description.slice(0, 100) + "..."
					: task.description || "";

			const dueText = `${formatReadableDate(task.date)} - ${formatReadableTime(
				task.time
			)}`;

			const bodyText = truncatedDesc
				? `${truncatedDesc} | Due: ${dueText}`
				: `Due at ${dueText}`;

			const payload = JSON.stringify({
				title: `⏰ ${task.title}`,
				body: bodyText,
				taskId: task.id,
			});

			let taskDelivered = false;

			await Promise.allSettled(
				task.subs.map(async (sub) => {
					try {
						await webpush.sendNotification(
							{
								endpoint: sub.endpoint,
								keys: { p256dh: sub.p256dh, auth: sub.auth },
							},
							payload,
							{
								vapidDetails: {
									subject: VAPID_SUBJECT,
									publicKey: VAPID_PUBLIC_KEY,
									privateKey: VAPID_PRIVATE_KEY,
								},
							}
						);
						taskDelivered = true;
						delivered += 1;
					} catch (err) {
						const statusCode = (err as { statusCode?: number }).statusCode;
						console.error(
							`Push failed for task ${task.id}:`,
							statusCode ?? "",
							(err as Error).message
						);
						if (statusCode === 410 || statusCode === 404) {
							expiredEndpoints.push(sub.endpoint);
						}
					}
				})
			);

			// Only mark as sent when at least one push actually went through.
			if (taskDelivered) tasksWithDelivery.push(task.id);
		}

		// 3. Clean up subscriptions the push service reported as gone
		if (expiredEndpoints.length > 0) {
			const { error: cleanupError } = await supabase
				.from("push_subscriptions")
				.delete()
				.in("endpoint", expiredEndpoints);
			if (cleanupError) {
				console.error("Failed to clean up expired subscriptions:", cleanupError);
			}
		}

		// 4. Mark delivered tasks as sent
		if (tasksWithDelivery.length > 0) {
			const { error: updateError } = await supabase
				.from("tasks")
				.update({ notification_sent: true })
				.in("id", tasksWithDelivery);
			if (updateError) {
				console.error("Failed to mark notifications sent:", updateError);
			}
		}

		return json({
			success: true,
			processed: taskMap.size,
			delivered,
			markedSent: tasksWithDelivery.length,
			expiredSubscriptionsRemoved: expiredEndpoints.length,
		});
	} catch (err) {
		console.error("send-push-notifications failed:", err);
		return json({ error: "Unexpected error" }, 500);
	}
});
