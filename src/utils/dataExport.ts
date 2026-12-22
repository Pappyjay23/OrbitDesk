import type { Task } from "@/context/TaskManagerContext";
import type { TransactionType } from "@/context/FinanceContext";
import { buildTasksCalendar } from "./ics";
import { createZip } from "./zip";

export type ExportCity = {
	city: string;
	timezone: string;
	active: boolean;
	pinned: boolean;
};

export type ExportProfile = {
	id?: string;
	email?: string;
	firstName?: string;
	lastName?: string;
	fullName?: string;
};

export type OrbitDeskExportInput = {
	profile: ExportProfile;
	tasks: Task[];
	transactions: TransactionType[];
	cities: ExportCity[];
	preferences: {
		theme: string;
		viewerTimeZone: string;
		displayCurrency: string;
	};
	now?: Date;
};

export type OrbitDeskExport = {
	filename: string;
	bytes: Uint8Array;
	files: Array<{ name: string; size: number }>;
};

const encoder = new TextEncoder();

/** Build a ZIP containing JSON backups of all user data plus an .ics calendar. */
export const buildOrbitDeskExport = (
	input: OrbitDeskExportInput
): OrbitDeskExport => {
	const now = input.now ?? new Date();
	const exportedAt = now.toISOString();
	const dateLabel = exportedAt.slice(0, 10);

	const files: Array<{ name: string; content: string }> = [
		{
			name: "README.txt",
			content: [
				"OrbitDesk data export",
				`Exported: ${exportedAt}`,
				"",
				"Files in this archive:",
				"- profile.json: account identity fields",
				"- preferences.json: theme, viewer time zone, display currency",
				"- tasks.json: all tasks with UTC deadlines and IANA time zones",
				"- transactions.json: all finance transactions in their original currencies",
				"- cities.json: saved world clock cities and pinned state",
				"- tasks.ics: calendar of tasks with valid deadlines (when present)",
				"",
			].join("\n"),
		},
		{
			name: "profile.json",
			content: JSON.stringify(
				{ exportedAt, ...input.profile },
				null,
				2
			),
		},
		{
			name: "preferences.json",
			content: JSON.stringify(input.preferences, null, 2),
		},
		{
			name: "tasks.json",
			content: JSON.stringify(input.tasks, null, 2),
		},
		{
			name: "transactions.json",
			content: JSON.stringify(input.transactions, null, 2),
		},
		{
			name: "cities.json",
			content: JSON.stringify(input.cities, null, 2),
		},
	];

	const calendar = buildTasksCalendar(input.tasks, now);
	if (calendar) files.push({ name: "tasks.ics", content: calendar });

	const bytes = createZip(files, { date: now });
	return {
		filename: `orbitdesk-export-${dateLabel}.zip`,
		bytes,
		files: files.map((file) => ({
			name: file.name,
			size: encoder.encode(file.content).length,
		})),
	};
};

/** Trigger a browser download for binary content (e.g. the data export ZIP). */
export const downloadBytes = (
	filename: string,
	bytes: Uint8Array,
	mime = "application/zip"
): void => {
	if (typeof document === "undefined") return;
	const blob = new Blob([bytes as BlobPart], { type: mime });
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.style.display = "none";
	document.body.appendChild(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
};
