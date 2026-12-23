import type { ClockCity } from "@/context/WorldClockContext";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabaseClient";
import type { TransactionType } from "@/context/FinanceContext";
import type { Task } from "@/context/TaskManagerContext";
import { formatReadableDate, formatReadableTime } from "..";
import { normalizeTransactionCurrency } from "@/utils/currency";
import { formatTaskDeadline, resolveTaskDeadline } from "@/utils/tasks";

export const syncCityToSupabase = async (city: ClockCity, user: User) => {
	if (!user) return;

	const { error } = await supabase.from("cities").insert([
		{
			id: city.id,
			user_id: user.id,
			city: city.city,
			timezone: city.timezone,
			pinned: city.pinned,
		},
	]);

	if (error) throw error;
};

type CityTarget = {
	/** Server UUID; preferred so same-timezone places stay independent. */
	cityId?: string;
	/** Legacy fallback for cached rows / queued ops created before UUID keys. */
	timezone?: string;
	user: User;
};

const assertCityTarget = (cityId?: string, timezone?: string) => {
	if (!cityId && !timezone) {
		throw new Error("A city id or timezone is required");
	}
};

export const updateCityPinnedInSupabase = async ({
	cityId,
	timezone,
	pinned,
	user,
}: CityTarget & {
	pinned: boolean;
}) => {
	if (!user) return;
	assertCityTarget(cityId, timezone);

	const base = supabase
		.from("cities")
		.update({ pinned })
		.eq("user_id", user.id);
	const { error } = cityId
		? await base.eq("id", cityId)
		: await base.eq("timezone", timezone as string);

	if (error) throw error;
};

export const fetchUserCities = async (user: User): Promise<ClockCity[]> => {
	if (!user) return [];

	const { data, error } = await supabase
		.from("cities")
		.select("id, city, timezone, created_at, pinned")
		.eq("user_id", user.id)
		.order("created_at", { ascending: true })
		.order("city", { ascending: true })
		.order("id", { ascending: true });

	if (error) throw error;

	return (data || [])
		.filter((d) => Boolean(d.id && d.timezone))
		.map((d) => ({
			id: d.id as string,
			city: d.city ?? "",
			timezone: d.timezone as string,
			active: false,
			pinned: Boolean(d.pinned),
			createdAt:
				typeof d.created_at === "string" ? d.created_at : undefined,
		}));
};

export const deleteCityFromSupabase = async ({
	cityId,
	timezone,
	user,
}: CityTarget) => {
	if (!user) return;
	assertCityTarget(cityId, timezone);

	const base = supabase.from("cities").delete().eq("user_id", user.id);
	const { error } = cityId
		? await base.eq("id", cityId)
		: await base.eq("timezone", timezone as string);

	if (error) throw error;
};

export const buildTransactionInsertRow = (
	transaction: TransactionType,
	userId: string
) => ({
	id: transaction.id,
	transaction_type: transaction.transactionType,
	category: transaction.category,
	description: transaction.description,
	amount: transaction.amount,
	currency: normalizeTransactionCurrency(transaction.currency),
	date: transaction.date,
	time: transaction.time,
	user_id: userId,
});

export const buildTransactionUpdateRow = (transaction: TransactionType) => ({
	transaction_type: transaction.transactionType,
	category: transaction.category,
	description: transaction.description,
	amount: transaction.amount,
	currency: normalizeTransactionCurrency(transaction.currency),
	date: transaction.date,
	time: transaction.time,
	updated_at: new Date().toISOString(),
});

/** Throws on failure so callers can queue the write and inform the user. */
export const addTransactionToSupabase = async (
	transaction: TransactionType,
	user: User
) => {
	if (!user) return;

	const { error } = await supabase
		.from("transactions")
		.insert([buildTransactionInsertRow(transaction, user.id)]);
	if (error) throw error;
};

/** Throws on failure so callers can queue the write and inform the user. */
export const updateTransactionInSupabase = async (
	transaction: TransactionType,
	user: User
) => {
	if (!user) return;

	const { error } = await supabase
		.from("transactions")
		.update(buildTransactionUpdateRow(transaction))
		.eq("id", transaction.id)
		.eq("user_id", user.id);
	if (error) throw error;
};

export const deleteTransactionFromSupabase = async (
	transactionId: string,
	user: User
) => {
	if (!user) return;

	const { error } = await supabase
		.from("transactions")
		.delete()
		.eq("id", transactionId)
		.eq("user_id", user.id);
	if (error) throw error;
};

