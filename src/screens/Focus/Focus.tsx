import ClockTime from "@/components/ui/ClockTime";
import { UseMusicPlayer } from "@/context/MusicPlayerContext";
import {
	clampFocusMinutes,
	DEFAULT_FOCUS_MINUTES,
	FOCUS_MAX_MINUTES,
	FOCUS_MIN_MINUTES,
	FOCUS_PRESETS,
	formatFocusTime,
} from "@/utils/focus";
import { useCallback, useEffect, useState } from "react";
import {
	FiArrowLeft,
	FiMusic,
	FiPause,
	FiPlay,
	FiRotateCcw,
	FiSkipForward,
} from "react-icons/fi";
import { Link, useNavigate } from "react-router-dom";

type FocusStatus = "idle" | "running" | "paused" | "done";
const STORAGE_KEY = "orbitdesk_focus_minutes";

const readSavedMinutes = (): number => {
	try {
		const saved = Number(localStorage.getItem(STORAGE_KEY));
		return Number.isFinite(saved) && saved > 0
			? clampFocusMinutes(saved)
			: DEFAULT_FOCUS_MINUTES;
	} catch {
		return DEFAULT_FOCUS_MINUTES;
	}
};

/**
 * Full-screen Focus workspace ("your own world"): choose a duration, run a
 * countdown and listen to music. Deliberately supports nothing else.
 */
const FocusScreen = () => {
	const navigate = useNavigate();
	const { currentTrack, isPlaying, handlePlayPause, handleNext } =
		UseMusicPlayer();

	const [minutes, setMinutes] = useState<number>(() => readSavedMinutes());
	const [customInput, setCustomInput] = useState<string>(() =>
		String(readSavedMinutes())
	);
	const [secondsLeft, setSecondsLeft] = useState<number>(
		() => readSavedMinutes() * 60
	);
	const [status, setStatus] = useState<FocusStatus>("idle");

	const editable = status === "idle" || status === "done";

	useEffect(() => {
		try {
			localStorage.setItem(STORAGE_KEY, String(minutes));
		} catch {
			// Storage unavailable (private mode) — duration simply isn't remembered.
		}
	}, [minutes]);

	// Countdown tick
	useEffect(() => {
		if (status !== "running") return;
		const intervalId = window.setInterval(() => {
			setSecondsLeft((prev) => Math.max(0, prev - 1));
		}, 1000);
		return () => window.clearInterval(intervalId);
	}, [status]);

	// Complete when the countdown reaches zero
	useEffect(() => {
		if (status === "running" && secondsLeft === 0) {
			setStatus("done");
		}
	}, [secondsLeft, status]);

	const applyMinutes = (next: number) => {
		const clamped = clampFocusMinutes(next);
		setMinutes(clamped);
		setCustomInput(String(clamped));
		setSecondsLeft(clamped * 60);
		setStatus("idle");
	};

	const handleCustomChange = (raw: string) => {
		setCustomInput(raw);
		if (/^\d+$/.test(raw)) {
			const parsed = Number(raw);
			if (parsed >= FOCUS_MIN_MINUTES && parsed <= FOCUS_MAX_MINUTES) {
				setMinutes(parsed);
				setSecondsLeft(parsed * 60);
				setStatus("idle");
			}
		}
	};

	const normalizeCustomInput = () => {
		const parsed = Number(customInput);
		applyMinutes(Number.isFinite(parsed) && parsed > 0 ? parsed : minutes);
	};

	const leaveFocus = useCallback(() => navigate("/dashboard"), [navigate]);

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") leaveFocus();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [leaveFocus]);

	return (
		<div className='flex min-h-svh w-full flex-col bg-background text-foreground'>
			<header className='flex items-center justify-between gap-4 px-5 py-4 md:px-8'>
				<Link
					to='/dashboard'
					className='flex items-center gap-2 text-sm font-semibold text-foreground/75 hover:text-foreground transition-colors'>
					<FiArrowLeft />
					Back to dashboard
				</Link>
				<span className='text-[11px] font-bold uppercase tracking-[0.25em] text-foreground/50'>
					Focus mode
				</span>
			</header>

			<main className='flex flex-1 flex-col items-center justify-center gap-7 px-6 py-8 text-center'>
				<div className='flex flex-col items-center gap-1'>
					<h1 className='text-2xl font-bold md:text-3xl'>Your own world</h1>
					<p className='max-w-md text-sm text-foreground/70'>
						Choose how long you want to focus, press start, and let your music
						carry the next block of deep work.
					</p>
				</div>

				<div className='flex flex-col items-center gap-3'>
					<div
						className='flex flex-wrap items-center justify-center gap-2'
						role='group'
						aria-label='Focus duration presets'>
						{FOCUS_PRESETS.map((preset) => (
							<button
								key={preset}
								type='button'
								disabled={!editable}
								aria-pressed={minutes === preset}
								onClick={() => applyMinutes(preset)}
								className={`rounded-full border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default ${
									minutes === preset
										? "border-foreground bg-foreground text-background"
										: "border-foreground/25 hover:bg-foreground/10"
								}`}>
								{preset} min
							</button>
						))}
						<label className='flex items-center gap-2 rounded-full border border-foreground/25 px-2 py-1 text-xs font-semibold'>
							<span className='pl-2 text-foreground/70'>Custom</span>
							<input
								type='text'
								inputMode='numeric'
								aria-label='Custom focus minutes'
								value={customInput}
								disabled={!editable}
								onChange={(event) => handleCustomChange(event.target.value)}
								onBlur={normalizeCustomInput}
								className='w-12 rounded-full bg-transparent px-2 py-1 text-center outline-none focus:bg-foreground/10 disabled:opacity-50'
							/>
							<span className='pr-2 text-foreground/70'>min</span>
						</label>
					</div>
					<p className='text-[11px] text-foreground/55'>
						Custom durations allow {FOCUS_MIN_MINUTES}–{FOCUS_MAX_MINUTES} minutes.
					</p>
				</div>

				<div
					className='flex items-center justify-center font-black text-[24vw] md:text-[9rem] leading-none'
					role='timer'
					aria-live='off'>
					<ClockTime value={formatFocusTime(secondsLeft)} />
				</div>

				{status === "done" && (
					<p className='text-base font-semibold md:text-lg'>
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
							onClick={() => setStatus("running")}
							disabled={status === "done"}
							className='flex items-center gap-2 rounded-full bg-foreground px-6 py-3 font-bold text-background cursor-pointer active:scale-95 transition-transform disabled:cursor-default disabled:opacity-60'>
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
						onClick={() => {
							setSecondsLeft(minutes * 60);
							setStatus("idle");
						}}
						disabled={status === "idle"}
						className='flex items-center gap-2 rounded-full border border-foreground/25 px-5 py-3 font-semibold cursor-pointer hover:bg-foreground/10 disabled:cursor-default disabled:opacity-40 transition-colors'>
						<FiRotateCcw />
						Reset
					</button>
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
			</main>
		</div>
	);
};

export default FocusScreen;
