import useNetworkStatus from "@/hooks/useNetworkStatus";
import {
	addToTaskSyncQueue,
	deleteTaskFromIndexedDB,
	getTasksFromIndexedDB,
	getTaskSyncQueue,
	removeFromTaskSyncQueue,
	saveTasksToIndexedDB,
	saveTaskToIndexedDB,
	updateTaskInIndexedDB,
} from "@/utils/indexedDb/taskManager";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { UserAuth } from "./AuthContext";
import { supabase } from "@/utils/supabase/supabaseClient";
import {
	addTaskToSupabase,
	buildTaskInsertRow,
	buildTaskUpdateRow,
	deleteTaskFromSupabase,
	fetchUserTasksFromSupabase,
	updateTaskInSupabase,
} from "@/utils/supabase/supabaseService";
import { toast } from "sonner";
import { sortTasksForDisplay } from "@/utils/tasks";
import { retryOnlineFetch } from "@/utils/retryOnlineFetch";

export type Task = {
	id: string;
	title: string;
	description?: string;
	date: string;
	time: string;
	/** Canonical deadline instant (ISO-8601 UTC) */
	dueAt?: string;
	/** IANA zone the due wall time belongs to */
	dueTimezone?: string;
	priority: "High" | "Medium" | "Low";
	category: "Personal" | "Work";
	client?: string;
	projectName?: string;
	isCompleted: boolean;
	hasReminder: boolean;
};

type SelectedTaskFilter = {
	category: "All" | "Personal" | "Work";
	priority: "High" | "Medium" | "Low" | "All";
	activeFilter: string;
};

interface TaskManagerContextType {
	selectedTaskFilter: SelectedTaskFilter;
	setSelectedTaskFilter: React.Dispatch<
		React.SetStateAction<SelectedTaskFilter>
	>;
	searchInput: string;
	setSearchInput: React.Dispatch<React.SetStateAction<string>>;
	tasks: Task[];
	setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
	showViewTaskModal: boolean;
	setShowViewTaskModal: React.Dispatch<React.SetStateAction<boolean>>;
	showAddTaskModal: boolean;
	setShowAddTaskModal: React.Dispatch<React.SetStateAction<boolean>>;
	showDeleteTaskModal: boolean;
	setShowDeleteTaskModal: React.Dispatch<React.SetStateAction<boolean>>;
	selectedTask: Task | null;
	setSelectedTask: React.Dispatch<React.SetStateAction<Task | null>>;
	isAddTask: boolean;
	setIsAddTask: React.Dispatch<React.SetStateAction<boolean>>;
	handleAddTask: (task: Task) => Promise<void>;
	handleEditTask: (task: Task) => Promise<void>;
	handleDeleteTask: (task: Task) => Promise<void>;
	loadTasks: () => Promise<void>;
}

const TaskManagerContext = createContext<TaskManagerContextType | null>(null);

