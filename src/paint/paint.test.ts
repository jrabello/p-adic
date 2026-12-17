import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { parseCss } from "../css/css.ts";
import { parseHtml } from "../html/html.ts";
import { layoutTree } from "../layout/layout.ts";
import { styleTree } from "../style/style.ts";
import { buildDisplayList, paint } from "./paint.ts";
import { encodePng } from "./png.ts";
import { DisplayCommandKind, type Canvas } from "./types.ts";

const viewport = { width: 10, height: 6 };

function render(html: string, css: string): Canvas {
    const dom = parseHtml(html);
    const stylesheet = parseCss(css);
    assert.ok(dom.ok && stylesheet.ok);
    return paint(buildDisplayList(layoutTree(styleTree(dom.value, [stylesheet.value]), viewport)), viewport);
}

function pixelAt(canvas: Canvas, x: number, y: number): number[] {
    const start = (y * canvas.width + x) * 4;
    return [...canvas.pixels.subarray(start, start + 4)];
}

const white = [255, 255, 255, 255];
const red = [255, 0, 0, 255];
const blue = [0, 0, 255, 255];

test("an empty display list leaves a white canvas", () => {
    const canvas = paint([], viewport);
    assert.equal(canvas.pixels.length, 10 * 6 * 4);
    assert.ok(canvas.pixels.every((channel) => channel === 255));
});

test("paints backgrounds, then borders, parents before children", () => {
    const canvas = render(
        "<div><p></p></div>",
        `div, p { display: block } div { height: 4px; background: #00f }
         p { width: 4px; height: 2px; border-width: 1px; border-color: red; background-color: white }`,
    );
    assert.deepEqual(pixelAt(canvas, 0, 0), red);
    assert.deepEqual(pixelAt(canvas, 1, 1), white);
    assert.deepEqual(pixelAt(canvas, 5, 3), red);
    assert.deepEqual(pixelAt(canvas, 6, 0), blue);
    assert.deepEqual(pixelAt(canvas, 6, 4), white, "below the div is unpainted");
});

test("paints text in its color, glyph pixel by glyph pixel", () => {
    // At 8px a font unit is 1px: the line's baseline is 8px down, so the em box starts at y = 1
    // and the bar of "-" (glyph row 3) covers y = 4, x = 0 to 4.
    const canvas = render("<div>-</div>", "div { display: block; font-size: 8px; color: red }");
    assert.deepEqual(pixelAt(canvas, 0, 4), red);
    assert.deepEqual(pixelAt(canvas, 4, 4), red);
    assert.deepEqual(pixelAt(canvas, 5, 4), white);
    assert.deepEqual(pixelAt(canvas, 2, 3), white);
});

test("skips boxes without colors and clips to the canvas", () => {
    const list = buildDisplayList(undefined);
    assert.deepEqual(list, []);
    const canvas = paint(
        [{ kind: DisplayCommandKind.SolidColor, color: { red: 0, green: 0, blue: 255, alpha: 255 }, rect: { x: -5, y: 4, width: 100, height: 100 } }],
        viewport,
    );
    assert.deepEqual(pixelAt(canvas, 0, 5), blue);
    assert.deepEqual(pixelAt(canvas, 9, 3), white);
});

test("blends translucent colors over what is below", () => {
    const canvas = paint(
        [{ kind: DisplayCommandKind.SolidColor, color: { red: 0, green: 0, blue: 0, alpha: 51 }, rect: { x: 0, y: 0, width: 1, height: 1 } }],
        viewport,
    );
    assert.deepEqual(pixelAt(canvas, 0, 0), [204, 204, 204, 255]);
});

test("encodes a canvas as a PNG whose rows decode back to the pixels", () => {
    const canvas = paint(
        [{ kind: DisplayCommandKind.SolidColor, color: { red: 255, green: 0, blue: 0, alpha: 255 }, rect: { x: 1, y: 0, width: 1, height: 1 } }],
        { width: 2, height: 1 },
    );
    const png = Buffer.from(encodePng(canvas));
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(png.toString("latin1", 12, 16), "IHDR");
    assert.equal(png.readUInt32BE(16), 2);
    assert.equal(png.readUInt32BE(20), 1);
    const idatLength = png.readUInt32BE(33);
    assert.equal(png.toString("latin1", 37, 41), "IDAT");
    const rows = inflateSync(png.subarray(41, 41 + idatLength));
    assert.deepEqual([...rows], [0, ...white, ...red]);
    assert.equal(png.toString("latin1", png.length - 8, png.length - 4), "IEND");
});
