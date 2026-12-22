import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const SITE_ORIGIN = "https://orbit-desk-vp.vercel.app/";
const OG_IMAGE_PATH = "public/og-image.jpg";
const OG_IMAGE_URL = `${SITE_ORIGIN}og-image.jpg`;
const MAX_WHATSAPP_IMAGE_BYTES = 600 * 1024;

type MetaTags = Map<string, string[]>;

const parseMetaTags = (html: string): MetaTags => {
	const tags: MetaTags = new Map();
	for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
		const attrs = new Map<string, string>();
		for (const attr of match[0].matchAll(
			/([a-zA-Z_:][\w:.-]*)\s*=\s*"([^"]*)"/g
		)) {
			attrs.set(attr[1].toLowerCase(), attr[2]);
		}
		const key = (attrs.get("property") ?? attrs.get("name") ?? "").toLowerCase();
		if (!key) continue;
		const values = tags.get(key) ?? [];
		values.push(attrs.get("content") ?? "");
		tags.set(key, values);
	}
	return tags;
};

const readJpegDimensions = (bytes: Uint8Array) => {
	expect([bytes[0], bytes[1]]).toEqual([0xff, 0xd8]);
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let offset = 2;
	while (offset + 9 < bytes.length) {
		if (bytes[offset] !== 0xff) {
			offset += 1;
			continue;
		}
		let marker = bytes[offset + 1];
		while (marker === 0xff) {
			offset += 1;
			marker = bytes[offset + 1];
		}
		if (
			marker === 0xd8 ||
			marker === 0xd9 ||
			marker === 0x01 ||
			(marker >= 0xd0 && marker <= 0xd7)
		) {
			offset += 2;
			continue;
		}
		if (marker === 0xda) break;
		const isSof =
			marker >= 0xc0 &&
			marker <= 0xcf &&
			marker !== 0xc4 &&
			marker !== 0xc8 &&
			marker !== 0xcc;
		if (isSof) {
			return {
				height: view.getUint16(offset + 5),
				width: view.getUint16(offset + 7),
			};
		}
		offset += 2 + view.getUint16(offset + 2);
	}
	throw new Error("No JPEG SOF marker found");
};

const html = readFileSync(path.join(ROOT, "index.html"), "utf8");
const meta = parseMetaTags(html);

const singleMeta = (key: string) => {
	const values = meta.get(key) ?? [];
	expect(values, `${key} should appear exactly once`).toHaveLength(1);
	return values[0];
};

describe("Open Graph metadata contract", () => {
	it("ships complete, single-value Open Graph and Twitter tags", () => {
		const required = [
			"description",
			"og:title",
			"og:description",
			"og:type",
			"og:url",
			"og:site_name",
			"og:image",
			"og:image:alt",
			"og:image:width",
			"og:image:height",
			"twitter:card",
			"twitter:title",
			"twitter:description",
			"twitter:image",
			"twitter:image:alt",
		];
		for (const key of required) {
			expect(singleMeta(key).trim().length, key).toBeGreaterThan(0);
		}

		expect(html).toMatch(/<title>[^<]+<\/title>/i);
		expect(singleMeta("og:type")).toBe("website");
		expect(singleMeta("og:site_name")).toBe("OrbitDesk");
		expect(singleMeta("twitter:card")).toBe("summary_large_image");
		expect(singleMeta("description")).toBe(singleMeta("og:description"));
		expect(singleMeta("twitter:title")).toBe(singleMeta("og:title"));
		expect(singleMeta("twitter:description")).toBe(
			singleMeta("og:description")
		);
		expect(singleMeta("twitter:image")).toBe(singleMeta("og:image"));
	});

	it("uses absolute production URLs for the page and share image", () => {
		expect(singleMeta("og:url")).toBe(SITE_ORIGIN);
		expect(singleMeta("og:image")).toBe(OG_IMAGE_URL);
		expect(singleMeta("twitter:image")).toBe(OG_IMAGE_URL);

		for (const key of ["og:url", "og:image", "twitter:image"]) {
			const value = singleMeta(key);
			expect(value.startsWith("https://"), key).toBe(true);
			expect(value, key).not.toMatch(/localhost|127\.0\.0\.1/);
		}
	});

	it("references an existing 1200x630 JPEG within WhatsApp limits", () => {
		const imagePath = path.join(ROOT, OG_IMAGE_PATH);
		expect(existsSync(imagePath)).toBe(true);

		const bytes = readFileSync(imagePath);
		expect(bytes.length).toBeGreaterThan(0);
		expect(bytes.length).toBeLessThanOrEqual(MAX_WHATSAPP_IMAGE_BYTES);
		expect([bytes[0], bytes[1]]).toEqual([0xff, 0xd8]);

		const dimensions = readJpegDimensions(bytes);
		const declaredWidth = Number(singleMeta("og:image:width"));
		const declaredHeight = Number(singleMeta("og:image:height"));
		expect([declaredWidth, declaredHeight]).toEqual([1200, 630]);
		expect(dimensions).toEqual({
			width: declaredWidth,
			height: declaredHeight,
		});
	});
});