export const TaskManagerProvider = ({
	children,
}: {
	children: React.ReactNode;
}) => {
	const { isOnline } = useNetworkStatus();
	const { session } = UserAuth();
	const user = session?.user;

	const [selectedTaskFilter, setSelectedTaskFilter] =
		useState<SelectedTaskFilter>({
			category: "All",
			priority: "All",
			activeFilter: "Today",
		});

	const [searchInput, setSearchInput] = useState<string>("");
	const [showViewTaskModal, setShowViewTaskModal] = useState<boolean>(false);
	const [showAddTaskModal, setShowAddTaskModal] = useState<boolean>(false);
	const [showDeleteTaskModal, setShowDeleteTaskModal] =
		useState<boolean>(false);

	const [selectedTask, setSelectedTask] = useState<Task | null>(null);
	const [isAddTask, setIsAddTask] = useState(false);

	const [tasks, setTasks] = useState<Task[]>([]);

	const handleAddTask = useCallback(
		async (task: Task) => {
			setTasks((prev) => sortTasksForDisplay([...prev, task]));
			try {
				await saveTaskToIndexedDB(task);
			} catch (cacheError) {
				console.error("Failed to cache task locally:", cacheError);
			}

			if (!user) return;

			if (!isOnline) {
				await addToTaskSyncQueue({
					userId: user.id,
					taskId: task.id,
					type: "create",
					table: "tasks",
					payload: task,
					timestamp: Date.now(),
				});
				return;
			}

			try {
				await addTaskToSupabase(task, user);
			} catch (syncError) {
				console.error("Failed to sync new task — queued for retry:", syncError);
				await addToTaskSyncQueue({
					userId: user.id,
					taskId: task.id,
					type: "create",
					table: "tasks",
					payload: task,
					timestamp: Date.now(),
				});
				toast.error(
					"Saved on this device — we'll sync it when the connection recovers."
				);
			}
		},
		[isOnline, user]
	);

	const handleEditTask = useCallback(
		async (task: Task) => {
			setTasks((prev) =>
				sortTasksForDisplay(prev.map((t) => (t.id === task.id ? task : t)))
			);
			try {
				await updateTaskInIndexedDB(task);
			} catch (cacheError) {
				console.error("Failed to update cached task:", cacheError);
			}

			if (!user) return;

			if (!isOnline) {
				await addToTaskSyncQueue({
					userId: user.id,
					taskId: task.id,
					type: "update",
					table: "tasks",
					payload: task,
					timestamp: Date.now(),
				});
				return;
			}

			try {
				await updateTaskInSupabase(task, user);
			} catch (syncError) {
				console.error("Failed to sync task edit — queued for retry:", syncError);
				await addToTaskSyncQueue({
					userId: user.id,
					taskId: task.id,
					type: "update",
					table: "tasks",
					payload: task,
					timestamp: Date.now(),
				});
				toast.error(
					"Change saved on this device — we'll sync it when the connection recovers."
				);
			}
		},
		[isOnline, user]
	);

	const handleDeleteTask = useCallback(
		async (task: Task) => {
			setTasks((prev) => prev.filter((t) => t.id !== task.id));
			try {
				await deleteTaskFromIndexedDB(task.id);
			} catch (cacheError) {
				console.error("Failed to remove cached task:", cacheError);
			}

			if (!user) return;

			if (!isOnline) {
				await addToTaskSyncQueue({
					userId: user.id,
					taskId: task.id,
					type: "delete",
					table: "tasks",
					payload: { id: task.id },
					timestamp: Date.now(),
				});
				return;
			}

			try {
				await deleteTaskFromSupabase(task.id, user);
			} catch (syncError) {
				console.error(
					"Failed to sync task deletion — queued for retry:",
					syncError
				);
				await addToTaskSyncQueue({
					userId: user.id,
					taskId: task.id,
					type: "delete",
					table: "tasks",
					payload: { id: task.id },
					timestamp: Date.now(),
				});
				toast.error(
					"Removed on this device — we'll finish syncing when the connection recovers."
				);
			}
		},
		[isOnline, user]
	);

	// Flush queued task operations in insertion order. If an op for a task fails,
	// later ops for that same task wait for the next flush so a create can never
	// be overtaken by its own update/delete.
	const processTaskSyncQueue = useCallback(async () => {
		if (!user || !isOnline) return;

		const queue = await getTaskSyncQueue();
		const blockedTasks = new Set<string>();

		for (const op of queue) {
			if (!isOnline) break;
			if (op.userId !== user.id) continue; // another account's entries
			if (blockedTasks.has(op.taskId)) continue;

			let success = false;

			try {
				if (op.type === "create") {
					const task = op.payload as Task;
					const { error } = await supabase
						.from(op.table)
						.insert([buildTaskInsertRow(task, user.id)]);
					if (!error) success = true;
					else console.error("Sync create error:", error);
				} else if (op.type === "update") {
					const task = op.payload as Task;
					const { error } = await supabase
						.from(op.table)
						.update(buildTaskUpdateRow(task))
						.eq("id", task.id)
						.eq("user_id", user.id);
					if (!error) success = true;
					else console.error("Sync update error:", error);
				} else if (op.type === "delete") {
					const payload = op.payload as { id: string };
					const { error } = await supabase
						.from(op.table)
						.delete()
						.eq("id", payload.id)
						.eq("user_id", user.id);
					if (!error) success = true;
					else console.error("Sync delete error:", error);
				}
			} catch (err) {
				console.error("Offline task sync error:", err);
			}

			if (success && typeof op.opId === "number") {
				await removeFromTaskSyncQueue(op.opId);
			} else {
				blockedTasks.add(op.taskId);
				console.warn("Sync failed for task operation:", op);
			}
		}
	}, [isOnline, user]);

	const loadTasks = useCallback(async () => {
		if (isOnline) {
			await processTaskSyncQueue();
		}

		let savedTasks: Task[] = [];
		if (isOnline && user) {
			try {
				savedTasks = await retryOnlineFetch(() =>
					fetchUserTasksFromSupabase(user)
				);
				await saveTasksToIndexedDB(savedTasks);
			} catch (fetchError) {
				// Normal offline-first fallback: keep showing the cached copy
				// silently rather than toasting an error on reconnect.
				console.warn(
					"Failed to fetch tasks from Supabase, using local cache:",
					fetchError
				);
				savedTasks = await getTasksFromIndexedDB();
			}
		} else {
			savedTasks = await getTasksFromIndexedDB();
		}

		setTasks(sortTasksForDisplay(savedTasks));
	}, [isOnline, user, processTaskSyncQueue]);

	useEffect(() => {
		if (user) {
			void loadTasks();
			return;
		}
		setTasks([]);
		setSelectedTask(null);
	}, [user, loadTasks]);

	const values = {
		selectedTaskFilter,
		setSelectedTaskFilter,
		searchInput,
		setSearchInput,
		tasks,
		setTasks,
		showViewTaskModal,
		setShowViewTaskModal,
		showAddTaskModal,
		setShowAddTaskModal,
		selectedTask,
		setSelectedTask,
		isAddTask,
		setIsAddTask,
		showDeleteTaskModal,
		setShowDeleteTaskModal,
		handleAddTask,
		handleDeleteTask,
		handleEditTask,
		loadTasks,
	};

	return (
		<TaskManagerContext.Provider value={values}>
			{children}
		</TaskManagerContext.Provider>
	);
};

export const UseTaskManager = () => {
	const ctx = useContext(TaskManagerContext);
	if (!ctx)
		throw new Error(
			"UseTaskManager must be used within TaskManagerContextProvider"
		);
	return ctx;
};
