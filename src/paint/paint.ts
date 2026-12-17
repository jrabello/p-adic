import { ChannelLimit, RgbaChannel, ValueKind, type Color } from "../css/types.ts";
import { borderBox } from "../layout/layout.ts";
import { BoxKind, type LayoutBox, type Rect, type Viewport } from "../layout/types.ts";
import { rasterizeText } from "../font/font.ts";
import { fontSizeOf, lookup, textColorOf } from "../style/style.ts";
import { bytesPerPixel, DisplayCommandKind, type Canvas, type DisplayCommand } from "./types.ts";

/**
 * Lists the drawing operations for a laid-out tree: for each box, its background over the border
 * box, then its borders, then its children. Borders are drawn wherever `border-color` is set
 * (there is no `border-style` yet). Text boxes draw their glyphs in the text color.
 */
export function buildDisplayList(root: LayoutBox | undefined): DisplayCommand[] {
    const commands: DisplayCommand[] = [];
    if (root) {
        appendBoxCommands(root, commands);
    }
    return commands;
}

/** Paints `commands` in order onto a white canvas the size of the viewport, blending by alpha. */
export function paint(commands: readonly DisplayCommand[], viewport: Viewport): Canvas {
    const width = Math.max(0, Math.floor(viewport.width));
    const height = Math.max(0, Math.floor(viewport.height));
    const pixels = new Uint8ClampedArray(width * height * bytesPerPixel).fill(ChannelLimit.Max);
    const canvas = { width, height, pixels };
    for (const command of commands) {
        fillRect(canvas, command.rect, command.color);
    }
    return canvas;
}

function appendBoxCommands(box: LayoutBox, commands: DisplayCommand[]): void {
    const { boxType } = box;
    if (boxType.kind === BoxKind.Text) {
        const color = textColorOf(boxType.styled);
        for (const rect of rasterizeText(boxType.text, box.dimensions.content, fontSizeOf(boxType.styled))) {
            commands.push({ kind: DisplayCommandKind.SolidColor, color, rect });
        }
        return;
    }
    const background = colorOf(box, ["background-color", "background"]);
    const area = borderBox(box.dimensions);
    if (background) {
        commands.push({ kind: DisplayCommandKind.SolidColor, color: background, rect: area });
    }

    const borderColor = colorOf(box, ["border-color"]);
    if (borderColor) {
        const { border } = box.dimensions;
        const sides: Rect[] = [
            { x: area.x, y: area.y, width: area.width, height: border.top },
            { x: area.x, y: area.y + area.height - border.bottom, width: area.width, height: border.bottom },
            { x: area.x, y: area.y, width: border.left, height: area.height },
            { x: area.x + area.width - border.right, y: area.y, width: border.right, height: area.height },
        ];
        for (const rect of sides) {
            commands.push({ kind: DisplayCommandKind.SolidColor, color: borderColor, rect });
        }
    }

    for (const child of box.children) {
        appendBoxCommands(child, commands);
    }
}

/** A box's own color property; anonymous and text boxes have no background or border. */
function colorOf(box: LayoutBox, names: readonly string[]): Color | undefined {
    if (box.boxType.kind !== BoxKind.Block) {
        return undefined;
    }
    const value = lookup(box.boxType.styled, names, { kind: ValueKind.Keyword, keyword: "none" });
    return value.kind === ValueKind.Color
        ? value.color
        : undefined;
}

/** Fills the pixels whose centers lie inside `rect`, clipped to the canvas. */
function fillRect(canvas: Canvas, rect: Rect, color: Color): void {
    const left = clamp(Math.round(rect.x), 0, canvas.width);
    const right = clamp(Math.round(rect.x + rect.width), 0, canvas.width);
    const top = clamp(Math.round(rect.y), 0, canvas.height);
    const bottom = clamp(Math.round(rect.y + rect.height), 0, canvas.height);
    const opacity = color.alpha / ChannelLimit.Max;
    for (let y = top; y < bottom; y += 1) {
        for (let x = left; x < right; x += 1) {
            const offset = (y * canvas.width + x) * bytesPerPixel;
            blendChannel(canvas.pixels, offset + RgbaChannel.Red, color.red, opacity);
            blendChannel(canvas.pixels, offset + RgbaChannel.Green, color.green, opacity);
            blendChannel(canvas.pixels, offset + RgbaChannel.Blue, color.blue, opacity);
        }
    }
}

/**
 * Source-over compositing onto an opaque canvas, so the destination alpha stays `ChannelLimit.Max`.
 * `fillRect` clips to the canvas, so `offset` is always in range.
 */
function blendChannel(pixels: Uint8ClampedArray, offset: number, source: number, opacity: number): void {
    const destination = pixels[offset];
    if (destination === undefined) {
        throw new RangeError(`pixel offset ${offset} is outside the canvas`);
    }
    pixels[offset] = Math.round(source * opacity + destination * (1 - opacity));
}

function clamp(value: number, minimum: number, maximum: number): number {
    return Math.min(Math.max(value, minimum), maximum);
}
