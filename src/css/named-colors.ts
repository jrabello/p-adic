import { ChannelLimit, type Color } from "./types.ts";

function opaque(red: number, green: number, blue: number): Color {
    return { red, green, blue, alpha: ChannelLimit.Max };
}

/** The sixteen basic CSS color keywords plus `transparent`. */
export const namedColors: ReadonlyMap<string, Color> = new Map([
    ["black", opaque(0, 0, 0)],
    ["silver", opaque(192, 192, 192)],
    ["gray", opaque(128, 128, 128)],
    ["white", opaque(255, 255, 255)],
    ["maroon", opaque(128, 0, 0)],
    ["red", opaque(255, 0, 0)],
    ["purple", opaque(128, 0, 128)],
    ["fuchsia", opaque(255, 0, 255)],
    ["green", opaque(0, 128, 0)],
    ["lime", opaque(0, 255, 0)],
    ["olive", opaque(128, 128, 0)],
    ["yellow", opaque(255, 255, 0)],
    ["navy", opaque(0, 0, 128)],
    ["blue", opaque(0, 0, 255)],
    ["teal", opaque(0, 128, 128)],
    ["aqua", opaque(0, 255, 255)],
    ["transparent", { red: 0, green: 0, blue: 0, alpha: ChannelLimit.Min }],
]);