export const fetchUserTransactionsFromSupabase = async (
	user: User
): Promise<TransactionType[]> => {
	if (!user) return [];

	const { data, error } = await supabase
		.from("transactions")
		.select("*")
		.eq("user_id", user.id)
		.order("created_at", { ascending: false });

	if (error) throw error;

	return (data ?? []).map((item) => ({
		id: item.id,
		transactionType: item.transaction_type,
		category: (item.category ?? "").split(" ").join("_"),
		description: item.description ?? "",
		amount: item.amount,
		currency: normalizeTransactionCurrency(item.currency),
		date: item.date,
		time: item.time,
	})) as TransactionType[];
};

/**
 * Row written on task creation. The canonical deadline is `due_at` (UTC
 * instant) + `due_timezone` (IANA zone of the picked wall time); `date`,
 * `time` and `task_timestamp` are kept in sync for display and legacy readers.
 */
export const buildTaskInsertRow = (task: Task, userId: string) => {
	const { dueAt, dueTimezone, wallDate, wallTime } = resolveTaskDeadline(task);
	return {
		id: task.id,
		title: task.title,
		description: task.description ?? "",
		date: wallDate,
		time: wallTime || null,
		task_timestamp: dueAt,
		due_at: dueAt,
		due_timezone: dueTimezone,
		priority: task.priority,
		category: task.category,
		client: task.client ?? "",
		project_name: task.projectName ?? "",
		is_completed: task.isCompleted,
		has_reminder: task.hasReminder,
		user_id: userId,
	};
};

/** Update payload for an existing task row. */
export const buildTaskUpdateRow = (task: Task) => {
	const { dueAt, dueTimezone, wallDate, wallTime } = resolveTaskDeadline(task);

	let notificationReset: Record<string, boolean> = {};
	if (task.hasReminder && dueAt && new Date(dueAt).getTime() > Date.now()) {
		notificationReset = {
			notification_sent: false,
			notification_acknowledged: false,
		};
	}

	return {
		title: task.title,
		description: task.description ?? "",
		date: wallDate,
		time: wallTime || null,
		task_timestamp: dueAt,
		due_at: dueAt,
		due_timezone: dueTimezone,
		priority: task.priority,
		category: task.category,
		client: task.client ?? "",
		project_name: task.projectName ?? "",
		is_completed: task.isCompleted,
		has_reminder: task.hasReminder,
		updated_at: new Date().toISOString(),
		...notificationReset,
	};
};

/** Throws on failure so callers can queue the write and inform the user. */
export const addTaskToSupabase = async (task: Task, user: User) => {
	if (!user) return;

	const { error } = await supabase
		.from("tasks")
		.insert([buildTaskInsertRow(task, user.id)]);
	if (error) throw error;
};

/** Throws on failure so callers can queue the write and inform the user. */
export const updateTaskInSupabase = async (task: Task, user: User) => {
	if (!user) return;

	const { error } = await supabase
		.from("tasks")
		.update(buildTaskUpdateRow(task))
		.eq("id", task.id)
		.eq("user_id", user.id);
	if (error) throw error;
};

export const deleteTaskFromSupabase = async (taskId: string, user: User) => {
	if (!user) return;

	const { error } = await supabase
		.from("tasks")
		.delete()
		.eq("id", taskId)
		.eq("user_id", user.id);
	if (error) throw error;
};

export const fetchUserTasksFromSupabase = async (user: User): Promise<Task[]> => {
	if (!user) return [];

	const { data, error } = await supabase
		.from("tasks")
		.select("*")
		.eq("user_id", user.id)
		.order("due_at", { ascending: false, nullsFirst: false });

	if (error) throw error;

	return (data ?? []).map((item) => {
		// Canonical deadline: due_at (UTC) + due_timezone (IANA). Legacy rows fall
		// back to task_timestamp and, when the zone is unknown, the viewer's zone.
		const dueAt: string | null = item.due_at ?? item.task_timestamp ?? null;
		const dueTimezone: string | null = item.due_timezone ?? null;

		let date = formatReadableDate(item.date ?? "");
		let time = formatReadableTime(
			typeof item.time === "string" ? item.time.slice(0, 5) : ""
		);

		if (dueAt) {
			const formatted = formatTaskDeadline(dueAt, dueTimezone);
			date = formatted.date;
			time = formatted.time;
		}

		return {
			id: item.id,
			title: item.title,
			description: item.description ?? "",
			date,
			time,
			dueAt: dueAt ?? undefined,
			dueTimezone: dueTimezone ?? undefined,
			priority: item.priority,
			category: item.category,
			client: item.client ?? "",
			projectName: item.project_name ?? "",
			isCompleted: Boolean(item.is_completed),
			hasReminder: Boolean(item.has_reminder),
		} as Task;
	});
};
