import ClockTime from "@/components/ui/ClockTime";
import { UserAuth } from "@/context/AuthContext";
import { UseMusicPlayer } from "@/context/MusicPlayerContext";
import { UseTaskManager } from "@/context/TaskManagerContext";
import { FOCUS_DURATION_SECONDS, formatFocusTime } from "@/utils/focus";
import { saveFocusSessionToSupabase } from "@/utils/supabase/supabaseService";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	FiMusic,
	FiPause,
	FiPlay,
	FiRotateCcw,
	FiSkipForward,
	FiX,
} from "react-icons/fi";
import { toast } from "sonner";

type FocusStatus = "idle" | "running" | "paused" | "done";

const FocusMode = ({
	isOpen,
	onClose,
}: {
	isOpen: boolean;
	onClose: () => void;
}) => {
	const { session } = UserAuth();
	const user = session?.user;
	const { tasks } = UseTaskManager();
	const { currentTrack, isPlaying, handlePlayPause, handleNext } =
		UseMusicPlayer();

	const pendingTasks = tasks.filter((task) => !task.isCompleted);

	const [selectedTaskId, setSelectedTaskId] = useState("");
	const [secondsLeft, setSecondsLeft] = useState(FOCUS_DURATION_SECONDS);
	const [status, setStatus] = useState<FocusStatus>("idle");
	const startedAtRef = useRef<string | null>(null);
	const savedRef = useRef(false);

	const elapsedSeconds = FOCUS_DURATION_SECONDS - secondsLeft;

	const persistSession = useCallback(
		async (completed: boolean, durationSeconds: number) => {
			if (!user || savedRef.current || durationSeconds <= 0) return;
			savedRef.current = true;
			try {
				await saveFocusSessionToSupabase(
					{
						taskId: selectedTaskId || null,
						startedAt:
							startedAtRef.current ??
							new Date(Date.now() - durationSeconds * 1000).toISOString(),
						durationSeconds,
						completed,
					},
					user
				);
				toast.success(
					completed
						? "Focus session complete — logged!"
						: "Focus session saved."
				);
			} catch (error) {
				console.error("Failed to save focus session:", error);
				savedRef.current = false;
				toast.error("Couldn't log the focus session.");
			}
		},
		[selectedTaskId, user]
	);

	// Reset whenever the overlay opens.
	useEffect(() => {
		if (isOpen) {
			setStatus("idle");
			setSecondsLeft(FOCUS_DURATION_SECONDS);
			setSelectedTaskId("");
			startedAtRef.current = null;
			savedRef.current = false;
		}
	}, [isOpen]);

	// Countdown tick.
	useEffect(() => {
		if (status !== "running") return;
		const intervalId = window.setInterval(() => {
			setSecondsLeft((prev) => Math.max(0, prev - 1));
		}, 1000);
		return () => window.clearInterval(intervalId);
	}, [status]);

	// Complete when the countdown reaches zero.
	useEffect(() => {
		if (status === "running" && secondsLeft === 0) {
			setStatus("done");
			void persistSession(true, FOCUS_DURATION_SECONDS);
		}
	}, [persistSession, secondsLeft, status]);

	const handleStart = () => {
		if (status === "idle") {
			startedAtRef.current = new Date().toISOString();
			savedRef.current = false;
		}
		setStatus("running");
	};

	const handleReset = () => {
		setStatus("idle");
		setSecondsLeft(FOCUS_DURATION_SECONDS);
		startedAtRef.current = null;
		savedRef.current = false;
	};

	const finishEarly = async () => {
		if ((status === "running" || status === "paused") && elapsedSeconds > 0) {
			await persistSession(false, elapsedSeconds);
		}
		onClose();
	};

	const closeSession = useCallback(() => {
		// Only log a partial session when it actually ran for a meaningful time.
		if (
			(status === "running" || status === "paused") &&
			elapsedSeconds >= 60 &&
			!savedRef.current
		) {
			void persistSession(false, elapsedSeconds);
		}
		onClose();
	}, [elapsedSeconds, onClose, persistSession, status]);

	// Escape closes the overlay (and saves a partial session if applicable).
	useEffect(() => {
		if (!isOpen) return;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") closeSession();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [closeSession, isOpen]);

	if (!isOpen) return null;

	return (
		<div
			role='dialog'
			aria-modal='true'
			aria-label='Focus mode'
			className='fixed inset-0 z-[1200] flex flex-col items-center justify-center gap-7 overflow-y-auto bg-background/95 px-6 py-12 text-foreground backdrop-blur-md'>
			<button
				type='button'
				onClick={closeSession}
				aria-label='Close focus mode'
				className='absolute top-6 right-6 text-2xl text-foreground/70 hover:text-foreground cursor-pointer'>
				<FiX />
			</button>

			<div className='flex flex-col items-center gap-1 text-center'>
				<span className='text-[11px] font-bold uppercase tracking-[0.25em] text-foreground/60'>
					Focus mode
				</span>
				<h2 className='text-2xl md:text-3xl font-bold'>Your own world</h2>
				<p className='max-w-md text-sm text-foreground/70'>
					Pick a task, start the timer and let your music carry the next 25
					minutes.
				</p>
			</div>

			{pendingTasks.length > 0 && (
				<label className='flex flex-col items-center gap-1 text-xs text-foreground/70'>
					Focusing on
					<select
						value={selectedTaskId}
						onChange={(event) => setSelectedTaskId(event.target.value)}
						disabled={status === "running"}
						className='mt-1 min-w-[260px] max-w-[90vw] rounded-lg border border-foreground/20 bg-background px-3 py-2 text-sm font-medium text-foreground outline-none focus:border-foreground disabled:opacity-60'>
						<option value=''>No specific task</option>
						{pendingTasks.map((task) => (
							<option key={task.id} value={task.id}>
								{task.title}
							</option>
						))}
					</select>
				</label>
			)}

			<div className='flex items-center justify-center font-black text-[24vw] md:text-[9rem] leading-none'>
				<ClockTime value={formatFocusTime(secondsLeft)} />
			</div>

			{status === "done" && (
				<p className='text-base md:text-lg font-semibold'>
					Session complete — nice work! 🎉
				</p>
			)}

			<div className='flex flex-wrap items-center justify-center gap-3 text-sm'>
				{status === "running" ? (
					<button
						type='button'
						onClick={() => setStatus("paused")}
						className='flex items-center gap-2 rounded-full bg-foreground px-6 py-3 font-bold text-background cursor-pointer active:scale-95 transition-transform'>
						<FiPause />
						Pause
					</button>
				) : (
					<button
						type='button'
						onClick={handleStart}
						disabled={status === "done"}
						className='flex items-center gap-2 rounded-full bg-foreground px-6 py-3 font-bold text-background cursor-pointer active:scale-95 transition-transform disabled:opacity-60 disabled:cursor-default'>
						<FiPlay />
						{status === "paused"
							? "Resume"
							: status === "done"
							? "Completed"
							: "Start focus"}
					</button>
				)}
				<button
					type='button'
					onClick={handleReset}
					disabled={status === "idle"}
					className='flex items-center gap-2 rounded-full border border-foreground/25 px-5 py-3 font-semibold cursor-pointer hover:bg-foreground/10 disabled:opacity-40 disabled:cursor-default transition-colors'>
					<FiRotateCcw />
					Reset
				</button>
				{(status === "running" || status === "paused") && (
					<button
						type='button'
						onClick={() => void finishEarly()}
						className='rounded-full px-4 py-3 font-semibold underline underline-offset-4 cursor-pointer hover:opacity-70'>
						Finish early
					</button>
				)}
			</div>

			<div className='flex items-center gap-3 rounded-full border border-foreground/15 bg-foreground/5 px-4 py-2 text-xs'>
				<button
					type='button'
					onClick={handlePlayPause}
					aria-label={isPlaying ? "Pause music" : "Play focus music"}
					className='text-base cursor-pointer'>
					{isPlaying ? <FiPause /> : <FiMusic />}
				</button>
				<span>
					{isPlaying ? "Now playing: " : "Play focus music: "}
					<strong>{currentTrack.title}</strong> — {currentTrack.artist}
				</span>
				<button
					type='button'
					onClick={handleNext}
					aria-label='Next track'
					className='text-base cursor-pointer'>
					<FiSkipForward />
				</button>
			</div>
		</div>
	);
};

export default FocusMode;
