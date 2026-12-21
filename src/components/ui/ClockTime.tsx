import type { HTMLAttributes } from "react";

interface ClockTimeProps extends HTMLAttributes<HTMLSpanElement> {
	value: string;
}

/**
 * Renders a ticking clock string so digits never change layout width while
 * keeping Satoshi's proportional glyph shapes.
 *
 * `tabular-nums` stabilises widths too, but it swaps in Satoshi's `.tf` digit
 * alternates — the "1" becomes wide/serifed and reads like a monospace font.
 * Instead every digit gets a fixed 1ch cell ("0" is the widest digit in every
 * Satoshi weight, so 1ch fits all of them); colons render at natural width.
 */
const ClockTime = ({ value, className = "", ...rest }: ClockTimeProps) => {
	return (
		<span className={className} {...rest}>
			{Array.from(value).map((char, index) => {
				if (char >= "0" && char <= "9") {
					return (
						<span
							key={index}
							data-digit='true'
							className='inline-block w-[1ch] text-center'>
							{char}
						</span>
					);
				}
				return <span key={index}>{char}</span>;
			})}
		</span>
	);
};

export default ClockTime;
