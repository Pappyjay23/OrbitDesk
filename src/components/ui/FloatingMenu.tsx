import {
	computeFloatingPosition,
	type FloatingAlign,
	type FloatingPosition,
} from "@/utils/floatingPosition";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type CSSProperties,
	type ReactNode,
	type RefObject,
} from "react";
import { createPortal } from "react-dom";

const DEFAULT_GAP = 8;
const DEFAULT_MARGIN = 8;

interface FloatingMenuProps {
	open: boolean;
	anchorRef: RefObject<HTMLElement | null>;
	onClose: () => void;
	children: ReactNode;
	align?: FloatingAlign;
	/** Pixel width, or "anchor" to match the trigger width. */
	width?: number | "anchor";
	minWidth?: number;
	maxHeightCap?: number;
	gap?: number;
	margin?: number;
	className?: string;
	/** Focused once after the menu is positioned and visible (e.g. a search input). */
	initialFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Portaled, viewport-aware dropdown panel shared by the app's selects.
 * Renders to document.body so overflow-hidden/scrollable parents and modal
 * stacking contexts never clip it, and flips above the trigger when needed.
 */
const FloatingMenu = ({
	open,
	anchorRef,
	onClose,
	children,
	align = "start",
	width = "anchor",
	minWidth = 0,
	maxHeightCap,
	gap = DEFAULT_GAP,
	margin = DEFAULT_MARGIN,
	className = "",
	initialFocusRef,
}: FloatingMenuProps) => {
	const menuRef = useRef<HTMLDivElement>(null);
	const hasFocusedRef = useRef(false);
	const [position, setPosition] = useState<FloatingPosition | null>(null);

	const updatePosition = useCallback(() => {
		const anchor = anchorRef.current;
		const menu = menuRef.current;
		if (!anchor || !menu) return;

		const rect = anchor.getBoundingClientRect();
		const viewportWidth = window.innerWidth;
		const viewportHeight = window.innerHeight;
		const maxWidth = Math.max(0, viewportWidth - margin * 2);
		const baseWidth =
			width === "anchor"
				? Math.max(rect.width, minWidth)
				: Math.max(width, minWidth);
		const menuWidth = Math.min(Math.max(baseWidth, 0), maxWidth);
		// Use the outer height (content + borders) so a fitting menu never
		// overflows by the 2px border and paints an unnecessary scrollbar.
		const borderY = Math.max(0, menu.offsetHeight - menu.clientHeight);
		const naturalHeight = menu.scrollHeight + borderY;

		setPosition(
			computeFloatingPosition({
				trigger: rect,
				menuHeight: naturalHeight,
				menuWidth,
				viewportWidth,
				viewportHeight,
				align,
				gap,
				margin,
				maxHeightCap,
			})
		);
	}, [anchorRef, align, gap, margin, maxHeightCap, minWidth, width]);

	useLayoutEffect(() => {
		if (!open) {
			setPosition(null);
			return;
		}
		updatePosition();
	}, [open, updatePosition]);

	// autoFocus cannot succeed during the hidden measurement render, so focus
	// the configured input explicitly once the visible menu is positioned.
	useEffect(() => {
		if (!open) {
			hasFocusedRef.current = false;
			return;
		}
		if (!position || hasFocusedRef.current) return;
		const target = initialFocusRef?.current;
		if (!target) return;
		hasFocusedRef.current = true;
		target.focus({ preventScroll: true });
	}, [open, position, initialFocusRef]);

	// Dismiss on outside pointerdown and Escape. Escape is stopped in capture
	// so closing a dropdown inside a modal doesn't also close the modal.
	useEffect(() => {
		if (!open) return;

		const handlePointerDown = (event: PointerEvent) => {
			const target = event.target as Node | null;
			if (!target) return;
			if (anchorRef.current?.contains(target)) return;
			if (menuRef.current?.contains(target)) return;
			onClose();
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			event.preventDefault();
			event.stopPropagation();
			onClose();
			anchorRef.current
				?.querySelector<HTMLElement>("button, [role='button']")
				?.focus({ preventScroll: true });
		};

		document.addEventListener("pointerdown", handlePointerDown);
		window.addEventListener("keydown", handleKeyDown, true);
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown);
			window.removeEventListener("keydown", handleKeyDown, true);
		};
	}, [open, onClose, anchorRef]);

	// Keep the menu attached while the page or viewport changes. Scrolls inside
	// the menu itself are ignored so its list can scroll independently.
	useEffect(() => {
		if (!open) return;

		let frame = 0;
		const scheduleUpdate = () => {
			if (frame) return;
			frame = window.requestAnimationFrame(() => {
				frame = 0;
				updatePosition();
			});
		};
		const handleScroll = (event: Event) => {
			if (
				event.target instanceof Node &&
				menuRef.current?.contains(event.target)
			) {
				return;
			}
			scheduleUpdate();
		};

		window.addEventListener("scroll", handleScroll, true);
		window.addEventListener("resize", scheduleUpdate);
		window.visualViewport?.addEventListener("resize", scheduleUpdate);
		window.visualViewport?.addEventListener("scroll", scheduleUpdate);
		return () => {
			if (frame) window.cancelAnimationFrame(frame);
			window.removeEventListener("scroll", handleScroll, true);
			window.removeEventListener("resize", scheduleUpdate);
			window.visualViewport?.removeEventListener("resize", scheduleUpdate);
			window.visualViewport?.removeEventListener("scroll", scheduleUpdate);
		};
	}, [open, updatePosition]);

	if (!open || typeof document === "undefined") return null;

	// First render is hidden and used only to measure natural content height.
	const hiddenWidth =
		width === "anchor" ? Math.max(minWidth, 160) : Math.max(width, minWidth);
	const style: CSSProperties = position
		? {
				position: "fixed",
				left: position.left,
				width: position.width,
				maxWidth: position.maxWidth,
				maxHeight: position.maxHeight,
				overflowY: position.scrolls ? ("auto" as const) : ("hidden" as const),
				visibility: "visible",
				...(position.placement === "top"
					? { bottom: position.bottom }
					: { top: position.top }),
		  }
		: {
				position: "fixed",
				left: 0,
				top: 0,
				width: hiddenWidth,
				maxWidth: `calc(100vw - ${margin * 2}px)`,
				maxHeight:
					maxHeightCap !== undefined
						? Math.min(maxHeightCap, 10000)
						: `calc(100vh - ${margin * 2}px)`,
				overflow: "hidden",
				visibility: "hidden",
		  };

	return createPortal(
		<div
			ref={menuRef}
			data-floating-menu='true'
			data-placement={position?.placement}
			style={style}
			className={`z-[1200] overscroll-contain rounded-lg border border-foreground/20 bg-background text-foreground shadow-xl ${className}`}>
			{children}
		</div>,
		document.body
	);
};

export default FloatingMenu;
