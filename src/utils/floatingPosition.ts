export type FloatingRect = {
	top: number;
	bottom: number;
	left: number;
	right: number;
	width: number;
	height: number;
};

export type FloatingAlign = "start" | "end";

export type FloatingPositionOptions = {
	trigger: FloatingRect;
	/** Natural (uncapped) content height of the menu. */
	menuHeight: number;
	menuWidth: number;
	viewportWidth: number;
	viewportHeight: number;
	align?: FloatingAlign;
	gap?: number;
	margin?: number;
	/** Optional display cap independent of viewport space (e.g. 240px). */
	maxHeightCap?: number;
};

export type FloatingPosition = {
	placement: "top" | "bottom";
	left: number;
	top?: number;
	bottom?: number;
	width: number;
	maxWidth: number;
	maxHeight: number;
	/** True only when content is taller than the chosen side and must scroll. */
	scrolls: boolean;
};

export const FLOATING_GAP = 8;
export const FLOATING_MARGIN = 8;

/**
 * Position a fixed floating menu relative to its trigger.
 *
 * Prefers opening below; flips above when below doesn't fit and above has
 * room (or more room); caps height to the chosen side so the menu scrolls
 * internally instead of leaving the viewport; clamps horizontally within the
 * viewport margins.
 */
export const computeFloatingPosition = ({
	trigger,
	menuHeight,
	menuWidth,
	viewportWidth,
	viewportHeight,
	align = "start",
	gap = FLOATING_GAP,
	margin = FLOATING_MARGIN,
	maxHeightCap,
}: FloatingPositionOptions): FloatingPosition => {
	const availableWidth = Math.max(0, viewportWidth - margin * 2);
	const width = Math.min(Math.max(0, menuWidth), availableWidth);

	const preferredLeft =
		align === "end" ? trigger.right - width : trigger.left;
	const maxLeft = Math.max(margin, viewportWidth - margin - width);
	const left = Math.min(Math.max(margin, preferredLeft), maxLeft);

	const spaceBelow = Math.max(
		0,
		viewportHeight - trigger.bottom - gap - margin
	);
	const spaceAbove = Math.max(0, trigger.top - gap - margin);
	const naturalHeight = Math.max(0, menuHeight);
	const maxAllowedHeight = Math.min(
		naturalHeight,
		maxHeightCap ?? Number.POSITIVE_INFINITY
	);

	let placement: "top" | "bottom";
	if (maxAllowedHeight <= spaceBelow) {
		placement = "bottom";
	} else if (maxAllowedHeight <= spaceAbove) {
		placement = "top";
	} else {
		placement = spaceAbove > spaceBelow ? "top" : "bottom";
	}

	const availableHeight = placement === "top" ? spaceAbove : spaceBelow;
	const maxHeight = Math.max(0, Math.min(maxAllowedHeight, availableHeight));
	const scrolls = naturalHeight > maxHeight + 0.5;

	if (placement === "top") {
		return {
			placement,
			left,
			bottom: viewportHeight - trigger.top + gap,
			width,
			maxWidth: availableWidth,
			maxHeight,
			scrolls,
		};
	}

	return {
		placement,
		left,
		top: trigger.bottom + gap,
		width,
		maxWidth: availableWidth,
		maxHeight,
		scrolls,
	};
};
