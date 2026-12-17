import type { Color } from "../css/types.ts";
import type { Rect } from "../layout/types.ts";

/** Which drawing operation a display command is. An erasable enum: a const object plus a type of its values. */
export const DisplayCommandKind = {
    SolidColor: "solid-color",
} as const;
export type DisplayCommandKind = (typeof DisplayCommandKind)[keyof typeof DisplayCommandKind];

/** One drawing operation, in painting order (later commands are drawn on top). */
export type DisplayCommand = {
    readonly kind: typeof DisplayCommandKind.SolidColor;
    readonly color: Color;
    readonly rect: Rect;
};

/** Each pixel is one byte per channel, in `RgbaChannel` order. */
export const bytesPerPixel = 4;

/** A raster image of `width` x `height` pixels, stored as row-major RGBA bytes. */
export type Canvas = {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8ClampedArray;
};
