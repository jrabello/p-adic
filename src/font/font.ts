import type { Rect } from "../layout/types.ts";
import { glyphPatterns, missingGlyphPattern } from "./glyphs.ts";
import { FontMetric, type FontMetrics, type Glyph } from "./types.ts";

const inkCell = "#";
const blankCell = ".";

/** Leading is shared equally above and below each line. */
const leadingShares = 2;

const glyphs: ReadonlyMap<string, Glyph> = new Map(
    [...glyphPatterns].map(([character, pattern]) => [character, parseGlyph(character, pattern)]),
);
const missingGlyph = parseGlyph("missing glyph", missingGlyphPattern);

export function hasGlyph(character: string): boolean {
    return glyphs.has(character);
}

/** The glyph for one character, or a visible box for characters the font does not cover. */
export function glyphFor(character: string): Glyph {
    return glyphs.get(character) ?? missingGlyph;
}

export function fontMetrics(fontSize: number): FontMetrics {
    const scale = fontSize / FontMetric.EmRows;
    return {
        scale,
        advance: FontMetric.AdvanceColumns * scale,
        ascent: FontMetric.AscentRows * scale,
        descent: (FontMetric.EmRows - FontMetric.AscentRows) * scale,
        halfLeading: ((FontMetric.LineRows - FontMetric.EmRows) / leadingShares) * scale,
    };
}

/** Width in pixels of `text` set in the built-in monospaced font. */
export function textWidth(text: string, fontSize: number): number {
    return [...text].length * fontMetrics(fontSize).advance;
}

/**
 * The rectangles to fill to draw `text` with its em box's top-left corner at `origin`: one
 * rectangle per horizontal run of ink in each glyph row.
 */
export function rasterizeText(text: string, origin: { x: number; y: number }, fontSize: number): Rect[] {
    const { scale, advance } = fontMetrics(fontSize);
    const rects: Rect[] = [];
    [...text].forEach((character, index) => {
        const glyphX = origin.x + index * advance;
        glyphFor(character).forEach((row, rowIndex) => {
            for (const run of inkRuns(row)) {
                rects.push({
                    x: glyphX + run.start * scale,
                    y: origin.y + rowIndex * scale,
                    width: run.length * scale,
                    height: scale,
                });
            }
        });
    });
    return rects;
}

function inkRuns(row: readonly boolean[]): { start: number; length: number }[] {
    const runs: { start: number; length: number }[] = [];
    let start: number | undefined;
    row.forEach((isInk, column) => {
        if (isInk && start === undefined) {
            start = column;
        }
        if (!isInk && start !== undefined) {
            runs.push({ start, length: column - start });
            start = undefined;
        }
    });
    if (start !== undefined) {
        runs.push({ start, length: row.length - start });
    }
    return runs;
}

/** Parses a pattern from `glyphs.ts`; malformed font data is a programming error and throws. */
function parseGlyph(character: string, pattern: string): Glyph {
    const rows = pattern.split(" ");
    const isWellFormed = rows.length === FontMetric.EmRows
        && rows.every((row) => row.length === FontMetric.GlyphColumns && [...row].every(isCell));
    if (!isWellFormed) {
        throw new Error(`malformed glyph for ${JSON.stringify(character)}: ${pattern}`);
    }
    return rows.map((row) => [...row].map((cell) => cell === inkCell));
}

function isCell(cell: string): boolean {
    return cell === inkCell || cell === blankCell;
}
