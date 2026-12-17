import { test } from "node:test";
import assert from "node:assert/strict";
import { fontMetrics, glyphFor, hasGlyph, rasterizeText, textWidth } from "./font.ts";
import { FontMetric } from "./types.ts";

const PrintableAscii = { First: 0x20, Last: 0x7e } as const;

test("every printable ASCII character has a glyph of the full design size", () => {
    for (let code = PrintableAscii.First; code <= PrintableAscii.Last; code += 1) {
        const character = String.fromCharCode(code);
        assert.ok(hasGlyph(character), `missing glyph for ${JSON.stringify(character)}`);
        const glyph = glyphFor(character);
        assert.equal(glyph.length, FontMetric.EmRows);
        for (const row of glyph) {
            assert.equal(row.length, FontMetric.GlyphColumns);
        }
    }
});

test("only the space glyph is blank", () => {
    for (let code = PrintableAscii.First; code <= PrintableAscii.Last; code += 1) {
        const character = String.fromCharCode(code);
        const isBlank = glyphFor(character).every((row) => row.every((cell) => !cell));
        assert.equal(isBlank, character === " ", `glyph for ${JSON.stringify(character)}`);
    }
});

test("characters without a glyph fall back to a visible box", () => {
    assert.ok(!hasGlyph("é"));
    const box = glyphFor("é");
    assert.ok(box[0]?.every((cell) => cell));
});

test("metrics scale with the font size", () => {
    assert.deepEqual(fontMetrics(16), { scale: 2, advance: 12, ascent: 14, descent: 2, halfLeading: 2 });
    assert.equal(textWidth("abc", 16), 36);
    assert.equal(textWidth("", 16), 0);
});

test("rasterizes each row of ink as one rectangle per horizontal run", () => {
    // "-" is a single five-cell bar on row 3; "|" is a one-cell column on rows 0 to 6.
    assert.deepEqual(rasterizeText("-", { x: 10, y: 20 }, 8), [{ x: 10, y: 23, width: 5, height: 1 }]);
    const bar = rasterizeText("|", { x: 0, y: 0 }, 16);
    assert.equal(bar.length, 7);
    assert.deepEqual(bar[0], { x: 4, y: 0, width: 2, height: 2 });
});

test("places each character one advance after the previous", () => {
    const rects = rasterizeText("--", { x: 0, y: 0 }, 8);
    assert.deepEqual(rects.map((rect) => rect.x), [0, 6]);
});
