const LoadingScreen = () => {
	return (
		<div
			role='status'
			aria-live='polite'
			className='relative flex min-h-svh w-full flex-col items-center justify-center overflow-hidden bg-background'>
			<div
				className='relative grid h-64 w-64 place-items-center'
				aria-hidden='true'>
				{/* Soft accent halo breathing behind the logo */}
				<span className='pointer-events-none absolute h-56 w-56 rounded-full bg-accent/20 blur-2xl motion-safe:animate-pulse [animation-duration:4.2s]' />

				{/* Orbit A: accent satellite on a tilted ellipse */}
				<div className='pointer-events-none absolute inset-0 -rotate-[22deg]'>
					<div className='absolute inset-0 scale-y-[0.42]'>
						<span className='absolute inset-6 rounded-full border border-foreground/20' />
						<div className='absolute inset-0 motion-safe:animate-spin [animation-duration:7.6s]'>
							<span className='absolute left-1/2 top-[18px] h-3 w-3 -translate-x-1/2 rounded-full bg-accent shadow-[0_0_14px_rgba(19,162,52,0.9)]' />
						</div>
					</div>
				</div>

				{/* Orbit B: foreground satellite, wider ring and reversed direction */}
				<div className='pointer-events-none absolute inset-0 rotate-[18deg]'>
					<div className='absolute inset-0 scale-y-[0.42]'>
						<span className='absolute inset-2 rounded-full border border-foreground/15' />
						<div className='absolute inset-0 motion-safe:animate-spin [animation-duration:10.5s] [animation-direction:reverse]'>
							<span className='absolute left-1/2 top-[3px] h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-foreground/85 shadow-[0_0_10px_rgba(var(--foreground),0.45)]' />
						</div>
					</div>
				</div>

				{/* Logo sits above the rings so they pass behind it */}
				<span className='relative z-10 grid h-20 w-20 place-items-center overflow-hidden rounded-full border border-foreground/20 bg-background p-1.5 shadow-2xl ring-4 ring-foreground/[0.03]'>
					<img
						src='/logo.png'
						alt=''
						width={66}
						height={66}
						draggable={false}
						className='h-full w-full rounded-full object-cover select-none'
					/>
				</span>
			</div>

			<p
				className='mt-2 pl-[0.34em] text-[0.82rem] font-bold uppercase tracking-[0.34em] text-foreground/75'
				aria-hidden='true'>
				OrbitDesk
			</p>

			<div
				className='relative mt-3.5 h-0.5 w-40 overflow-hidden rounded-full bg-foreground/15'
				aria-hidden='true'>
				<span className='absolute inset-y-0 left-[30%] w-[40%] rounded-full bg-gradient-to-r from-accent/0 via-accent to-foreground/80 motion-safe:animate-pulse [animation-duration:1.7s]' />
			</div>

			<span className='sr-only'>Loading OrbitDesk…</span>
		</div>
	);
};

export default LoadingScreen;
