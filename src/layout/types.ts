import type { StyledNode } from "../style/types.ts";

/** Which kind of box a layout box is. An erasable enum: a const object plus a type of its values. */
export const BoxKind = {
    Block: "block",
    Inline: "inline",
    Anonymous: "anonymous",
    Text: "text",
} as const;
export type BoxKind = (typeof BoxKind)[keyof typeof BoxKind];

/** An axis-aligned rectangle in CSS pixels; `x` grows rightwards and `y` downwards. */
export type Rect = {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
};

export type EdgeSizes = {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
};

/** The CSS box model: the content rectangle and the edges around it, innermost first. */
export type Dimensions = {
    readonly content: Rect;
    readonly padding: EdgeSizes;
    readonly border: EdgeSizes;
    readonly margin: EdgeSizes;
};

/**
 * What a laid-out box is. Inline boxes do not appear here: their text is laid out as `Text` boxes
 * inside the anonymous box that holds them.
 */
export type LayoutBoxType =
    | { readonly kind: typeof BoxKind.Block; readonly styled: StyledNode }
    /** Generated to hold a run of inline children of a block box; it lays them out in lines. */
    | { readonly kind: typeof BoxKind.Anonymous }
    /** One word on a line. `styled` is the text node it came from, which carries its color and font. */
    | { readonly kind: typeof BoxKind.Text; readonly styled: StyledNode; readonly text: string };

export type LayoutBox = {
    readonly boxType: LayoutBoxType;
    readonly dimensions: Dimensions;
    readonly children: readonly LayoutBox[];
};

/** The initial containing block: the area the root box is laid out in. */
export type Viewport = {
    readonly width: number;
    readonly height: number;
};
