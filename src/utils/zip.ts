export type ZipInputFile = {
	name: string;
	content: string | Uint8Array;
};

export type ZipOptions = {
	date?: Date;
};

const encoder = new TextEncoder();

const CRC_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let index = 0; index < 256; index += 1) {
		let value = index;
		for (let bit = 0; bit < 8; bit += 1) {
			value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
		}
		table[index] = value >>> 0;
	}
	return table;
})();

/** Standard IEEE 802.3 CRC-32 used by ZIP local/central headers. */
export const crc32 = (data: Uint8Array): number => {
	let crc = 0xffffffff;
	for (let index = 0; index < data.length; index += 1) {
		crc = CRC_TABLE[(crc ^ data[index]) & 0xff] ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
};

const toDosDateTime = (date: Date) => {
	const year = Math.min(2107, Math.max(1980, date.getFullYear()));
	const dosTime =
		((date.getHours() & 0x1f) << 11) |
		((date.getMinutes() & 0x3f) << 5) |
		((date.getSeconds() >> 1) & 0x1f);
	const dosDate =
		((year - 1980) << 9) |
		(((date.getMonth() + 1) & 0x0f) << 5) |
		(date.getDate() & 0x1f);
	return { dosTime, dosDate };
};

const sanitizeEntryName = (name: string): string => {
	const cleaned = name
		.replace(/\\/g, "/")
		.replace(/^\/+/, "")
		.replace(/(^|\/)\.\.(?=\/|$)/g, "");
	return cleaned || "file.bin";
};

const toBytes = (content: string | Uint8Array): Uint8Array =>
	typeof content === "string" ? encoder.encode(content) : content;

/**
 * Build a valid ZIP archive using the STORE method (no compression).
 * Deterministic for a given date and inputs; adequate for JSON/ICS exports.
 */
export const createZip = (
	files: ZipInputFile[],
	options: ZipOptions = {}
): Uint8Array => {
	const date = options.date ?? new Date();
	const { dosTime, dosDate } = toDosDateTime(date);

	type Entry = {
		nameBytes: Uint8Array;
		contentBytes: Uint8Array;
		crc: number;
		localHeaderOffset: number;
	};

	const entries: Entry[] = [];
	let localSize = 0;

	for (const file of files) {
		const nameBytes = encoder.encode(sanitizeEntryName(file.name));
		const contentBytes = toBytes(file.content);
		const entry: Entry = {
			nameBytes,
			contentBytes,
			crc: crc32(contentBytes),
			localHeaderOffset: localSize,
		};
		entries.push(entry);
		localSize += 30 + nameBytes.length + contentBytes.length;
	}

	const centralOffset = localSize;
	let centralSize = 0;
	for (const entry of entries) {
		centralSize += 46 + entry.nameBytes.length;
	}

	const totalSize = centralOffset + centralSize + 22;
	const output = new Uint8Array(totalSize);
	const view = new DataView(output.buffer);

	let offset = 0;
	for (const entry of entries) {
		view.setUint32(offset, 0x04034b50, true); // local file header
		view.setUint16(offset + 4, 20, true); // version needed
		view.setUint16(offset + 6, 0x0800, true); // UTF-8 names
		view.setUint16(offset + 8, 0, true); // store
		view.setUint16(offset + 10, dosTime, true);
		view.setUint16(offset + 12, dosDate, true);
		view.setUint32(offset + 14, entry.crc, true);
		view.setUint32(offset + 18, entry.contentBytes.length, true);
		view.setUint32(offset + 22, entry.contentBytes.length, true);
		view.setUint16(offset + 26, entry.nameBytes.length, true);
		view.setUint16(offset + 28, 0, true);
		output.set(entry.nameBytes, offset + 30);
		output.set(entry.contentBytes, offset + 30 + entry.nameBytes.length);
		offset += 30 + entry.nameBytes.length + entry.contentBytes.length;
	}

	offset = centralOffset;
	for (const entry of entries) {
		view.setUint32(offset, 0x02014b50, true); // central directory header
		view.setUint16(offset + 4, 20, true); // version made by
		view.setUint16(offset + 6, 20, true); // version needed
		view.setUint16(offset + 8, 0x0800, true);
		view.setUint16(offset + 10, 0, true);
		view.setUint16(offset + 12, dosTime, true);
		view.setUint16(offset + 14, dosDate, true);
		view.setUint32(offset + 16, entry.crc, true);
		view.setUint32(offset + 20, entry.contentBytes.length, true);
		view.setUint32(offset + 24, entry.contentBytes.length, true);
		view.setUint16(offset + 28, entry.nameBytes.length, true);
		view.setUint16(offset + 30, 0, true);
		view.setUint16(offset + 32, 0, true);
		view.setUint16(offset + 34, 0, true);
		view.setUint16(offset + 36, 0, true);
		view.setUint32(offset + 38, 0, true);
		view.setUint32(offset + 42, entry.localHeaderOffset, true);
		output.set(entry.nameBytes, offset + 46);
		offset += 46 + entry.nameBytes.length;
	}

	view.setUint32(offset, 0x06054b50, true); // end of central directory
	view.setUint16(offset + 4, 0, true);
	view.setUint16(offset + 6, 0, true);
	view.setUint16(offset + 8, entries.length, true);
	view.setUint16(offset + 10, entries.length, true);
	view.setUint32(offset + 12, centralSize, true);
	view.setUint32(offset + 16, centralOffset, true);
	view.setUint16(offset + 20, 0, true);

	return output;
};
