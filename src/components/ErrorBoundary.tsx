import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
	children: ReactNode;
}

interface ErrorBoundaryState {
	hasError: boolean;
}

/**
 * Catches rendering errors anywhere below it so a single broken view never
 * leaves the user staring at a blank screen. Local data stays untouched.
 */
class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
	state: ErrorBoundaryState = { hasError: false };

	static getDerivedStateFromError(): ErrorBoundaryState {
		return { hasError: true };
	}

	componentDidCatch(error: Error, info: ErrorInfo) {
		console.error("Unhandled UI error:", error, info.componentStack);
	}

	render() {
		if (this.state.hasError) {
			return (
				<div className='min-h-svh flex flex-col items-center justify-center gap-4 bg-background text-foreground p-6 text-center'>
					<h1 className='text-2xl font-bold'>Something went wrong</h1>
					<p className='text-sm text-foreground/70 max-w-md'>
						An unexpected error interrupted OrbitDesk. Your saved data is safe
						— reload to continue.
					</p>
					<button
						type='button'
						onClick={() => window.location.reload()}
						className='bg-foreground text-background px-6 py-3 rounded-full font-bold cursor-pointer active:scale-95 transition-all'>
						Reload OrbitDesk
					</button>
				</div>
			);
		}

		return this.props.children;
	}
}

export default ErrorBoundary;
