import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ClockTime from "@/components/ui/ClockTime";

const stripTags = (html: string) => html.replace(/<[^>]*>/g, "");

describe("ClockTime", () => {
	it("wraps every digit in a fixed 1ch cell without tabular-nums", () => {
		const html = renderToStaticMarkup(
			createElement(ClockTime, { value: "10:38:42" })
		);
		expect(html.match(/data-digit="true"/g)).toHaveLength(6);
		expect(html.match(/w-\[1ch\]/g)).toHaveLength(6);
		expect(html).not.toContain("tabular-nums");
		expect(stripTags(html)).toBe("10:38:42");
	});

	it("keeps colons outside the digit cells", () => {
		const html = renderToStaticMarkup(createElement(ClockTime, { value: "09:05" }));
		expect(html.match(/data-digit="true"/g)).toHaveLength(4);
		expect(html).toContain(">:</span>");
		expect(stripTags(html)).toBe("09:05");
	});

	it("forwards className to the outer span", () => {
		const html = renderToStaticMarkup(
			createElement(ClockTime, { value: "11:11:11", className: "font-black" })
		);
		expect(html.startsWith('<span class="font-black">')).toBe(true);
		expect(stripTags(html)).toBe("11:11:11");
	});
});
