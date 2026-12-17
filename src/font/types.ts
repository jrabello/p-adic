/**
 * Design grid of the built-in bitmap font, in font units. One em is `EmRows` units tall and a
 * font's pixel scale is its font-size divided by `EmRows`. Rows above the baseline are
 * `AscentRows`; the remaining em rows hold descenders. Lines are `LineRows` tall, so the extra
 * rows are leading split evenly above and below. An erasable enum.
 */
export const FontMetric = {
    GlyphColumns: 5,
    AdvanceColumns: 6,
    EmRows: 8,
    AscentRows: 7,
    LineRows: 10,
} as const;
export type FontMetric = (typeof FontMetric)[keyof typeof FontMetric];

/** A glyph's pixels: `EmRows` rows of `GlyphColumns` cells, true where ink is drawn. */
export type Glyph = readonly (readonly boolean[])[];

/** Pixel sizes of the font at one font-size. */
export type FontMetrics = {
    /** Pixels per font unit. */
    readonly scale: number;
    /** Horizontal distance from one character's origin to the next. */
    readonly advance: number;
    readonly ascent: number;
    readonly descent: number;
    /** Leading added above the ascent and below the descent of each line. */
    readonly halfLeading: number;
};
