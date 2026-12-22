/**
 * Verify the deployed page's Open Graph metadata and share image the way
 * messaging/social crawlers see it.
 *
 * Usage:
 *   npm run check:og
 *   npm run check:og -- --url https://example.com/
 *
 * Override the target with --url or the OG_CHECK_URL environment variable.
 */
const DEFAULT_URL = "https://orbit-desk-vp.vercel.app/";
const CRAWLER_UA = "WhatsApp/2.22.20.72 I";
const MAX_IMAGE_BYTES = 600 * 1024;
const TIMEOUT_MS = 20_000;

const urlFlagIndex = process.argv.indexOf("--url");
const targetUrl =
	urlFlagIndex !== -1 && process.argv[urlFlagIndex + 1]
		? process.argv[urlFlagIndex + 1]
		: process.env.OG_CHECK_URL || DEFAULT_URL;

const failures = [];
const check = (condition, label, detail = "") => {
	const suffix = detail ? ` (${detail})` : "";
	if (condition) {
		console.log(`ok - ${label}${suffix}`);
	} else {
		failures.push(`${label}${suffix}`);
		console.error(`FAIL - ${label}${suffix}`);
	}
};

const parseMetaTags = (html) => {
	const tags = new Map();
	for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
		const attrs = new Map();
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

const readImageDimensions = (bytes) => {
	if (
		bytes.length > 24 &&
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47
	) {
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
		return {
			type: "image/png",
			width: view.getUint32(16),
			height: view.getUint32(20),
		};
	}
	if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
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
			const length = view.getUint16(offset + 2);
			const isSof =
				marker >= 0xc0 &&
				marker <= 0xcf &&
				marker !== 0xc4 &&
				marker !== 0xc8 &&
				marker !== 0xcc;
			if (isSof) {
				return {
					type: "image/jpeg",
					height: view.getUint16(offset + 5),
					width: view.getUint16(offset + 7),
				};
			}
			offset += 2 + length;
		}
	}
	return null;
};

const main = async () => {
	console.log(`Checking Open Graph metadata at ${targetUrl}`);
	const pageResponse = await fetch(targetUrl, {
		headers: {
			"User-Agent": CRAWLER_UA,
			Accept: "text/html,application/xhtml+xml",
		},
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	check(
		pageResponse.status === 200,
		"page returns HTTP 200",
		`status ${pageResponse.status}`
	);
	const pageContentType = pageResponse.headers.get("content-type") || "";
	check(
		pageContentType.startsWith("text/html"),
		"page content-type is text/html",
		pageContentType
	);
	const html = await pageResponse.text();
	const meta = parseMetaTags(html);
	const getSingle = (key) => {
		const values = meta.get(key) || [];
		return values.length === 1 ? values[0] : null;
	};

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
		const value = getSingle(key);
		check(Boolean(value && value.trim()), `${key} present once and non-empty`);
	}

	const title = (html.match(/<title>([^<]+)<\/title>/i) || [])[1];
	check(Boolean(title && title.trim()), "<title> present");
	check(getSingle("og:type") === "website", "og:type is website");
	check(
		getSingle("twitter:card") === "summary_large_image",
		"twitter:card is summary_large_image"
	);

	const ogImage = getSingle("og:image");
	const ogUrl = getSingle("og:url");
	const twitterImage = getSingle("twitter:image");
	for (const [name, value] of [
		["og:url", ogUrl],
		["og:image", ogImage],
		["twitter:image", twitterImage],
	]) {
		let parsed = null;
		try {
			parsed = new URL(value);
		} catch {
			// Reported by the checks below.
		}
		check(
			Boolean(parsed && parsed.protocol === "https:"),
			`${name} is an absolute https URL`,
			value || ""
		);
		check(
			Boolean(
				parsed &&
					parsed.hostname !== "localhost" &&
					parsed.hostname !== "127.0.0.1"
			),
			`${name} is not a local URL`,
			value || ""
		);
	}
	check(Boolean(ogImage && ogImage === twitterImage), "og:image and twitter:image match");

	const declaredWidth = Number(getSingle("og:image:width"));
	const declaredHeight = Number(getSingle("og:image:height"));
	check(
		Number.isInteger(declaredWidth) && declaredWidth >= 300,
		"og:image:width declared (>= 300)",
		String(declaredWidth)
	);
	check(
		Number.isInteger(declaredHeight) && declaredHeight > 0,
		"og:image:height declared",
		String(declaredHeight)
	);

	if (ogImage) {
		const imageUrl = new URL(ogImage);
		check(
			imageUrl.origin === new URL(targetUrl).origin,
			"og:image hosted on the same origin"
		);
		const imageResponse = await fetch(ogImage, {
			headers: {
				"User-Agent": CRAWLER_UA,
				Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
			},
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		check(
			imageResponse.status === 200,
			"og:image returns HTTP 200",
			`status ${imageResponse.status}`
		);
		check(!imageResponse.redirected, "og:image resolves without redirects");
		const contentType = imageResponse.headers.get("content-type") || "";
		check(
			contentType.startsWith("image/"),
			"og:image content-type is image/*",
			contentType
		);
		const bytes = new Uint8Array(await imageResponse.arrayBuffer());
		check(
			bytes.length > 0 && bytes.length <= MAX_IMAGE_BYTES,
			"og:image is under WhatsApp's 600 KB limit",
			`${Math.round(bytes.length / 1024)} KB`
		);
		const dimensions = readImageDimensions(bytes);
		check(Boolean(dimensions), "og:image is a valid JPEG or PNG");
		if (dimensions) {
			check(
				dimensions.type === contentType,
				"image bytes match content-type",
				`${dimensions.type} vs ${contentType}`
			);
			check(
				dimensions.width === declaredWidth &&
					dimensions.height === declaredHeight,
				"og:image dimensions match declared width/height",
				`${dimensions.width}x${dimensions.height}`
			);
			check(
				dimensions.width >= 300 && dimensions.width / dimensions.height <= 4,
				"og:image meets WhatsApp size/aspect rules",
				`${dimensions.width}/${dimensions.height}`
			);
		}
	}

	if (failures.length > 0) {
		console.error(`\n${failures.length} Open Graph check(s) failed.`);
		process.exit(1);
	}
	console.log("\nOpen Graph check passed.");
};

main().catch((error) => {
	console.error(
		`Open Graph check failed: ${error instanceof Error ? error.message : String(error)}`
	);
	process.exit(1);
});
