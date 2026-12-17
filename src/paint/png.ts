import { crc32, deflateSync } from "node:zlib";
import { bytesPerPixel, type Canvas } from "./types.ts";

/** The eight bytes every PNG file starts with (PNG §5.2). */
const signature = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);

/** Byte offsets of the IHDR chunk's fields, and its total length (PNG §11.2.2). An erasable enum. */
const IhdrOffset = {
    Width: 0,
    Height: 4,
    BitDepth: 8,
    ColorType: 9,
    CompressionMethod: 10,
    FilterMethod: 11,
    InterlaceMethod: 12,
    Length: 13,
} as const;

/** The IHDR field values this encoder writes (PNG §11.2.2). An erasable enum. */
const IhdrValue = {
    BitsPerChannel: 8,
    ColorTypeTruecolorWithAlpha: 6,
    CompressionDeflate: 0,
    FilterMethodAdaptive: 0,
    InterlaceNone: 0,
} as const;

/** Each row starts with one filter-type byte; type `None` stores the row unchanged (PNG §9.2). */
const RowFilter = {
    TypeNone: 0,
    ByteLength: 1,
} as const;
/** Chunk lengths and checksums are big-endian 32-bit integers. */
const uint32ByteLength = 4;

/** Encodes the canvas as an 8-bit RGBA, non-interlaced PNG (no row filtering). */
export function encodePng(canvas: Canvas): Uint8Array {
    const header = Buffer.alloc(IhdrOffset.Length);
    header.writeUInt32BE(canvas.width, IhdrOffset.Width);
    header.writeUInt32BE(canvas.height, IhdrOffset.Height);
    header.writeUInt8(IhdrValue.BitsPerChannel, IhdrOffset.BitDepth);
    header.writeUInt8(IhdrValue.ColorTypeTruecolorWithAlpha, IhdrOffset.ColorType);
    header.writeUInt8(IhdrValue.CompressionDeflate, IhdrOffset.CompressionMethod);
    header.writeUInt8(IhdrValue.FilterMethodAdaptive, IhdrOffset.FilterMethod);
    header.writeUInt8(IhdrValue.InterlaceNone, IhdrOffset.InterlaceMethod);

    const rowLength = canvas.width * bytesPerPixel;
    const storedRowLength = RowFilter.ByteLength + rowLength;
    const rows = Buffer.alloc(storedRowLength * canvas.height);
    for (let y = 0; y < canvas.height; y += 1) {
        const rowStart = y * storedRowLength;
        rows.writeUInt8(RowFilter.TypeNone, rowStart);
        rows.set(canvas.pixels.subarray(y * rowLength, (y + 1) * rowLength), rowStart + RowFilter.ByteLength);
    }

    return Buffer.concat([
        signature,
        chunk("IHDR", header),
        chunk("IDAT", deflateSync(rows)),
        chunk("IEND", Buffer.alloc(0)),
    ]);
}

function chunk(type: string, data: Uint8Array): Buffer {
    const typeAndData = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const length = Buffer.alloc(uint32ByteLength);
    length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(uint32ByteLength);
    checksum.writeUInt32BE(crc32(typeAndData));
    return Buffer.concat([length, typeAndData, checksum]);
}
